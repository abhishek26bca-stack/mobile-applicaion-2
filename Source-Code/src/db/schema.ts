export const DATABASE_NAME = 'native-plant-finder.db';
export const DATABASE_VERSION = 2;

export const MIGRATION_001_SQL = `
CREATE TABLE IF NOT EXISTS plants_local (
  id TEXT PRIMARY KEY NOT NULL,
  common_name TEXT NOT NULL,
  scientific_name TEXT NOT NULL,
  family TEXT,
  description TEXT,
  native_region TEXT,
  habitat TEXT,
  bloom_season TEXT,
  image_url TEXT,
  is_published INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  synced_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_plants_local_name ON plants_local(common_name COLLATE NOCASE);

CREATE TABLE IF NOT EXISTS plant_notes_local (
  id TEXT PRIMARY KEY NOT NULL,
  plant_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  title TEXT,
  body TEXT NOT NULL,
  location_text TEXT,
  observed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  sync_state TEXT NOT NULL DEFAULT 'synced' CHECK (sync_state IN ('synced', 'pending', 'conflict')),
  last_server_updated_at TEXT,
  client_mutation_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_notes_local_user ON plant_notes_local(user_id, deleted_at, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_notes_local_plant ON plant_notes_local(plant_id, user_id);

CREATE TABLE IF NOT EXISTS note_conflicts (
  note_id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  local_json TEXT NOT NULL,
  server_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS favorites_local (
  user_id TEXT NOT NULL,
  plant_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  sync_state TEXT NOT NULL DEFAULT 'synced',
  client_mutation_id TEXT,
  PRIMARY KEY (user_id, plant_id)
);
CREATE INDEX IF NOT EXISTS idx_favorites_local_user ON favorites_local(user_id, deleted_at, created_at DESC);

CREATE TABLE IF NOT EXISTS profile_local (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL,
  display_name TEXT,
  role TEXT NOT NULL DEFAULT 'user',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS mutation_outbox (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('note', 'favorite')),
  entity_id TEXT NOT NULL,
  operation TEXT NOT NULL CHECK (operation IN ('create', 'update', 'delete')),
  payload_json TEXT NOT NULL,
  client_mutation_id TEXT NOT NULL UNIQUE,
  base_updated_at TEXT,
  created_at INTEGER NOT NULL,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  last_attempt_at INTEGER,
  last_error TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_flight', 'failed', 'error'))
);
CREATE INDEX IF NOT EXISTS idx_outbox_user_status ON mutation_outbox(user_id, status, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_outbox_entity ON mutation_outbox(user_id, entity_type, entity_id);

CREATE TABLE IF NOT EXISTS sync_state (
  user_id TEXT NOT NULL DEFAULT '',
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  PRIMARY KEY (user_id, key)
);
`;

export const MIGRATION_002_SQL = `
ALTER TABLE plants_local ADD COLUMN sunlight TEXT;
ALTER TABLE plants_local ADD COLUMN soil TEXT;
ALTER TABLE plants_local ADD COLUMN water TEXT;
ALTER TABLE plants_local ADD COLUMN growing_conditions TEXT;
CREATE INDEX IF NOT EXISTS idx_plants_local_sunlight ON plants_local(sunlight);
`;
