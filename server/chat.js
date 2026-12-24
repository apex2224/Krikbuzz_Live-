import { getUserFromRequest } from './auth.js'
import { moderateText } from './ai.js'
import { resolveMatchId } from './score.js'
import { broadcastChat } from './ws.js'

// Rate limit: 5 messages per 10 seconds per user (in-memory, single instance).
const recentByUser = new Map()

function rateLimited(userId) {
  const now = Date.now()
  const recent = (recentByUser.get(userId) || []).filter((t) => now - t < 10_000)
  if (recent.length >= 5) {
    recentByUser.set(userId, recent)
    return true
  }
  recent.push(now)
  recentByUser.set(userId, recent)
  return false
}

export function registerChatRoutes(app, db) {
  app.get('/api/matches/:id/chat', (req, res) => {
    const matchId = resolveMatchId(db, req.params.id)
    if (!matchId) return res.status(404).json({ error: 'Match not found' })
    const messages = db.prepare(`
      SELECT c.id, c.match_id AS matchId, c.user_id AS userId, u.name,
             c.text, c.created_at AS createdAt
      FROM chat c JOIN users u ON u.id = c.user_id
      WHERE c.match_id = ? ORDER BY c.id DESC LIMIT 100
    `).all(matchId).reverse()
    return res.json({ messages })
  })

  app.post('/api/matches/:id/chat', (req, res) => {
    const user = getUserFromRequest(req)
    if (!user) return res.status(401).json({ error: 'Login required' })
    const matchId = resolveMatchId(db, req.params.id)
    if (!matchId) return res.status(404).json({ error: 'Match not found' })

    const text = String(req.body?.text || '').trim()
    if (!text || text.length > 500) {
      return res.status(400).json({ error: 'Message must be 1-500 characters' })
    }
    const verdict = moderateText(text)
    if (!verdict.ok) return res.status(422).json({ error: verdict.reason })
    if (rateLimited(user.sub)) {
      return res.status(429).json({ error: 'Too many messages, wait a few seconds' })
    }

    const createdAt = Date.now()
    const result = db.prepare(`
      INSERT INTO chat (match_id, user_id, text, created_at) VALUES (?, ?, ?, ?)
    `).run(matchId, user.sub, text, createdAt)

    const message = {
      type: 'chat',
      id: Number(result.lastInsertRowid),
      matchId,
      userId: user.sub,
      name: user.name,
      text,
      createdAt,
    }
    broadcastChat(matchId, message)
    return res.status(201).json({ message })
  })
}
