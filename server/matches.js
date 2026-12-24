import { getUserFromRequest, requireAdmin } from './auth.js'
import { getBalls, getMatchState, resolveMatchId } from './score.js'
import { saveBall, nextEvent, playersFor } from './simulator.js'

function getLeaderboard(db, matchId, userId) {
  const rows = db.prepare(`
    SELECT u.id, u.name, COALESCE(SUM(p.points), 0) AS points
    FROM users u
    LEFT JOIN predictions p ON p.user_id = u.id AND p.match_id = ?
    GROUP BY u.id, u.name
    ORDER BY points DESC, u.name ASC
  `).all(matchId)

  const ranked = rows.map((row, index) => ({
    rank: index + 1,
    id: row.id,
    name: row.name,
    points: Number(row.points),
  }))

  return {
    top10: ranked.slice(0, 10),
    pinned: userId ? ranked.find((row) => row.id === Number(userId)) || null : null,
  }
}

export function registerMatchRoutes(app, db) {
  app.get('/api/matches', (req, res) => {
    const matches = db.prepare('SELECT * FROM matches ORDER BY id ASC').all()
    return res.json({
      matches: matches.map((match) => {
        const state = getMatchState(db, match.id)
        return {
          id: match.id,
          name: match.name,
          battingTeam: match.batting_team,
          bowlingTeam: match.bowling_team,
          venue: match.venue,
          status: match.status,
          scoreboard: state.scoreboard,
        }
      }),
    })
  })

  app.get('/api/matches/:id', (req, res) => {
    const matchId = resolveMatchId(db, req.params.id)
    const state = matchId ? getMatchState(db, matchId) : null
    if (!state) return res.status(404).json({ error: 'Match not found' })

    return res.json({
      match: {
        id: state.match.id,
        name: state.match.name,
        battingTeam: state.match.batting_team,
        bowlingTeam: state.match.bowling_team,
        venue: state.match.venue,
        status: state.match.status,
      },
      scoreboard: state.scoreboard,
      scorecard: state.scorecard,
      balls: getBalls(db, matchId),
    })
  })

  app.get('/api/matches/:id/leaderboard', (req, res) => {
    const matchId = resolveMatchId(db, req.params.id)
    const match = matchId ? db.prepare('SELECT id FROM matches WHERE id = ?').get(matchId) : null
    if (!match) return res.status(404).json({ error: 'Match not found' })

    const user = getUserFromRequest(req)
    return res.json(getLeaderboard(db, matchId, user?.sub))
  })

  app.get('/api/matches/:id/balls', (req, res) => {
    const matchId = resolveMatchId(db, req.params.id)
    if (!matchId) return res.status(404).json({ error: 'Match not found' })
    return res.json({ balls: getBalls(db, matchId, req.query.since) })
  })

  app.post('/api/matches/:id/simulate', requireAdmin, (req, res) => {
    const matchId = resolveMatchId(db, req.params.id)
    if (!matchId) return res.status(404).json({ error: 'Match not found' })
    const state = getMatchState(db, matchId)
    const ball = saveBall(db, matchId, {
      ...nextEvent(),
      ...playersFor(state),
    })
    return res.status(201).json({ ball })
  })
}
