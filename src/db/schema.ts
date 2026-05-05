export const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS items (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    normalized_name TEXT NOT NULL UNIQUE,
    created_at INTEGER NOT NULL
  )`,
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
  `ALTER TABLE items ADD COLUMN category TEXT`,
  `ALTER TABLE items ADD COLUMN notes TEXT`,
  `ALTER TABLE places ADD COLUMN parent_place_id TEXT REFERENCES places(id)`,
  `ALTER TABLE places ADD COLUMN is_favorite INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE places ADD COLUMN last_used_at INTEGER`,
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
