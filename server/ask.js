import { answerQuestion } from './ai.js'
import { getMatchState, resolveMatchId } from './score.js'

export function registerAskRoutes(app, db) {
  app.post('/api/matches/:id/ask', (req, res) => {
    const matchId = resolveMatchId(db, req.params.id)
    if (!matchId) return res.status(404).json({ error: 'Match not found' })
    const question = String(req.body?.question || '').trim()
    if (!question) return res.status(400).json({ error: 'Question is required' })
    const state = getMatchState(db, matchId)
    return res.json({ answer: answerQuestion(question, state) })
  })
}
