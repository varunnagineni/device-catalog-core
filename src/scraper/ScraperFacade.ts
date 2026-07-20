import { IDevice } from '../models/IDevice';
import { ScraperConfig } from '../models/ScraperConfig';
import { MedtronicScraper } from './MedtronicScraper';

const DEFAULT_CONFIG: ScraperConfig = {
    baseUrl:   'https://www.medtronic.com/en-us/healthcare-professionals/products/cardiac-rhythm.html',
    timeoutMs: 30_000,
};

/**
 * Thin façade over MedtronicScraper that holds the default ScraperConfig
 * and exposes a single run() method.
 *
 * Usage in DeviceService:
 *   const facade = new ScraperFacade();
 *   const devices = await facade.run();
 */
export class ScraperFacade {
    private readonly config: ScraperConfig;
    private readonly scraper: MedtronicScraper;

    constructor(overrides: Partial<ScraperConfig> = {}) {
        this.config  = { ...DEFAULT_CONFIG, ...overrides };
        this.scraper = new MedtronicScraper();
    }

    async run(): Promise<IDevice[]> {
        return this.scraper.scrape(this.config);
    }
}

