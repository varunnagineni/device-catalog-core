import { IDevice }           from '../models/IDevice';
import { DeviceFilter }      from '../models/DeviceFilter';
import { IDeviceRepository } from '../interfaces/IDeviceRepository';

/**
 * Zero-dependency in-memory implementation of IDeviceRepository.
 *
 * Bundled in device-catalog-core for two purposes:
 *  1. Unit / integration tests — no file system, no setup, instant reset
 *  2. Demo consumers that don't need persistence between restarts
 *
 * Usage:
 *   // Tests
 *   const service = new DeviceService({ repository: new InMemoryDeviceRepository() });
 *
 *   // Pre-seeded
 *   const repo = new InMemoryDeviceRepository([existingDevice]);
 */
export class InMemoryDeviceRepository implements IDeviceRepository {
    private store:  IDevice[];
    private nextId: number;

    constructor(initialData: IDevice[] = []) {
        this.store  = initialData.map((d, i) => ({ ...d, id: d.id ?? i + 1 }));
        this.nextId = this.store.length + 1;
    }

    count(): number {
        return this.store.length;
    }

    findAll(): IDevice[] {
        return [...this.store].sort((a, b) => a.name.localeCompare(b.name));
    }

    findByFilter(filter: DeviceFilter): IDevice[] {
        return this.store.filter(d => {
            if (filter.type && d.type !== filter.type) return false;
            if (filter.name &&
                !d.name.toLowerCase().includes(filter.name.toLowerCase())) return false;
            if (filter.modelNumber) {
                const mn = filter.modelNumber.toLowerCase();
                if (!d.models.some(m => m.modelNumber.toLowerCase().includes(mn))) return false;
            }
            return true;
        });
    }

    findById(id: number): IDevice | null {
        return this.store.find(d => d.id === id) ?? null;
    }

    upsertAll(devices: IDevice[]): { inserted: number; updated: number } {
        let inserted = 0;
        let updated  = 0;

        for (const device of devices) {
            const idx = this.store.findIndex(d => d.url === device.url);
            if (idx >= 0) {
                this.store[idx] = { ...device, id: this.store[idx].id };
                updated++;
            } else {
                this.store.push({ ...device, id: this.nextId++ });
                inserted++;
            }
        }
        return { inserted, updated };
    }

    /** Resets the store — call between tests to avoid state leaking. */
    clear(): void {
        this.store  = [];
        this.nextId = 1;
    }
}