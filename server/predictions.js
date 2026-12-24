import { getUserFromRequest } from './auth.js'
import { getMatchState, resolveMatchId } from './score.js'

const BUCKETS = ['0-5', '6-10', '11+']

function bucketForRuns(runs) {
  if (runs <= 5) return '0-5'
  if (runs <= 10) return '6-10'
  return '11+'
}

function nearbyBuckets(bucket) {
  if (bucket === '0-5') return ['6-10']
  if (bucket === '6-10') return ['0-5', '11+']
  return ['6-10']
}

export function scorePredictions(db, matchId, innings, over, actualRuns) {
  const exactBucket = bucketForRuns(actualRuns)
  const nearby = nearbyBuckets(exactBucket)

  db.prepare(`
    UPDATE predictions
    SET points = CASE
      WHEN bucket = ? THEN 10
      WHEN bucket IN (?, ?) THEN 3
      ELSE 0
    END
    WHERE match_id = ? AND innings = ? AND over = ?
  `).run(
    exactBucket,
    nearby[0],
    nearby[1] || nearby[0],
    matchId,
    innings,
    over,
  )
}

export function registerPredictionRoutes(app, db) {
  app.post('/api/matches/:id/predictions', (req, res) => {
    const user = getUserFromRequest(req)
    if (!user) return res.status(401).json({ error: 'Login required' })

    const matchId = resolveMatchId(db, req.params.id)
    const { innings, over, bucket } = req.body || {}
    if (!BUCKETS.includes(bucket) || !Number.isInteger(innings) || !Number.isInteger(over)) {
      return res.status(400).json({ error: 'Invalid prediction' })
    }

    const state = matchId ? getMatchState(db, matchId) : null
    if (!state) return res.status(404).json({ error: 'Match not found' })
    // Predict before the over starts: the next over, or the current over
    // only if no legal ball has been bowled in it yet.
    const ballsInCurrentOver = Number(state.scoreboard.overs.split('.')[1]) || 0
    const isNextOver = over === state.scoreboard.overNumber + 1
    const isUnstartedCurrent = over === state.scoreboard.overNumber && ballsInCurrentOver === 0
    if (innings !== state.scoreboard.innings || (!isNextOver && !isUnstartedCurrent)) {
      return res.status(409).json({ error: 'Prediction locked: that over has already started' })
    }

    try {
      db.prepare(`
        INSERT INTO predictions (
          match_id, user_id, innings, over, bucket, points, created_at
        ) VALUES (?, ?, ?, ?, ?, 0, ?)
      `).run(matchId, user.sub, innings, over, bucket, Date.now())
    } catch (error) {
      if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        return res.status(409).json({ error: 'One prediction per fan per over' })
      }
      throw error
    }

    return res.status(201).json({ innings, over, bucket })
  })
}
