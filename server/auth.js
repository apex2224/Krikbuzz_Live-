import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'

const JWT_SECRET = process.env.JWT_SECRET || 'krikbuzz-dev-secret-change-in-production'

function issueToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, name: user.name, role: user.role || 'fan' },
    JWT_SECRET,
    { expiresIn: '7d' },
  )
}

export function getUserFromRequest(req) {
  const authorization = req.headers.authorization || ''
  const token = authorization.startsWith('Bearer ')
    ? authorization.slice(7)
    : null

  if (!token) return null

  try {
    return jwt.verify(token, JWT_SECRET)
  } catch {
    return null
  }
}

export function registerAuthRoutes(app, db) {
  app.post('/api/auth/signup', (req, res) => {
    const { name, email, password } = req.body || {}
    if (!name || !email || !password || password.length < 6) {
      return res.status(400).json({ error: 'Name, email and a 6-character password are required' })
    }

    const normalizedEmail = email.trim().toLowerCase()
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail)
    if (existing) return res.status(409).json({ error: 'Email already registered' })

    const result = db.prepare(`
      INSERT INTO users (name, email, password_hash, created_at)
      VALUES (?, ?, ?, ?)
    `).run(name.trim(), normalizedEmail, bcrypt.hashSync(password, 10), Date.now())

    const user = {
      id: Number(result.lastInsertRowid),
      name: name.trim(),
      email: normalizedEmail,
      role: 'fan',
    }
    return res.status(201).json({ token: issueToken(user), user })
  })

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body || {}
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' })
    }

    const user = db.prepare(`
      SELECT id, name, email, password_hash, role FROM users WHERE email = ?
    `).get(email.trim().toLowerCase())

    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password' })
    }

    return res.json({
      token: issueToken(user),
      user: { id: user.id, name: user.name, email: user.email, role: user.role || 'fan' },
    })
  })
}

export function requireAuth(req, res, next) {
  const user = getUserFromRequest(req)
  if (!user) return res.status(401).json({ error: 'Login required' })
  req.user = user
  return next()
}

export function requireAdmin(req, res, next) {
  const user = getUserFromRequest(req)
  if (!user) return res.status(401).json({ error: 'Login required' })
  if (user.role !== 'admin') return res.status(403).json({ error: 'Admin only' })
  req.user = user
  return next()
}

// Seed documented test logins (see README). Override via env in production.
export function seedTestUsers(db) {
  const seeds = [
    {
      name: 'Admin',
      email: (process.env.ADMIN_EMAIL || 'admin@krikbuzz.live').toLowerCase(),
      password: process.env.ADMIN_PASSWORD || 'Admin@12345',
      role: 'admin',
    },
    {
      name: 'Demo Fan',
      email: (process.env.FAN_EMAIL || 'fan@krikbuzz.live').toLowerCase(),
      password: process.env.FAN_PASSWORD || 'Fan@12345',
      role: 'fan',
    },
  ]
  for (const seed of seeds) {
    db.prepare(`
      INSERT INTO users (name, email, password_hash, role, created_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(email) DO UPDATE SET role = excluded.role
    `).run(seed.name, seed.email, bcrypt.hashSync(seed.password, 10), seed.role, Date.now())
  }
}
