'use strict';

const db = require('../_lib/db');
const a = require('../_lib/auth');

module.exports = async (req, res) => {
  if (a.handleOptions(req, res)) return;
  const user = a.userFromRequest(req);
  if (!user) return a.json(res, 401, { error: 'Not authenticated. Provide a valid Bearer token.' });
  try {
    if (!db.isConfigured()) {
      return a.json(res, 503, { error: 'No database is connected to this project yet. Create a Vercel Postgres database and connect it to this project, then redeploy.' });
    }
    await db.ensureSchema();

    if (req.method === 'GET') {
      const rows = await db.pool.query(
        'SELECT id, name, phone, email, created_at FROM contacts WHERE user_id = $1 ORDER BY id',
        [user.id]
      );
      return a.json(res, 200, { contacts: rows.rows });
    }

    if (req.method === 'POST') {
      const body = await a.readJson(req);
      const name = a.clean(body.name, 60);
      const phone = a.clean(body.phone, 24);
      const email = a.clean(body.email, 120).toLowerCase();
      if (!name) return a.json(res, 400, { error: 'Contact name is required.' });
      if (!phone && !email) return a.json(res, 400, { error: 'Provide a phone number, an email, or both.' });
      if (email && !a.isEmail(email)) return a.json(res, 400, { error: 'That email is not valid.' });
      const count = await db.pool.query('SELECT COUNT(*)::int AS n FROM contacts WHERE user_id = $1', [user.id]);
      if (count.rows[0].n >= 8) return a.json(res, 400, { error: 'Limit reached - up to 8 trusted contacts.' });
      const ins = await db.pool.query(
        'INSERT INTO contacts (user_id, name, phone, email) VALUES ($1, $2, $3, $4) RETURNING id, name, phone, email, created_at',
        [user.id, name, phone || null, email || null]
      );
      return a.json(res, 201, { contact: ins.rows[0] });
    }

    return a.json(res, 405, { error: 'Method not allowed.' });
  } catch (e) {
    if (e && e.statusCode) return a.json(res, e.statusCode, { error: e.message });
    return a.json(res, 500, { error: 'Server error while handling contacts.' });
  }
};
