import { WebSocketServer } from 'ws'

const clientsByMatch = new Map()

function addClient(matchId, socket) {
  if (!clientsByMatch.has(matchId)) clientsByMatch.set(matchId, new Set())
  clientsByMatch.get(matchId).add(socket)
}

function removeClient(matchId, socket) {
  clientsByMatch.get(matchId)?.delete(socket)
}

export function broadcastBall(matchId, payload) {
  const message = JSON.stringify(payload)
  for (const socket of clientsByMatch.get(matchId) || []) {
    if (socket.readyState === 1) socket.send(message)
  }
}

export function setupWebSocket(server, db) {
  const wss = new WebSocketServer({ noServer: true })

  server.on('upgrade', (request, socket, head) => {
    const url = new URL(request.url || '/', 'http://localhost')
    if (url.pathname !== '/ws') {
      socket.destroy()
      return
    }

    const matchId = Number(url.searchParams.get('matchId'))
    if (!Number.isInteger(matchId) || matchId < 1) {
      socket.destroy()
      return
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request, matchId)
    })
  })

  wss.on('connection', (socket, request, matchId) => {
    const url = new URL(request.url || '/', 'http://localhost')
    const since = Math.max(0, Number(url.searchParams.get('since')) || 0)
    socket.matchId = matchId
    addClient(matchId, socket)

    const missed = db.prepare(`
      SELECT seq, innings, over, ball, runs, wicket, batter, bowler,
             description, legal, created_at
      FROM balls
      WHERE match_id = ? AND seq > ?
      ORDER BY seq ASC
    `).all(matchId, since)

    for (const ball of missed) {
      socket.send(JSON.stringify({ type: 'ball', ...ball }))
    }

    socket.on('close', () => removeClient(matchId, socket))
  })

  return wss
}
