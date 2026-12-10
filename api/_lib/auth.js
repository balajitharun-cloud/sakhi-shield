'use strict';

/**
 * Shared helpers for the serverless API: JSON responses, CORS, body
 * parsing, and the same bcrypt + JWT authentication the Express
 * backend in server/ uses, so tokens work against either.
 */

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const SECRET = process.env.JWT_SECRET || 'dev-insecure-secret-change-me';
const TOKEN_TTL = '30d';
const ROUNDS = 10;

async function hashPassword(plain) {
  return bcrypt.hash(plain, ROUNDS);
}

async function verifyPassword(plain, hash) {
  return bcrypt.compare(plain, hash);
}

function signToken(user) {
  return jwt.sign({ sub: user.id, email: user.email, name: user.name }, SECRET, { expiresIn: TOKEN_TTL });
}

function verifyToken(token) {
  try {
    return jwt.verify(token, SECRET);
  } catch (e) {
    return null;
  }
}

function applyCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

/** Answers the CORS preflight; returns true when it was handled. */
function handleOptions(req, res) {
  applyCors(res);
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return true;
  }
  return false;
}

function json(res, status, payload) {
  applyCors(res);
  res.status(status).setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

function readJson(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > (limit || 100 * 1024)) {
        reject(Object.assign(new Error('Body too large.'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (e) {
        reject(Object.assign(new Error('Invalid JSON body.'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function clean(value, max) {
  return String(value == null ? '' : value).trim().slice(0, max || 200);
}

function isEmail(s) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(s || ''));
}

/** Reads the `Authorization: Bearer <token>` header and returns the payload or null. */
function userFromRequest(req) {
  const header = (req.headers && req.headers.authorization) || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
  const payload = token && verifyToken(token);
  if (!payload) return null;
  return { id: payload.sub, email: payload.email, name: payload.name };
}

function publicUser(u) {
  return { id: u.id, name: u.name, email: u.email, createdAt: u.created_at || u.createdat || null };
}

module.exports = {
  hashPassword,
  verifyPassword,
  signToken,
  verifyToken,
  handleOptions,
  json,
  readJson,
  clean,
  isEmail,
  userFromRequest,
  publicUser
};
