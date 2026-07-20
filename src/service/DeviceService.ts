import { IDevice }            from '../models/IDevice';
import { DeviceFilter }       from '../models/DeviceFilter';
import { ScrapeSummary }      from '../models/ScrapeSummary';
import { IDeviceRepository }  from '../interfaces/IDeviceRepository';
import { ScraperFacade }      from '../scraper/ScraperFacade';
import { Database }           from '../db/Database';
import { SqliteDeviceRepository } from '../db/SqliteDeviceRepository';

const DEFAULT_MEDTRONIC_URL =
    'https://www.medtronic.com/en-us/healthcare-professionals/products/cardiac-rhythm.html';

export interface DeviceServiceConfig {
    /**
     * Path to the SQLite database file.
     * The directory is created automatically if it does not exist.
     * Default: './data/devices.db'
     */
    dbPath?: string;

    /**
     * Override the Medtronic listing page URL.
     */
    scraperUrl?: string;

    /** HTTP fetch timeout in milliseconds. Default: 30 000. */
    timeoutMs?: number;

    /**
     * Provide a custom IDeviceRepository to replace the bundled SQLite
     * backend with any other storage engine.
     *
     * When set, `dbPath` is completely ignored — your repository owns
     * its own connection lifecycle.
     *
     * Examples:
     *   new DeviceService({ repository: new InMemoryDeviceRepository() })
     *   new DeviceService({ repository: new SqlServerDeviceRepository(connStr) })
     *   new DeviceService({ repository: new DynamoDbDeviceRepository(tableName) })
     */
    repository?: IDeviceRepository;
}

/**
 * ═══════════════════════════════════════════════════════════════════
 *  PRIMARY PUBLIC API OF  device-catalog-core
 * ═══════════════════════════════════════════════════════════════════
 *
 *  Full service (scrape + persist + query)
 *  ─────────────────────────────────────────────────
 *  import { DeviceService } from 'device-catalog-core';
 *
 *  const svc = new DeviceService({ dbPath: './data/devices.db' });
 *
 *  await svc.getAllDevices();                     // auto-scrapes if DB empty
 *  await svc.getFilteredDevices({ type: 'ICD' }); // filtered query
 *  await svc.getById(1);                          // single device
 *  await svc.triggerScrape();                     // force on-demand scrape
 *
 *
 *  Scraper only (no DB, no persistence)
 *  ────────────────────────────────────────────────
 *  import { ScraperFacade } from 'device-catalog-core';
 *
 *  const scraper = new ScraperFacade();
 *  const devices = await scraper.run();           // raw IDevice[], nothing stored
 * ═══════════════════════════════════════════════════════════════════
 */
export class DeviceService {
    private readonly repository: IDeviceRepository;
    private readonly scraper:    ScraperFacade;

    constructor(config: DeviceServiceConfig = {}) {
        if (config.repository) {
            // Consumer supplied their own backend — use it as-is
            this.repository = config.repository;
        } else {
            // Default: SQLite — init is idempotent, safe to call multiple times
            Database.init(config.dbPath ?? './data/devices.db');
            this.repository = new SqliteDeviceRepository();
        }

        this.scraper = new ScraperFacade({
            baseUrl:   config.scraperUrl ?? DEFAULT_MEDTRONIC_URL,
            timeoutMs: config.timeoutMs,
        });
    }

    /**
     * Returns all devices from the database.
     * Automatically scrapes and stores data if the database is empty,
     * so the caller always receives results without a separate setup step.
     */
    async getAllDevices(): Promise<IDevice[]> {
        if (this.repository.count() === 0) {
            console.log('[DeviceService] DB empty — running auto-scrape.');
            await this.triggerScrape();
        }
        return this.repository.findAll();
    }

    /**
     * Returns devices matching the supplied filter criteria.
     * All filter fields are optional — omitted fields are not applied.
     * Automatically scrapes if the database is empty.
     */
    async getFilteredDevices(filter: DeviceFilter): Promise<IDevice[]> {
        if (this.repository.count() === 0) {
            console.log('[DeviceService] DB empty — running auto-scrape.');
            await this.triggerScrape();
        }
        return this.repository.findByFilter(filter);
    }

    /**
     * Returns a single device by its internal numeric ID.
     * Throws an error with statusCode 404 attached if not found —
     * data-catalog-api's ErrorHandler maps this to an HTTP 404 response.
     */
    async getById(id: number): Promise<IDevice> {
        const device = this.repository.findById(id);
        if (!device) {
            const err = new Error(`Device with id ${id} not found`);
            (err as Error & { statusCode: number }).statusCode = 404;
            throw err;
        }
        return device;
    }

    /**
     * Forces a full scrape of the Medtronic website regardless of
     * whether the database already contains data.
     * Upserts all scraped results and returns a summary.
     */
    async triggerScrape(): Promise<ScrapeSummary> {
        console.log('[DeviceService] Starting scrape...');
        const devices               = await this.scraper.run();
        const { inserted, updated } = this.repository.upsertAll(devices);
        const summary: ScrapeSummary = { inserted, updated, scrapedAt: new Date() };
        console.log(
            `[DeviceService] Scrape complete — inserted: ${inserted}, updated: ${updated}`
        );
        return summary;
    }
}

