import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { db, nextCode } from './db.js';

const JWT_SECRET = process.env.JWT_SECRET || 'heavytorque-workshop-secret-2026';

export function signToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role, full_name: user.full_name, customer_id: user.customer_id },
    JWT_SECRET,
    { expiresIn: '24h' }
  );
}

export function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  const token = header.slice(7);
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = db.prepare('SELECT id, email, full_name, role, specialty, hourly_rate, customer_id, phone FROM users WHERE id = ?').get(payload.id);
    if (!user) return res.status(401).json({ error: 'User no longer exists' });
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: `Access denied. Required role: ${roles.join(' or ')}` });
    }
    next();
  };
}

export const authRouter = Router();

authRouter.post('/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.trim().toLowerCase());
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  const { password_hash: _, ...safeUser } = user;
  res.json({ token: signToken(safeUser), user: safeUser });
});

authRouter.post('/register', (req, res) => {
  const { email, password, first_name, last_name, phone, address, company_name } = req.body;
  if (!email || !password || !first_name || !last_name || !phone || !address) {
    return res.status(400).json({ error: 'All required fields must be provided' });
  }
  const cleanEmail = email.trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
  if (existing) {
    return res.status(409).json({ error: 'Email is already registered' });
  }
  const code = nextCode('CUST', 'customers', 'customer_code');
  const custId = db.prepare(`
    INSERT INTO customers (customer_code, last_name, first_name, company_name, address, phone, email)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(code, last_name.trim(), first_name.trim(), company_name || '', address.trim(), phone.trim(), cleanEmail).lastInsertRowid;

  const hash = bcrypt.hashSync(password, 8);
  const fullName = `${first_name.trim()} ${last_name.trim()}`;
  const userId = db.prepare(`
    INSERT INTO users (email, password_hash, full_name, role, customer_id, phone)
    VALUES (?, ?, ?, 'customer', ?, ?)
  `).run(cleanEmail, hash, fullName, custId, phone.trim()).lastInsertRowid;

  const user = db.prepare('SELECT id, email, full_name, role, specialty, hourly_rate, customer_id, phone FROM users WHERE id = ?').get(userId);
  res.status(201).json({ token: signToken(user), user });
});

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

// Convenience endpoint returning seeded stakeholder accounts for quick role demo switching
authRouter.get('/demo-accounts', (_req, res) => {
  const accounts = db.prepare('SELECT id, email, full_name, role, specialty, customer_id FROM users ORDER BY id ASC').all();
  res.json({ accounts });
});

// Switch demo role token (useful for evaluating multi-stakeholder workflows)
authRouter.post('/demo-switch', (req, res) => {
  const { user_id } = req.body;
  const user = db.prepare('SELECT id, email, full_name, role, specialty, hourly_rate, customer_id, phone FROM users WHERE id = ?').get(user_id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ token: signToken(user), user });
});
