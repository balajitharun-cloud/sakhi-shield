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
    const email = a.clean(body.email, 120).toLowerCase();
    const password = String(body.password || '');
    await db.ensureSchema();
    const found = await db.pool.query(
      'SELECT id, name, email, password_hash, created_at FROM users WHERE email = $1',
      [email]
    );
    const user = found.rows[0];
    if (!user || !(await a.verifyPassword(password, user.password_hash))) {
      return a.json(res, 401, { error: 'Invalid email or password.' });
    }
    return a.json(res, 200, { token: a.signToken(user), user: a.publicUser(user) });
  } catch (e) {
    if (e && e.statusCode) return a.json(res, e.statusCode, { error: e.message });
    return a.json(res, 500, { error: 'Server error while signing in.' });
  }
};
