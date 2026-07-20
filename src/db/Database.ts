import BetterSqlite3 from 'better-sqlite3';
import * as fs   from 'fs';
import * as path from 'path';
import {
    CREATE_DEVICES_TABLE,
    CREATE_DEVICE_MODELS_TABLE,
    CREATE_INDEX_DEVICES_TYPE,
    CREATE_INDEX_DEVICES_URL,
} from './schema';

/**
 * Singleton SQLite connection.
 * DeviceService calls Database.init(dbPath) automatically in its constructor —
 * consumers never need to touch this class directly unless they need
 * advanced control (e.g. closing the connection in tests).
 */
export class Database {
    private static instance: BetterSqlite3.Database | null = null;

    /**
     * Opens (or creates) the SQLite file, runs schema migrations, and
     * enables WAL + foreign-key support.
     * Idempotent — safe to call multiple times; only the first call acts.
     */
    static init(dbPath: string): void {
        if (Database.instance) return;

        const dir = path.dirname(path.resolve(dbPath));
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }

        const db = new BetterSqlite3(dbPath);
        db.pragma('journal_mode = WAL');
        db.pragma('foreign_keys = ON');
        db.exec(CREATE_DEVICES_TABLE);
        db.exec(CREATE_DEVICE_MODELS_TABLE);
        db.exec(CREATE_INDEX_DEVICES_TYPE);
        db.exec(CREATE_INDEX_DEVICES_URL);

        Database.instance = db;
        console.log(`[Database] Connected to ${dbPath}`);
    }

    static getInstance(): BetterSqlite3.Database {
        if (!Database.instance) {
            throw new Error(
                '[Database] Not initialised. ' +
                'Pass dbPath to DeviceService or call Database.init(dbPath) manually.'
            );
        }
        return Database.instance;
    }

    /** Closes the connection — call in tests or shutdown hooks. */
    static close(): void {
        Database.instance?.close();
        Database.instance = null;
    }
}

