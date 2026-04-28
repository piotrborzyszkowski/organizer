import * as SQLite from 'expo-sqlite';
import { SCHEMA_STATEMENTS } from './schema';

let _db: SQLite.SQLiteDatabase | null = null;

export async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (_db) return _db;
  _db = await SQLite.openDatabaseAsync('organizer.db');
  for (const stmt of SCHEMA_STATEMENTS) {
    await _db.execAsync(stmt);
  }
  return _db;
}
