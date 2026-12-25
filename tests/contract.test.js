import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { before, after } from 'node:test'
import WebSocket from 'ws'

const PORT = 3217
const BASE = `http://localhost:${PORT}`
let server

before(async () => {
  const dir = mkdtempSync(join(tmpdir(), 'krikbuzz-contract-'))
  server = spawn('node', ['server/index.js'], {
    env: {
      ...process.env,
      PORT: String(PORT),
      DB_PATH: join(dir, 'test.db'),
      DISABLE_SIMULATOR: '1',
      JWT_SECRET: 'test-secret',
    },
    stdio: 'pipe',
  })
  for (let i = 0; i < 50; i += 1) {
    try {
      const res = await fetch(`${BASE}/api/health`)
      if (res.ok) return
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 200))
  }
  throw new Error('server did not start')
})

after(() => server?.kill())

async function json(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  })
  return { status: res.status, body: await res.json().catch(() => ({})) }
}

test('JD contract: health, auth, matches, balls, prediction, chat, ask, simulate, ws replay', async () => {
  const health = await json('/api/health')
  assert.deepEqual(health.body, { status: 'ok' })

  const signup = await json('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ name: 'Test Fan', email: 't@example.com', password: 'secret1' }),
  })
  assert.equal(signup.status, 201)
  assert.ok(signup.body.token)
  assert.equal(signup.body.user.role, 'fan')
  const fan = { Authorization: `Bearer ${signup.body.token}` }

  const login = await json('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@krikbuzz.live', password: 'Admin@12345' }),
  })
  assert.equal(login.body.user.role, 'admin')
  const admin = { Authorization: `Bearer ${login.body.token}` }

  const matches = await json('/api/matches')
  assert.ok(matches.body.matches.length >= 3)

  // fan cannot simulate, admin can
  const forbidden = await json('/api/matches/demo/simulate', { method: 'POST', headers: fan, body: '{}' })
  assert.equal(forbidden.status, 403)
  for (let i = 0; i < 3; i += 1) {
    const sim = await json('/api/matches/demo/simulate', { method: 'POST', headers: admin, body: '{}' })
    assert.equal(sim.status, 201)
    assert.equal(sim.body.ball.type, 'ball')
    assert.equal(sim.body.ball.seq, i + 1)
  }

  const balls = await json('/api/matches/demo/balls?since=1')
  assert.deepEqual(balls.body.balls.map((b) => b.seq), [2, 3])

  // WS reconnect replay: since=1 must replay 2,3 in order before live
  const replayed = await new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://localhost:${PORT}/ws?matchId=demo&since=1`)
    const seqs = []
    ws.on('message', (data) => {
      const msg = JSON.parse(data)
      if (msg.type === 'ball') seqs.push(msg.seq)
      if (seqs.length === 2) { ws.close(); resolve(seqs) }
    })
    ws.on('error', reject)
    setTimeout(() => reject(new Error('ws replay timeout')), 5000)
  })
  assert.deepEqual(replayed, [2, 3])

  // prediction for next over, duplicate rejected, leaderboard shape
  const state = await json('/api/matches/1')
  const nextOver = state.body.scoreboard.overNumber + 1
  const pred = await json('/api/matches/1/predictions', {
    method: 'POST', headers: fan,
    body: JSON.stringify({ innings: 1, over: nextOver, bucket: '6-10' }),
  })
  assert.equal(pred.status, 201)
  const dup = await json('/api/matches/1/predictions', {
    method: 'POST', headers: fan,
    body: JSON.stringify({ innings: 1, over: nextOver, bucket: '0-5' }),
  })
  assert.equal(dup.status, 409)
  const board = await json('/api/matches/1/leaderboard', { headers: fan })
  assert.ok(Array.isArray(board.body.top10))
  assert.ok(board.body.pinned)

  // chat ok, abuse 422, history
  const chat = await json('/api/matches/1/chat', {
    method: 'POST', headers: fan, body: JSON.stringify({ text: 'What a match!' }),
  })
  assert.equal(chat.status, 201)
  const abuse = await json('/api/matches/1/chat', {
    method: 'POST', headers: fan, body: JSON.stringify({ text: 'you are a chutiya' }),
  })
  assert.equal(abuse.status, 422)
  const history = await json('/api/matches/1/chat')
  assert.equal(history.body.messages.length, 1)

  // ask grounded + refusal
  const ask = await json('/api/matches/1/ask', {
    method: 'POST', body: JSON.stringify({ question: 'What is the score?' }),
  })
  assert.match(ask.body.answer, /\d+\/\d+/)
  const refuse = await json('/api/matches/1/ask', {
    method: 'POST', body: JSON.stringify({ question: 'Who will win the World Cup in 2030?' }),
  })
  assert.match(refuse.body.answer, /only answer from the stored data/)

  // unauthenticated simulate/prediction/chat are 401
  assert.equal((await json('/api/matches/demo/simulate', { method: 'POST', body: '{}' })).status, 401)
  assert.equal((await json('/api/matches/1/chat', { method: 'POST', body: JSON.stringify({ text: 'hi' }) })).status, 401)

  // prediction for an already-started/past over is locked (409)
  const locked = await json('/api/matches/1/predictions', {
    method: 'POST', headers: fan,
    body: JSON.stringify({ innings: 1, over: 1, bucket: '0-5' }),
  })
  assert.equal(locked.status, 409)

  // chat rate limit: 5 per 10s per user, 6th is 429 (fresh user)
  const signup2 = await json('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ name: 'Rate Fan', email: 'rate@example.com', password: 'secret1' }),
  })
  const rateFan = { Authorization: `Bearer ${signup2.body.token}` }
  let lastStatus = 0
  for (let i = 0; i < 6; i += 1) {
    const res = await json('/api/matches/1/chat', {
      method: 'POST', headers: rateFan, body: JSON.stringify({ text: `msg ${i}` }),
    })
    lastStatus = res.status
  }
  assert.equal(lastStatus, 429)
})
