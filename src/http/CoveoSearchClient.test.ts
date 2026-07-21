import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { CoveoSearchClient } from './CoveoSearchClient';
import { NetworkError }      from '../errors/NetworkError';
import { CoveoConfig }       from '../models/CoveoConfig';

/** Skips real retry delays so tests stay fast. */
const noopSleep = async (_ms: number): Promise<void> => {};

const MOCK_CONFIG: CoveoConfig = {
    accessToken:    'test-token',
    organizationId: 'test-org',
    queryPipeline:       'test-pipeline',
    searchHubContext:      'test-hub',
    useHipaaEndPoint: false,
};

const MOCK_COVEO_RESPONSE = {
    results: [
        { clickUri: 'https://medtronic.com/product/azure', title: 'Azure MRI SureScan', excerpt: 'A pacemaker product' },
        { clickUri: 'https://medtronic.com/product/micra', title: 'Micra AV',           excerpt: 'Leadless pacemaker'  },
    ],
    totalCount: 2,
};

describe('CoveoSearchClient', () => {
    // Use a no-op sleepFn so retry back-offs don't add real latency to the test suite.
    const client = new CoveoSearchClient({ sleepFn: noopSleep });
    let mockFetch: jest.Mock<(...args: any[]) => Promise<any>>;

    beforeEach(() => {
        mockFetch = jest.fn() as jest.Mock<(...args: any[]) => Promise<any>>;
        global.fetch = mockFetch as unknown as typeof fetch;
    });

    afterEach(() => {
        jest.resetAllMocks();
    });

    it('returns RawProduct[] from a successful Coveo response', async () => {
        mockFetch.mockResolvedValue({
            ok:   true,
            json: async () => MOCK_COVEO_RESPONSE,
        });

        const products = await client.searchByGroup(MOCK_CONFIG, 'Pacing systems');
        expect(products).toHaveLength(2);
        expect(products[0]).toEqual({
            url:         'https://medtronic.com/product/azure',
            name:        'Azure MRI SureScan',
            description: 'A pacemaker product',
        });
    });

    it('throws NetworkError when Coveo responds with non-200', async () => {
        mockFetch.mockResolvedValue({ ok: false, status: 401 });

        await expect(client.searchByGroup(MOCK_CONFIG, 'Pacing systems'))
            .rejects.toThrow(NetworkError);
    });

    it('searchAllGroups deduplicates products with the same URL', async () => {
        mockFetch.mockResolvedValue({
            ok:   true,
            json: async () => ({
                results: [{ clickUri: 'https://medtronic.com/product/azure', title: 'Azure', excerpt: '' }],
            }),
        });

        const products = await client.searchAllGroups(MOCK_CONFIG);
        // 4 groups × 1 result each but all same URL → deduplicated to 1
        expect(products).toHaveLength(1);
    });

    it('sends requests to the HIPAA endpoint when useHipaaEndPoint is true', async () => {
        mockFetch.mockResolvedValue({
            ok:   true,
            json: async () => MOCK_COVEO_RESPONSE,
        });

        await client.searchByGroup(
            { ...MOCK_CONFIG, useHipaaEndPoint: true },
            'Pacing systems'
        );

        const [url] = mockFetch.mock.calls[0] as [string, unknown];
        expect(url).toBe('https://platformhipaa.cloud.coveo.com/rest/search/v2');
    });

    it('sends requests to the standard endpoint when useHipaaEndPoint is false', async () => {
        mockFetch.mockResolvedValue({
            ok:   true,
            json: async () => MOCK_COVEO_RESPONSE,
        });

        await client.searchByGroup(MOCK_CONFIG, 'Pacing systems');

        const [url] = mockFetch.mock.calls[0] as [string, unknown];
        expect(url).toBe('https://platform.cloud.coveo.com/rest/search/v2');
    });

    it('builds an aq filter using the real @products_type_en facet values for a group', async () => {
        mockFetch.mockResolvedValue({
            ok:   true,
            json: async () => MOCK_COVEO_RESPONSE,
        });

        await client.searchByGroup(MOCK_CONFIG, 'Implantable cardioverter defibrillators');

        const [, options] = mockFetch.mock.calls[0] as [string, { body: string }];
        const body = JSON.parse(options.body);
        expect(body.aq).toContain('@products_type_en==("Implantable cardioverter defibrillators")');
        expect(body.aq).toContain('@pagetype==("product-model")');
        expect(body.aq).toContain('@language==("English")');
    });

    it('searchAllGroups continues when one group fails', async () => {
        let callCount = 0;
        mockFetch.mockImplementation(() => {
            callCount++;
            if (callCount === 1) {
                return Promise.resolve({ ok: false, status: 500 });
            }
            return Promise.resolve({
                ok:   true,
                json: async () => ({
                    results: [{ clickUri: `https://medtronic.com/product/${callCount}`, title: `Product ${callCount}`, excerpt: '' }],
                }),
            });
        });

        // Should not throw even though group 1 failed
        const products = await client.searchAllGroups(MOCK_CONFIG);
        expect(products.length).toBeGreaterThan(0);
    });

    // ── Retry behaviour ────────────────────────────────────────────────────────

    it('does NOT retry on a 4xx response — fetch is called only once', async () => {
        mockFetch.mockResolvedValue({ ok: false, status: 401 });

        await expect(client.searchByGroup(MOCK_CONFIG, 'Pacing systems'))
            .rejects.toThrow(NetworkError);
        expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('retries on a 5xx response and resolves when a later attempt succeeds', async () => {
        mockFetch
            .mockResolvedValueOnce({ ok: false, status: 503 })
            .mockResolvedValueOnce({ ok: true, json: async () => MOCK_COVEO_RESPONSE });

        const products = await client.searchByGroup(MOCK_CONFIG, 'Pacing systems');
        expect(products).toHaveLength(2);
        expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it('exhausts all retries and rethrows after repeated 5xx failures', async () => {
        mockFetch.mockResolvedValue({ ok: false, status: 500 });

        await expect(client.searchByGroup(MOCK_CONFIG, 'Pacing systems'))
            .rejects.toThrow(NetworkError);
        expect(mockFetch).toHaveBeenCalledTimes(4); // 1 initial + 3 retries
    });

    it('attaches the HTTP status code to the thrown NetworkError', async () => {
        mockFetch.mockResolvedValue({ ok: false, status: 503 });

        const error = await client
            .searchByGroup(MOCK_CONFIG, 'Pacing systems')
            .catch((e) => e);

        expect(error).toBeInstanceOf(NetworkError);
        expect((error as NetworkError).statusCode).toBe(503);
    });
});
