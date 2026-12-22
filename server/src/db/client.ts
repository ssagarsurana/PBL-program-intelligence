import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { SERVER_CONFIG } from '../config.js';

export type SqliteDb = DatabaseSync;

export function openDatabase(dbPath: string = SERVER_CONFIG.dbPath): SqliteDb {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }
  return db;
}

export function applySchema(db: SqliteDb): void {
  const schemaSql = fs.readFileSync(SERVER_CONFIG.schemaPath, 'utf-8');
  db.exec(schemaSql);
}

let singletonDb: SqliteDb | null = null;

export function getDb(dbPath?: string): SqliteDb {
  if (dbPath) {
    const db = openDatabase(dbPath);
    applySchema(db);
    return db;
  }
  if (!singletonDb) {
    singletonDb = openDatabase(SERVER_CONFIG.dbPath);
    applySchema(singletonDb);
  }
  return singletonDb;
}

export function closeSingletonDb(): void {
  if (singletonDb) {
    singletonDb.close();
    singletonDb = null;
  }
}

export function withTransaction<T>(db: SqliteDb, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}
