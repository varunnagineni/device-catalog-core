import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { DeviceService }            from './DeviceService';
import { InMemoryDeviceRepository } from '../db/InMemoryDeviceRepository';
import { ScraperFacade }            from '../scraper/ScraperFacade';
import { DeviceType }               from '../models/DeviceType';
import { IDevice }                  from '../models/IDevice';

const PACER: IDevice = {
    name:        'Azure MRI SureScan',
    url:         'https://medtronic.com/azure',
    description: 'A pacemaker',
    type:        DeviceType.Pacer,
    models:      [{ modelNumber: 'W3DR01' }],
    scrapedAt:   new Date(),
};

const ICD_DEVICE: IDevice = {
    name:        'Cobalt XT ICD',
    url:         'https://medtronic.com/cobalt',
    description: 'An ICD',
    type:        DeviceType.ICD,
    models:      [{ modelNumber: 'DDPA2D1' }],
    scrapedAt:   new Date(),
};

// Helper: creates a DeviceService wired to InMemory + spy-able ScraperFacade
function buildService(initial: IDevice[] = []) {
    const repo    = new InMemoryDeviceRepository(initial);
    const scraper = new ScraperFacade();
    const service = new DeviceService({ repository: repo });
    // Inject the spy-able scraper instance
    (service as unknown as { scraper: ScraperFacade }).scraper = scraper;
    return { service, repo, scraper };
}

describe('DeviceService', () => {
    afterEach(async () => jest.restoreAllMocks());

    // ── getAllDevices ────────────────────────────────────────────────────────────

    describe('getAllDevices', () => {
        it('returns stored devices without scraping when DB has data', async () => {
            const { service, scraper } = buildService([PACER]);
            const spy = jest.spyOn(scraper, 'run').mockResolvedValue([]);

            const result = await service.getAllDevices();

            expect(result).toHaveLength(1);
            expect(spy).not.toHaveBeenCalled();
        });

        it('auto-scrapes and persists when DB is empty', async () => {
            const { service, repo, scraper } = buildService();
            jest.spyOn(scraper, 'run').mockResolvedValue([PACER]);

            const result = await service.getAllDevices();

            expect(result).toHaveLength(1);
            expect(repo.count()).toBe(1);
        });

        it('returns devices sorted by name', async () => {
            const { service } = buildService([ICD_DEVICE, PACER]);

            const result = await service.getAllDevices();

            expect(result[0].name).toBe('Azure MRI SureScan');
            expect(result[1].name).toBe('Cobalt XT ICD');
        });
    });

    // ── getFilteredDevices ──���────────────────────────────────────────────────────

    describe('getFilteredDevices', () => {
        it('filters by type', async () => {
            const { service } = buildService([PACER, ICD_DEVICE]);

            const pacers = await service.getFilteredDevices({ type: DeviceType.Pacer });

            expect(pacers).toHaveLength(1);
            expect(pacers[0].type).toBe(DeviceType.Pacer);
        });

        it('filters by name (case-insensitive partial match)', async () => {
            const { service } = buildService([PACER, ICD_DEVICE]);

            const result = await service.getFilteredDevices({ name: 'azure' });

            expect(result).toHaveLength(1);
            expect(result[0].name).toBe('Azure MRI SureScan');
        });

        it('filters by modelNumber', async () => {
            const { service } = buildService([PACER, ICD_DEVICE]);

            const result = await service.getFilteredDevices({ modelNumber: 'W3DR01' });

            expect(result).toHaveLength(1);
        });

        it('returns empty array when filter has no matches', async () => {
            const { service } = buildService([PACER]);

            const result = await service.getFilteredDevices({ type: DeviceType.Loop });

            expect(result).toHaveLength(0);
        });

        it('auto-scrapes when DB is empty', async () => {
            const { service, scraper } = buildService();
            jest.spyOn(scraper, 'run').mockResolvedValue([PACER]);

            await service.getFilteredDevices({ type: DeviceType.ICD });

            expect(scraper.run).toHaveBeenCalledTimes(1);
        });
    });

    // ── getById ──────────────────────────────────────────────────────────────────

    describe('getById', () => {
        it('returns the correct device by id', async () => {
            const { service, repo } = buildService([PACER]);
            const stored = repo.findAll()[0];

            const result = await service.getById(stored.id!);

            expect(result.name).toBe(PACER.name);
        });

        it('throws with statusCode 404 for an unknown id', async () => {
            const { service } = buildService();

            await expect(service.getById(9999)).rejects.toMatchObject({
                statusCode: 404,
                message: expect.stringContaining('9999'),
            });
        });
    });

    // ── triggerScrape ────────────────────────────────────────────────────────────

    describe('triggerScrape', () => {
        it('scrapes, persists, and returns correct insert summary', async () => {
            const { service, repo, scraper } = buildService();
            jest.spyOn(scraper, 'run').mockResolvedValue([PACER, ICD_DEVICE]);

            const summary = await service.triggerScrape();

            expect(summary.inserted).toBe(2);
            expect(summary.updated).toBe(0);
            expect(summary.scrapedAt).toBeInstanceOf(Date);
            expect(repo.count()).toBe(2);
        });

        it('counts same-URL device as updated on second scrape', async () => {
            const { service, scraper } = buildService();
            jest.spyOn(scraper, 'run').mockResolvedValue([PACER]);

            await service.triggerScrape();
            const summary = await service.triggerScrape();

            expect(summary.inserted).toBe(0);
            expect(summary.updated).toBe(1);
        });

        it('propagates errors from the scraper', async () => {
            const { service, scraper } = buildService();
            jest.spyOn(scraper, 'run').mockRejectedValue(new Error('Coveo unreachable'));

            await expect(service.triggerScrape()).rejects.toThrow('Coveo unreachable');
        });
    });
});