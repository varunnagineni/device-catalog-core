import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { MedtronicScraper }   from './MedtronicScraper';
import { HttpClient }         from '../http/HttpClient';
import { CoveoSearchClient }  from '../http/CoveoSearchClient';
import { HtmlParser }         from '../parser/HtmlParser';
import { DeviceType }         from '../models/DeviceType';
import { RawProduct }         from '../models/RawProduct';

// ── Shared mock data ─────────────────────────────────────────────────────────

const LISTING_HTML = `
  <script>
    accessToken: "tok",
    organizationId: "org",
    pipeline: 'pipe',
    searchHub: 'hub',
  </script>
`;

const MOCK_RAW_PRODUCTS: RawProduct[] = [
    { url: 'https://medtronic.com/azure',  name: 'Azure Pacemaker',  description: 'A pacemaker' },
    { url: 'https://medtronic.com/cobalt', name: 'Cobalt XT ICD',    description: 'An ICD'       },
    { url: 'https://medtronic.com/widget', name: 'Generic Widget',   description: 'Accessory'    },
];

const DETAIL_HTML = `
  <html>
    <head>
      <meta name="products-model_en" content="Azure MRI SureScan"/>
      <meta name="description"       content="Azure pacemaker for AF management"/>
      <meta name="products-type_en"  content="Pacing systems"/>
    </head>
    <body>
      <span class="cfnDetailLink">W3DR01</span>
      <span class="cfnDetailLink">W3SR01</span>
    </body>
  </html>
`;

// ── Tests ────────────────────────────────────────────────────────────────────

describe('MedtronicScraper', () => {
    let httpClient:  HttpClient;
    let coveoClient: CoveoSearchClient;
    let htmlParser:  HtmlParser;
    let scraper:     MedtronicScraper;

    beforeEach(() => {
        httpClient  = new HttpClient();
        coveoClient = new CoveoSearchClient();
        htmlParser  = new HtmlParser();
        scraper     = new MedtronicScraper(httpClient, coveoClient, htmlParser);
    });

    afterEach(async () => jest.restoreAllMocks());

    it('returns IDevice[] for products that match a known DeviceType', async () => {
        jest.spyOn(coveoClient, 'searchAllGroups').mockResolvedValue(MOCK_RAW_PRODUCTS);
        jest.spyOn(httpClient, 'fetchHtml').mockImplementation(async (url: string) => {
            if ((url as string).includes('cardiac-rhythm')) return LISTING_HTML;
            return DETAIL_HTML;
        });

        const devices = await scraper.scrape({
            baseUrl: 'https://www.medtronic.com/en-us/healthcare-professionals/products/cardiac-rhythm.html',
        });

        expect(devices.every(d => d.type !== undefined)).toBe(true);
        expect(devices.find(d => d.name.toLowerCase().includes('widget'))).toBeUndefined();
    });

    it('skips products with no matching DeviceType without throwing', async () => {
        jest.spyOn(httpClient,  'fetchHtml').mockResolvedValue(LISTING_HTML);
        jest.spyOn(coveoClient, 'searchAllGroups').mockResolvedValue([
            { url: 'https://x.com/p1', name: 'Random Accessory', description: 'not a device' },
        ]);

        const devices = await scraper.scrape({ baseUrl: 'https://www.medtronic.com/en-us/...' });
        expect(devices).toHaveLength(0);
    });

    it('continues when one detail page fetch fails', async () => {
        jest.spyOn(coveoClient, 'searchAllGroups').mockResolvedValue([
            { url: 'https://medtronic.com/good', name: 'Azure Pacemaker', description: '' },
            { url: 'https://medtronic.com/bad',  name: 'Cobalt ICD',      description: '' },
        ]);
        jest.spyOn(httpClient, 'fetchHtml').mockImplementation(async (url: string) => {
            if ((url as string).includes('www.medtronic.com')) return LISTING_HTML;
            if ((url as string).includes('/bad')) throw new Error('Network failure');
            return DETAIL_HTML;
        });

        // Must not throw — the bad product is skipped gracefully
        const devices = await scraper.scrape({ baseUrl: 'https://www.medtronic.com/en-us/...' });
        expect(Array.isArray(devices)).toBe(true);
    });

    it('includes model numbers from the detail page', async () => {
        jest.spyOn(httpClient, 'fetchHtml').mockImplementation(async (url: string) =>
            (url as string).includes('www.medtronic.com') ? LISTING_HTML : DETAIL_HTML
        );
        jest.spyOn(coveoClient, 'searchAllGroups').mockResolvedValue([
            { url: 'https://medtronic.com/azure', name: 'Azure Pacemaker', description: 'pacemaker' },
        ]);

        const devices = await scraper.scrape({ baseUrl: 'https://www.medtronic.com/en-us/...' });
        const modelNumbers = devices[0]?.models.map(m => m.modelNumber) ?? [];
        expect(modelNumbers).toContain('W3DR01');
        expect(modelNumbers).toContain('W3SR01');
    });

    it('removes trademark symbols from product names', async () => {
        jest.spyOn(httpClient, 'fetchHtml').mockImplementation(async (url: string) =>
            (url as string).includes('www.medtronic.com') ? LISTING_HTML : DETAIL_HTML
        );
        jest.spyOn(coveoClient, 'searchAllGroups').mockResolvedValue([
            { url: 'https://medtronic.com/azure', name: 'Azure™ MRI SureScan™', description: 'pacemaker' },
        ]);

        const devices = await scraper.scrape({ baseUrl: 'https://www.medtronic.com/en-us/...' });
        expect(devices[0]?.name).not.toContain('™');
    });

    it('assembled device has correct type from detail page meta tags', async () => {
        jest.spyOn(httpClient, 'fetchHtml').mockImplementation(async (url: string) =>
            (url as string).includes('www.medtronic.com') ? LISTING_HTML : DETAIL_HTML
        );
        jest.spyOn(coveoClient, 'searchAllGroups').mockResolvedValue([
            { url: 'https://medtronic.com/azure', name: 'Azure Pacemaker', description: 'pacemaker' },
        ]);

        const devices = await scraper.scrape({ baseUrl: 'https://www.medtronic.com/en-us/...' });
        expect(devices[0]?.type).toBe(DeviceType.Pacer);
    });
});
