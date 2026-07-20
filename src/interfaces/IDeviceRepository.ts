import { IDevice }      from '../models/IDevice';
import { DeviceFilter } from '../models/DeviceFilter';

/**
 * Contract that every database backend must satisfy.
 * data-catalog-api ships a SqliteDeviceRepository.
 * Future implementations (SqlServerDeviceRepository, DynamoDbDeviceRepository,
 * MongoDbDeviceRepository, InMemoryDeviceRepository …) just implement this
 * interface — DeviceService never changes.
 */
export interface IDeviceRepository {
    /** Total number of stored devices — used for auto-scrape guard. */
    count(): number;

    /** Returns all devices ordered by name. */
    findAll(): IDevice[];

    /**
     * Returns devices that match ALL provided filter fields.
     * Undefined fields are ignored (treated as "no constraint").
     */
    findByFilter(filter: DeviceFilter): IDevice[];

    /**
     * Returns a single device by its internal ID.
     * Returns null when no record is found — callers decide how to handle it.
     */
    findById(id: number): IDevice | null;

    /**
     * Inserts new devices and updates existing ones (matched by URL).
     * Must be atomic — either all succeed or none persist.
     * Returns counts of inserted and updated rows.
     */
    upsertAll(devices: IDevice[]): { inserted: number; updated: number };
}

