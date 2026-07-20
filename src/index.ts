// ─────────────────────────────────────────────────────────────────────────────
//  Full service  (scrape + persist + query)
//  Usage:
//    import { DeviceService } from 'device-catalog-core';
//    const svc = new DeviceService({ dbPath: './data/devices.db' });
//    const devices = await svc.getAllDevices();
// ─────────────────────────────────────────────────────────────────────────────
export { DeviceService }            from './service/DeviceService';
export type { DeviceServiceConfig } from './service/DeviceService';

// ─────────────────────────────────────────────────────────────────────────────
//  Scraper only  (no DB, no persistence)
//  Usage:
//    import { ScraperFacade } from 'device-catalog-core';
//    const scraper = new ScraperFacade();
//    const devices = await scraper.run();   // raw IDevice[], nothing stored
// ────────────────────────────────────────────────────────────────────────────
export { ScraperFacade }    from './scraper/ScraperFacade';
export { MedtronicScraper } from './scraper/MedtronicScraper';

// ─────────────────────────────────────────────────────────────────────────────
//  DATABASE  — exported so consumers can plug in custom backends
// ─────────────────────────────────────────────────────────────────────────────
export { Database }                  from './db/Database';
export { SqliteDeviceRepository }    from './db/SqliteDeviceRepository';
export { InMemoryDeviceRepository }  from './db/InMemoryDeviceRepository';

// ─────────────────────────────────────────────────────────────────────────────
//  INTERFACES  — implement these to add a new DB backend
// ────────────────────────────────────────────────────────────────────────────
export type { IScraperModule }    from './interfaces/IScraperModule';
export type { IDeviceRepository } from './interfaces/IDeviceRepository';

// ─────────────────────────────────────────────────────────────────────────────
//  MODELS
// ─────────────────────────────────────────────────────────────────────────────
export { DeviceType }         from './models/DeviceType';
export type { IDevice }       from './models/IDevice';
export type { IDeviceModel }  from './models/IDeviceModel';
export type { DeviceFilter }  from './models/DeviceFilter';
export type { ScraperConfig } from './models/ScraperConfig';
export type { ScrapeSummary } from './models/ScrapeSummary';
export type { RawProduct }    from './models/RawProduct';
export type { CoveoConfig }   from './models/CoveoConfig';

// ────────────────────────────────────────────────────────────────────────────
//  ERRORS
// ─────────────────────────────────────────────────────────────────────────────
export { NetworkError }  from './errors/NetworkError';
export { ParseError }    from './errors/ParseError';
export { NotFoundError } from './errors/NotFoundError';

// ─────────────────────────────────────────────────────────────────────────────
//  UTILITIES  — for consumers that extend the library
// ─────────────────────────────────────────────────────────────────────────────
export { DeviceNormalizer }  from './normalizer/DeviceNormalizer';
export { TerminologyMap }    from './normalizer/TerminologyMap';
export { HtmlParser }        from './parser/HtmlParser';
export { HttpClient }        from './http/HttpClient';
export { TokenExtractor }    from './http/TokenExtractor';
export { CoveoSearchClient } from './http/CoveoSearchClient';
