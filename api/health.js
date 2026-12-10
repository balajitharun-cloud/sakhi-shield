'use strict';

const db = require('../_lib/db');
const a = require('../_lib/auth');

module.exports = async (req, res) => {
  if (a.handleOptions(req, res)) return;
  return a.json(res, 200, { ok: true, db: db.isConfigured() });
};
