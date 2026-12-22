import { getUserFromRequest } from './auth.js'
import { getMatchState } from './score.js'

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

    const matchId = Number(req.params.id)
    const { innings, over, bucket } = req.body || {}
    if (!BUCKETS.includes(bucket) || !Number.isInteger(innings) || !Number.isInteger(over)) {
      return res.status(400).json({ error: 'Invalid prediction' })
    }

    const state = getMatchState(db, matchId)
    if (!state) return res.status(404).json({ error: 'Match not found' })
    if (innings !== state.scoreboard.innings || over !== state.scoreboard.overNumber) {
      return res.status(400).json({ error: 'Prediction is for a different over' })
    }
    if (
      Date.now() >= state.match.over_starts_at
      || Date.now() >= state.scoreboard.predictionClosesAt
    ) {
      return res.status(409).json({ error: 'Prediction window is closed' })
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
