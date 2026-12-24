import 'dotenv/config'
import cors from 'cors'
import express from 'express'
import { createServer } from 'node:http'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { registerAskRoutes } from './ask.js'
import { registerAuthRoutes, seedTestUsers } from './auth.js'
import { registerChatRoutes } from './chat.js'
import { createDb } from './db.js'
import { registerMatchRoutes } from './matches.js'
import { registerPredictionRoutes } from './predictions.js'
import { startSimulator } from './simulator.js'
import { setupWebSocket } from './ws.js'

const app = express()
const server = createServer(app)
const db = createDb()
seedTestUsers(db)

app.use(cors())
app.use(express.json())

app.get('/api/health', (req, res) => res.json({ status: 'ok' }))
registerAuthRoutes(app, db)
registerMatchRoutes(app, db)
registerPredictionRoutes(app, db)
registerChatRoutes(app, db)
registerAskRoutes(app, db)

// Production: serve the built client from the same service.
const clientDist = join(dirname(fileURLToPath(import.meta.url)), '..', 'client', 'dist')
if (existsSync(join(clientDist, 'index.html'))) {
  app.use(express.static(clientDist))
  app.use((req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/ws')) return next()
    return res.sendFile(join(clientDist, 'index.html'))
  })
}

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error)
  console.error(error)
  return res.status(500).json({ error: 'Internal server error' })
})

setupWebSocket(server, db)

if (process.env.DISABLE_SIMULATOR !== '1') {
  const intervalMs = Number(process.env.SIMULATOR_INTERVAL_MS) || 3000
  for (const matchId of [1, 2, 3]) {
    startSimulator(db, matchId, intervalMs)
  }
}

const port = Number(process.env.PORT) || 3000
server.listen(port, () => {
  console.log(`Krikbuzz server listening on http://localhost:${port}`)
})
