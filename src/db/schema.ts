export const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS items (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    normalized_name TEXT NOT NULL UNIQUE,
    category_id TEXT REFERENCES categories(id),
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    normalized_name TEXT NOT NULL UNIQUE,
    last_used_at INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_categories_normalized ON categories(normalized_name)`,
  `CREATE INDEX IF NOT EXISTS idx_categories_last_used ON categories(last_used_at DESC)`,
  `CREATE TABLE IF NOT EXISTS places (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    room TEXT,
    notes TEXT,
    photo_uri TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS placements (
    id TEXT PRIMARY KEY NOT NULL,
    item_id TEXT NOT NULL REFERENCES items(id),
    place_id TEXT NOT NULL REFERENCES places(id),
    saved_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_placements_item_saved ON placements(item_id, saved_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_items_normalized ON items(normalized_name)`,
];

export const MIGRATION_STATEMENTS = [
  `ALTER TABLE items ADD COLUMN photo_uri TEXT`,
  `ALTER TABLE items ADD COLUMN category_id TEXT REFERENCES categories(id)`,
  `ALTER TABLE items ADD COLUMN notes TEXT`,
  `ALTER TABLE places ADD COLUMN parent_place_id TEXT REFERENCES places(id)`,
  `ALTER TABLE places ADD COLUMN is_favorite INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE places ADD COLUMN last_used_at INTEGER`,
  // Backend metadata only (e.g. recognition tags). Stored as a JSON array of
  // strings; not surfaced in the UI or the search index.
  `ALTER TABLE items ADD COLUMN tags TEXT`,
];

// Append-only movement log for the "in hand" / "taken" feature.
// Each row represents a state transition; latest row per item_id is current state.
export const MOVEMENT_SCHEMA = `CREATE TABLE IF NOT EXISTS item_movements (
  id TEXT PRIMARY KEY NOT NULL,
  item_id TEXT NOT NULL REFERENCES items(id),
  from_place_id TEXT REFERENCES places(id),
  to_place_id TEXT REFERENCES places(id),
  state TEXT NOT NULL CHECK(state IN ('placed', 'in_hand')),
  taken_from_place_id TEXT REFERENCES places(id),
  created_at INTEGER NOT NULL
)`;

export const MOVEMENT_INDEXES = [
  `CREATE INDEX IF NOT EXISTS idx_movements_item_created ON item_movements(item_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_movements_state ON item_movements(state)`,
  `CREATE INDEX IF NOT EXISTS idx_movements_taken_from ON item_movements(state, taken_from_place_id)`,
];

// One-time data migration: items with no movement record and no placement are the
// invalid "no location + not in hand" state — treat them as in_hand with no origin.
export const DATA_MIGRATION_STATEMENTS = [
  `INSERT INTO item_movements (id, item_id, from_place_id, to_place_id, state, taken_from_place_id, created_at)
   SELECT lower(hex(randomblob(8))) || lower(hex(randomblob(8))), id, NULL, NULL, 'in_hand', NULL, (strftime('%s', 'now') * 1000)
   FROM items
   WHERE id NOT IN (SELECT DISTINCT item_id FROM item_movements)
     AND id NOT IN (SELECT DISTINCT item_id FROM placements)`,
];
