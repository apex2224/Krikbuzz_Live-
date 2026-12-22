import { createDb } from './db.js'
import { startSimulator } from './simulator.js'

const db = createDb()
startSimulator(db, 1, 3000)

console.log('Krikbuzz simulator running for match 1')
