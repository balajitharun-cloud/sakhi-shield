'use strict';

const db = require('../_lib/db');
const a = require('../_lib/auth');

module.exports = async (req, res) => {
  if (a.handleOptions(req, res)) return;
  if (req.method !== 'GET') return a.json(res, 405, { error: 'Method not allowed.' });
  const user = a.userFromRequest(req);
  if (!user) return a.json(res, 401, { error: 'Not authenticated. Provide a valid Bearer token.' });
  try {
    await db.ensureSchema();
    const found = await db.pool.query(
      'SELECT id, name, email, created_at FROM users WHERE id = $1',
      [user.id]
    );
    if (!found.rows[0]) return a.json(res, 404, { error: 'User not found.' });
    return a.json(res, 200, { user: a.publicUser(found.rows[0]) });
  } catch (e) {
    if (e && e.code === 'ECONNREFUSED') return a.json(res, 503, { error: 'Database unreachable.' });
    return a.json(res, 500, { error: 'Server error.' });
  }
};
