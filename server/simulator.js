import { scorePredictions } from './predictions.js'
import { getMatchState } from './score.js'
import { broadcastBall } from './ws.js'

function nextEvent() {
  const events = [
    { runs: 0, wicket: 0, description: 'No run' },
    { runs: 1, wicket: 0, description: 'A quick single' },
    { runs: 2, wicket: 0, description: 'Driven into the gap for two' },
    { runs: 4, wicket: 0, description: 'Four! Cracked through the covers' },
    { runs: 6, wicket: 0, description: 'Six! Clean strike over long-on' },
    { runs: 0, wicket: 1, description: 'Wicket! The batter is out' },
  ]
  return events[Math.floor(Math.random() * events.length)]
}

export function saveBall(db, matchId, ballData) {
  const state = getMatchState(db, matchId)
  if (!state) throw new Error('Match not found')
  if (Date.now() < state.match.over_starts_at) return null
  if (!ballData.batter || !ballData.bowler) {
    throw new Error('A ball requires batter and bowler data')
  }

  const seq = db.prepare(`
    SELECT COALESCE(MAX(seq), 0) + 1 AS seq
    FROM balls WHERE match_id = ?
  `).get(matchId).seq

  const event = {
    innings: state.match.innings,
    over: state.scoreboard.overNumber,
    ball: (state.scoreboard.overs.split('.')[1] || 0) * 1 + 1,
    runs: 0,
    wicket: 0,
    description: 'No run',
    legal: 1,
    ...ballData,
  }

  db.prepare(`
    INSERT INTO balls (
      match_id, seq, innings, over, ball, runs, wicket,
      batter, bowler, description, legal, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    matchId,
    seq,
    event.innings,
    event.over,
    event.ball,
    event.runs,
    event.wicket,
    event.batter,
    event.bowler,
    event.description,
    event.legal,
    Date.now(),
  )

  const payload = {
    type: 'ball',
    seq,
    ...event,
  }
  broadcastBall(matchId, payload)

  if (event.legal) {
    const completed = db.prepare(`
      SELECT COUNT(*) AS count FROM balls
      WHERE match_id = ? AND over = ? AND legal = 1
    `).get(matchId, event.over).count

    if (completed === 6) {
      const actualRuns = db.prepare(`
        SELECT COALESCE(SUM(runs), 0) AS runs FROM balls
        WHERE match_id = ? AND over = ?
      `).get(matchId, event.over).runs
      scorePredictions(db, matchId, event.innings, event.over, actualRuns)
      db.prepare(`
        UPDATE matches
        SET prediction_closes_at = ?, over_starts_at = ?
        WHERE id = ?
      `).run(Date.now() + 9_000, Date.now() + 10_000, matchId)
    }
  }

  return payload
}

export function startSimulator(db, matchId = 1, intervalMs = 3000) {
  return setInterval(() => {
    const state = getMatchState(db, matchId)
    if (!state) return
    saveBall(db, matchId, {
      ...nextEvent(),
      batter: state.match.batting_team,
      bowler: state.match.bowling_team,
    })
  }, intervalMs)
}
