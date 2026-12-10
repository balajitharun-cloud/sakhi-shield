'use strict';

/**
 * Postgres pool for the Vercel serverless API.
 *
 * The database is a Vercel Postgres (Neon) database connected to this
 * project: Vercel injects POSTGRES_URL automatically. Locally, point
 * POSTGRES_URL (or DATABASE_URL) at any Postgres instance.
 */

const { Pool } = require('pg');

const CONNECTION_STRING =
  process.env.POSTGRES_URL ||
  process.env.DATABASE_URL ||
  process.env.POSTGRES_PRISMA_URL ||
  '';

const pool = new Pool(
  CONNECTION_STRING
    ? { connectionString: CONNECTION_STRING, max: 3, ssl: CONNECTION_STRING.includes('localhost') ? undefined : { rejectUnauthorized: false } }
    : {}
);

function isConfigured() {
  return Boolean(CONNECTION_STRING);
}

let schemaReady = null;

function ensureSchema() {
  if (!schemaReady) {
    schemaReady = pool
      .query(`
        CREATE TABLE IF NOT EXISTS users (
          id            SERIAL PRIMARY KEY,
          name          TEXT NOT NULL,
          email         TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
        );

        CREATE TABLE IF NOT EXISTS contacts (
          id         SERIAL PRIMARY KEY,
          user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          name       TEXT NOT NULL,
          phone      TEXT,
          email      TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );

        CREATE INDEX IF NOT EXISTS idx_contacts_user ON contacts(user_id);
      `)
      .catch((e) => {
        schemaReady = null;
        throw e;
      });
  }
  return schemaReady;
}

module.exports = { pool, ensureSchema, isConfigured };
