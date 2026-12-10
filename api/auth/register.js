'use strict';

const db = require('../_lib/db');
const a = require('../_lib/auth');

module.exports = async (req, res) => {
  if (a.handleOptions(req, res)) return;
  if (req.method !== 'POST') return a.json(res, 405, { error: 'Method not allowed.' });
  try {
    if (!db.isConfigured()) {
      return a.json(res, 503, { error: 'No database is connected to this project yet. Create a Vercel Postgres database and connect it to this project, then redeploy.' });
    }
    const body = await a.readJson(req);
    const name = a.clean(body.name, 60);
    const email = a.clean(body.email, 120).toLowerCase();
    const password = String(body.password || '');
    if (!name) return a.json(res, 400, { error: 'Name is required.' });
    if (!a.isEmail(email)) return a.json(res, 400, { error: 'A valid email is required.' });
    if (password.length < 6) return a.json(res, 400, { error: 'Password must be at least 6 characters.' });

    await db.ensureSchema();
    const dup = await db.pool.query('SELECT id FROM users WHERE email = $1', [email]);
    if (dup.rowCount > 0) return a.json(res, 409, { error: 'That email is already registered.' });

    const hash = await a.hashPassword(password);
    const ins = await db.pool.query(
      'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email, created_at',
      [name, email, hash]
    );
    const user = ins.rows[0];
    return a.json(res, 201, { token: a.signToken(user), user: a.publicUser(user) });
  } catch (e) {
    if (e && e.statusCode) return a.json(res, e.statusCode, { error: e.message });
    if (e && e.code === '23505') return a.json(res, 409, { error: 'That email is already registered.' });
    return a.json(res, 500, { error: 'Server error while creating the account.' });
  }
};
