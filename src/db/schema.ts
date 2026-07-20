export const CREATE_DEVICES_TABLE = `
  CREATE TABLE IF NOT EXISTS devices (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT    NOT NULL,
    url         TEXT    NOT NULL UNIQUE,
    description TEXT    NOT NULL DEFAULT '',
    type        TEXT    NOT NULL,
    scraped_at  TEXT    NOT NULL
  )
`;

export const CREATE_DEVICE_MODELS_TABLE = `
  CREATE TABLE IF NOT EXISTS device_models (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id    INTEGER NOT NULL,
    model_number TEXT    NOT NULL,
    connectors   INTEGER,
    FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE
  )
`;

export const CREATE_INDEX_DEVICES_TYPE = `
  CREATE INDEX IF NOT EXISTS idx_devices_type ON devices(type)
`;

export const CREATE_INDEX_DEVICES_URL = `
  CREATE UNIQUE INDEX IF NOT EXISTS idx_devices_url ON devices(url)
`;

