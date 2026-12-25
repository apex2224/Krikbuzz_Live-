import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createDb } from '../server/db.js'
import { scorePredictions } from '../server/predictions.js'
import { saveBall } from '../server/simulator.js'
import { moderateText, answerQuestion } from '../server/ai.js'
import { getMatchState } from '../server/score.js'

function freshDb() {
  const dir = mkdtempSync(join(tmpdir(), 'krikbuzz-backend-'))
  return createDb(join(dir, 'test.db'))
}

function addUser(db, email) {
  return Number(db.prepare(
    "INSERT INTO users (name, email, password_hash, role, created_at) VALUES ('Fan', ?, 'x', 'fan', ?)",
  ).run(email, Date.now()).lastInsertRowid)
}

test('prediction scoring: exact bucket 10, adjacent 3, far 0', () => {
  const db = freshDb()
  const buckets = ['0-5', '6-10', '11+']
  buckets.forEach((bucket, i) => {
    const userId = addUser(db, `fan${i}@example.com`)
    db.prepare(
      'INSERT INTO predictions (match_id, user_id, innings, over, bucket, points, created_at) VALUES (1, ?, 1, 1, ?, 0, ?)',
    ).run(userId, bucket, Date.now())
  })
  scorePredictions(db, 1, 1, 1, 8) // actual bucket 6-10
  const points = db.prepare('SELECT bucket, points FROM predictions ORDER BY bucket').all()
  assert.deepEqual(points, [
    { bucket: '0-5', points: 3 },
    { bucket: '11+', points: 3 },
    { bucket: '6-10', points: 10 },
  ])
})

test('seq stays monotonic after demo reset deletes old balls', () => {
  const db = freshDb()
  db.prepare('UPDATE matches SET innings = 2 WHERE id = 1').run()
  let last
  for (let i = 0; i < 10; i += 1) {
    last = saveBall(db, 1, { runs: 0, wicket: 1, description: 'out', batter: 'A', bowler: 'B' })
  }
  // 10 wickets in innings 2 triggers reset to a fresh innings 1.
  assert.equal(db.prepare('SELECT innings FROM matches WHERE id = 1').get().innings, 1)
  const next = saveBall(db, 1, { runs: 1, wicket: 0, description: 'one', batter: 'A', bowler: 'B' })
  assert.ok(next.seq > last.seq, `seq ${next.seq} must exceed ${last.seq}`)
})

test('commentary carries the score after the ball, including overs', () => {
  const db = freshDb()
  let ball
  for (let i = 0; i < 6; i += 1) {
    ball = saveBall(db, 1, { runs: 1, wicket: 0, description: 'one', batter: 'A', bowler: 'B' })
  }
  assert.match(ball.commentary, /Score 6\/0 in 1\.0 overs/)
})

test('moderation blocks abuse, allows normal chat', () => {
  assert.equal(moderateText('great shot bhai').ok, true)
  assert.equal(moderateText('you chutiya').ok, false)
})

test('ask refuses unanswerable and answers from stored balls only', () => {
  const db = freshDb()
  saveBall(db, 1, { runs: 4, wicket: 0, description: 'four', batter: 'A', bowler: 'B' })
  const state = getMatchState(db, 1)
  assert.match(answerQuestion('What is the score?', state), /4\/0/)
  assert.match(answerQuestion('What is the weather tomorrow?', state), /only answer from the stored data/)
  assert.match(answerQuestion('Who will win?', state), /only answer from the stored data/)
})
