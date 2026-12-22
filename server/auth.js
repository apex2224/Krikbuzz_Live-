import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'

const JWT_SECRET = process.env.JWT_SECRET || 'krikbuzz-development-secret'

function issueToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, name: user.name },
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
    }
    return res.status(201).json({ token: issueToken(user), user })
  })

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body || {}
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' })
    }

    const user = db.prepare(`
      SELECT id, name, email, password_hash FROM users WHERE email = ?
    `).get(email.trim().toLowerCase())

    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password' })
    }

    return res.json({
      token: issueToken(user),
      user: { id: user.id, name: user.name, email: user.email },
    })
  })
}
