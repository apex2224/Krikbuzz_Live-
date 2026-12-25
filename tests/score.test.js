import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createDb } from '../server/db.js'
import { getMatchState, getBalls, resolveMatchId } from '../server/score.js'
import { saveBall } from '../server/simulator.js'

function freshDb() {
  const dir = mkdtempSync(join(tmpdir(), 'krikbuzz-test-'))
  return createDb(join(dir, 'test.db'))
}

test('scoreboard counts legal balls only for overs and run rate', () => {
  const db = freshDb()
  const insert = db.prepare(`
    INSERT INTO balls (match_id, seq, innings, over, ball, runs, wicket,
      batter, bowler, description, commentary, legal, created_at)
    VALUES (1, ?, 1, 1, ?, ?, ?, 'A', 'B', 'x', 'x', ?, ?)
  `)
  // 4, wide (illegal, 1 run), 6, wicket, 1, 1, 1 => 14/1, 6 legal balls = 1.0 over
  const rows = [[4,0,1],[1,0,0],[6,0,1],[0,1,1],[1,0,1],[1,0,1],[1,0,1]]
  rows.forEach(([runs, wicket, legal], i) => insert.run(i + 1, i + 1, runs, wicket, legal, Date.now()))
  const state = getMatchState(db, 1)
  assert.equal(state.scoreboard.runs, 14)
  assert.equal(state.scoreboard.wickets, 1)
  assert.equal(state.scoreboard.overs, '1.0')
  assert.equal(state.scoreboard.runRate, '14.00')
  assert.equal(state.scoreboard.overNumber, 2)
})

test('balls since returns only later seq in order; demo alias resolves', () => {
  const db = freshDb()
  saveBall(db, 1, { runs: 1, wicket: 0, description: 'one', batter: 'A', bowler: 'B' })
  saveBall(db, 1, { runs: 4, wicket: 0, description: 'four', batter: 'A', bowler: 'B' })
  assert.equal(resolveMatchId(db, 'demo'), 1)
  assert.deepEqual(getBalls(db, 1, 1).map((b) => b.seq), [2])
  assert.ok(getBalls(db, 1, 0)[0].commentary.length > 0)
})
