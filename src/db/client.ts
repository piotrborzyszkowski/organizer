import * as SQLite from 'expo-sqlite';
import { SCHEMA_STATEMENTS, MIGRATION_STATEMENTS } from './schema';

let _db: SQLite.SQLiteDatabase | null = null;

export async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (_db) return _db;
  _db = await SQLite.openDatabaseAsync('where-i-left-it.db');
  for (const stmt of SCHEMA_STATEMENTS) {
    await _db.execAsync(stmt);
  }
  for (const stmt of MIGRATION_STATEMENTS) {
    try {
      await _db.execAsync(stmt);
    } catch {
      // Column already exists on existing installs — safe to ignore
    }
  }
  return _db;
}
