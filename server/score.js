export function resolveMatchId(db, idParam) {
  if (String(idParam).toLowerCase() === 'demo') return 1
  const id = Number(idParam)
  if (!Number.isInteger(id) || id < 1) return null
  const row = db.prepare('SELECT id FROM matches WHERE id = ?').get(id)
  return row ? id : null
}

export function getMatchState(db, matchId) {
  const match = db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId)
  if (!match) return null

  const balls = db.prepare(`
    SELECT * FROM balls WHERE match_id = ? AND innings = ? ORDER BY seq ASC
  `).all(matchId, match.innings)

  let runs = 0
  let wickets = 0
  let legalBalls = 0
  const batting = new Map()
  const bowling = new Map()

  for (const ball of balls) {
    runs += ball.runs
    wickets += ball.wicket
    if (ball.legal) legalBalls += 1

    if (!batting.has(ball.batter)) {
      batting.set(ball.batter, { name: ball.batter, runs: 0, balls: 0, fours: 0, sixes: 0 })
    }
    const batter = batting.get(ball.batter)
    batter.runs += ball.runs
    if (ball.legal) batter.balls += 1
    if (ball.runs === 4) batter.fours += 1
    if (ball.runs === 6) batter.sixes += 1

    if (!bowling.has(ball.bowler)) {
      bowling.set(ball.bowler, { name: ball.bowler, runs: 0, balls: 0, wickets: 0 })
    }
    const bowler = bowling.get(ball.bowler)
    bowler.runs += ball.runs
    if (ball.legal) bowler.balls += 1
    bowler.wickets += ball.wicket
  }

  const completedOvers = Math.floor(legalBalls / 6)
  const overBalls = legalBalls % 6
  const overs = `${completedOvers}.${overBalls}`
  const runRate = legalBalls ? (runs / (legalBalls / 6)).toFixed(2) : '0.00'

  return {
    match,
    balls,
    scoreboard: {
      runs,
      wickets,
      overs,
      runRate,
      overNumber: completedOvers + 1,
      innings: match.innings,
      predictionClosesAt: match.prediction_closes_at,
      predictionLocked: Date.now() >= match.prediction_closes_at,
    },
    scorecard: {
      batting: [...batting.values()],
      bowling: [...bowling.values()],
    },
  }
}

export function getBalls(db, matchId, since = 0) {
  return db.prepare(`
    SELECT seq, innings, over, ball, runs, wicket, batter, bowler,
           description, commentary, legal, created_at
    FROM balls
    WHERE match_id = ? AND seq > ?
    ORDER BY seq ASC
  `).all(matchId, Math.max(0, Number(since) || 0))
}
