import BetterSqlite3      from 'better-sqlite3';
import { IDevice }        from '../models/IDevice';
import { IDeviceModel }   from '../models/IDeviceModel';
import { DeviceFilter }   from '../models/DeviceFilter';
import { IDeviceRepository } from '../interfaces/IDeviceRepository';
import { Database }       from './Database';

interface DeviceRow {
    id:          number;
    name:        string;
    url:         string;
    description: string;
    type:        string;
    scraped_at:  string;
}

interface ModelRow {
    id:           number;
    device_id:    number;
    model_number: string;
    connectors:   number | null;
}

/**
 * Default SQLite implementation of IDeviceRepository.
 * Bundled inside device-catalog-core so consumers get persistence for free.
 *
 * To use a different database, implement IDeviceRepository and pass it to
 * DeviceService via the `repository` config option:
 *   new DeviceService({ repository: new MyPostgresRepository() })
 */
export class SqliteDeviceRepository implements IDeviceRepository {
    private get db(): BetterSqlite3.Database {
        return Database.getInstance();
    }

    count(): number {
        const row = this.db
            .prepare<[], { total: number }>('SELECT COUNT(*) AS total FROM devices')
            .get();
        return row?.total ?? 0;
    }

    findAll(): IDevice[] {
        return this.db
            .prepare<[], DeviceRow>('SELECT * FROM devices ORDER BY name ASC')
            .all()
            .map(r => this.toDevice(r));
    }

    findByFilter(filter: DeviceFilter): IDevice[] {
        const conditions: string[] = [];
        const params: unknown[]    = [];

        if (filter.type) {
            conditions.push('d.type = ?');
            params.push(filter.type);
        }
        if (filter.name) {
            conditions.push('d.name LIKE ?');
            params.push(`%${filter.name}%`);
        }
        if (filter.modelNumber) {
            conditions.push(
                'EXISTS (SELECT 1 FROM device_models dm ' +
                'WHERE dm.device_id = d.id AND dm.model_number LIKE ?)'
            );
            params.push(`%${filter.modelNumber}%`);
        }

        const where = conditions.length > 0
            ? `WHERE ${conditions.join(' AND ')}`
            : '';

        return this.db
            .prepare<unknown[], DeviceRow>(
                `SELECT d.* FROM devices d ${where} ORDER BY d.name ASC`
            )
            .all(...params)
            .map(r => this.toDevice(r));
    }

    findById(id: number): IDevice | null {
        const row = this.db
            .prepare<[number], DeviceRow>('SELECT * FROM devices WHERE id = ?')
            .get(id);
        return row ? this.toDevice(row) : null;
    }

    upsertAll(devices: IDevice[]): { inserted: number; updated: number } {
        let inserted = 0;
        let updated  = 0;

        const upsertDevice = this.db.prepare(`
      INSERT INTO devices (name, url, description, type, scraped_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(url) DO UPDATE SET
        name        = excluded.name,
        description = excluded.description,
        type        = excluded.type,
        scraped_at  = excluded.scraped_at
    `);

        const deleteModels = this.db.prepare(
            'DELETE FROM device_models WHERE device_id = ?'
        );
        const insertModel = this.db.prepare(
            'INSERT INTO device_models (device_id, model_number, connectors) VALUES (?, ?, ?)'
        );
        const getByUrl = this.db.prepare<[string], { id: number }>(
            'SELECT id FROM devices WHERE url = ?'
        );

        this.db.transaction((devicesToSave: IDevice[]) => {
            for (const device of devicesToSave) {
                const scrapedAt = (device.scrapedAt ?? new Date()).toISOString();
                const existing  = getByUrl.get(device.url);

                existing ? updated++ : inserted++;

                const result   = upsertDevice.run(
                    device.name, device.url, device.description, device.type, scrapedAt
                );
                const deviceId = existing?.id ?? Number(result.lastInsertRowid);

                deleteModels.run(deviceId);
                for (const model of device.models) {
                    insertModel.run(deviceId, model.modelNumber, model.connectors ?? null);
                }
            }
        })(devices);

        return { inserted, updated };
    }

    private toDevice(row: DeviceRow): IDevice {
        const models = this.db
            .prepare<[number], ModelRow>(
                'SELECT * FROM device_models WHERE device_id = ?'
            )
            .all(row.id);

        return {
            id:          row.id,
            name:        row.name,
            url:         row.url,
            description: row.description,
            type:        row.type as IDevice['type'],
            models:      models.map(m => ({
                modelNumber: m.model_number,
                ...(m.connectors !== null ? { connectors: m.connectors } : {}),
            } as IDeviceModel)),
            scrapedAt: new Date(row.scraped_at),
        };
    }
}

