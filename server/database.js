import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { salon } from './config.js';

function sqlString(value) {
  return `'${value.replaceAll("'", "''")}'`;
}

export function createDatabase(path = process.env.DATABASE_PATH || '.data/bookings.sqlite') {
  const resolvedPath = resolve(path);
  const defaultBranch = salon.branches[0];
  mkdirSync(dirname(resolvedPath), { recursive: true });
  const db = new Database(resolvedPath);
  db.pragma('journal_mode = WAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY,
      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      branch_id TEXT NOT NULL DEFAULT ${sqlString(defaultBranch.id)},
      branch_name TEXT NOT NULL DEFAULT ${sqlString(defaultBranch.name)},
      service_id TEXT NOT NULL,
      service_name TEXT NOT NULL,
      price_cents INTEGER NOT NULL,
      date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS admin_sessions (
      token_hash TEXT PRIMARY KEY,
      expires_at TEXT NOT NULL
    );
  `);

  const columns = new Set(db.pragma('table_info(bookings)').map((column) => column.name));
  if (!columns.has('branch_id')) {
    db.exec(`ALTER TABLE bookings ADD COLUMN branch_id TEXT NOT NULL DEFAULT ${sqlString(defaultBranch.id)}`);
  }
  if (!columns.has('branch_name')) {
    db.exec(`ALTER TABLE bookings ADD COLUMN branch_name TEXT NOT NULL DEFAULT ${sqlString(defaultBranch.name)}`);
  }
  db.prepare('UPDATE bookings SET branch_id = ? WHERE branch_id IS NULL').run(defaultBranch.id);
  db.prepare('UPDATE bookings SET branch_name = ? WHERE branch_name IS NULL').run(defaultBranch.name);
  db.exec(`
    CREATE INDEX IF NOT EXISTS bookings_by_date ON bookings(date, start_time);
    CREATE INDEX IF NOT EXISTS bookings_by_branch_date ON bookings(branch_id, date, start_time);
  `);
  return db;
}
