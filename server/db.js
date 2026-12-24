import Database from 'better-sqlite3'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

export function createDb(dbPath = process.env.DB_PATH || 'server/data/krikbuzz.db') {
  mkdirSync(dirname(dbPath), { recursive: true })
  const db = new Database(dbPath)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'fan',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS matches (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      batting_team TEXT NOT NULL,
      bowling_team TEXT NOT NULL,
      venue TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'live',
      innings INTEGER NOT NULL DEFAULT 1,
      prediction_closes_at INTEGER NOT NULL,
      over_starts_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS balls (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      match_id INTEGER NOT NULL,
      seq INTEGER NOT NULL,
      innings INTEGER NOT NULL,
      over INTEGER NOT NULL,
      ball INTEGER NOT NULL,
      runs INTEGER NOT NULL,
      wicket INTEGER NOT NULL DEFAULT 0,
      batter TEXT NOT NULL,
      bowler TEXT NOT NULL,
      description TEXT NOT NULL,
      legal INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL,
      UNIQUE(match_id, seq),
      FOREIGN KEY(match_id) REFERENCES matches(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS predictions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      match_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      innings INTEGER NOT NULL,
      over INTEGER NOT NULL,
      bucket TEXT NOT NULL,
      points INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      UNIQUE(match_id, user_id, innings, over),
      FOREIGN KEY(match_id) REFERENCES matches(id) ON DELETE CASCADE,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS chat (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      match_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      text TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY(match_id) REFERENCES matches(id) ON DELETE CASCADE,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS balls_match_seq ON balls(match_id, seq);
    CREATE INDEX IF NOT EXISTS predictions_match_over ON predictions(match_id, over);
  `)

  const ballColumns = db.prepare('PRAGMA table_info(balls)').all()
  if (!ballColumns.some((column) => column.name === 'batter')) {
    db.prepare("ALTER TABLE balls ADD COLUMN batter TEXT NOT NULL DEFAULT ''").run()
  }
  if (!ballColumns.some((column) => column.name === 'bowler')) {
    db.prepare("ALTER TABLE balls ADD COLUMN bowler TEXT NOT NULL DEFAULT ''").run()
  }

  const userColumns = db.prepare('PRAGMA table_info(users)').all()
  if (!userColumns.some((c) => c.name === 'role')) {
    db.prepare("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'fan'").run()
  }
  if (!ballColumns.some((c) => c.name === 'commentary')) {
    db.prepare("ALTER TABLE balls ADD COLUMN commentary TEXT NOT NULL DEFAULT ''").run()
  }

  const matchColumns = db.prepare('PRAGMA table_info(matches)').all()
  if (!matchColumns.some((column) => column.name === 'last_seq')) {
    db.prepare('ALTER TABLE matches ADD COLUMN last_seq INTEGER NOT NULL DEFAULT 0').run()
  }
  if (!matchColumns.some((column) => column.name === 'over_starts_at')) {
    db.prepare('ALTER TABLE matches ADD COLUMN over_starts_at INTEGER').run()
  }

  const seedMatches = [
    [1, 'IND vs AUS', 'IND', 'AUS', 'Wankhede Stadium, Mumbai', 'live'],
    [2, 'IND vs PAK', 'IND', 'PAK', 'Narendra Modi Stadium, Ahmedabad', 'live'],
    [3, 'ENG vs NZ', 'ENG', 'NZ', 'Edgbaston, Birmingham', 'live'],
    [4, 'SA vs SL', 'SA', 'SL', 'Newlands, Cape Town', 'upcoming'],
    [5, 'AFG vs NED', 'AFG', 'NED', 'Sharjah Cricket Stadium', 'result'],
  ]

  const insertMatch = db.prepare(`
    INSERT OR IGNORE INTO matches (
      id, name, batting_team, bowling_team, venue,
      status, innings, prediction_closes_at, over_starts_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
  `)

  for (const [id, name, battingTeam, bowlingTeam, venue, status] of seedMatches) {
    const now = Date.now()
    insertMatch.run(
      id,
      name,
      battingTeam,
      bowlingTeam,
      venue,
      status,
      now + 9_000,
      now + 10_000,
      now,
    )
  }

  db.prepare(`
    UPDATE matches
    SET over_starts_at = COALESCE(over_starts_at, prediction_closes_at)
  `).run()

  return db
}
