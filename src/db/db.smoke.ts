import Database from 'better-sqlite3';

const db = new Database('./test.db');

db.exec(`  CREATE TABLE IF NOT EXISTS smoke_test (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL
  )`);

const insert = db.prepare('INSERT INTO smoke_test (name) VALUES (?)');
insert.run('device-catalog-core is working');

const rows = db.prepare('SELECT * FROM smoke_test').all();
console.log('SQLite smoke test passed:', rows);

db.close();