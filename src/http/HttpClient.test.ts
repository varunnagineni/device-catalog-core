import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { HttpClient }   from '../http/HttpClient';
import { NetworkError } from '../errors/NetworkError';

/** Skips real retry delays so tests stay fast. */
const noopSleep = async (_ms: number): Promise<void> => {};

describe('HttpClient', () => {
    // Use a no-op sleepFn so retry back-offs don't add real latency to the test suite.
    const client = new HttpClient({ sleepFn: noopSleep });
    let mockFetch: jest.Mock<(...args: any[]) => Promise<any>>;

    beforeEach(() => {
        mockFetch = jest.fn() as jest.Mock<(...args: any[]) => Promise<any>>;
        global.fetch = mockFetch as unknown as typeof fetch;
    });

    afterEach(() => {
        jest.resetAllMocks();
    });

    it('returns HTML string on a successful response', async () => {
        mockFetch.mockResolvedValue({
            ok:   true,
            text: async () => '<html><body>hello</body></html>',
        });

        const result = await client.fetchHtml('https://example.com');
        expect(result).toBe('<html><body>hello</body></html>');
    });

    it('throws NetworkError when HTTP status is not ok', async () => {
        mockFetch.mockResolvedValue({
            ok:         false,
            status:     404,
            statusText: 'Not Found',
        });

        await expect(client.fetchHtml('https://example.com/missing'))
            .rejects
            .toThrow(NetworkError);
    });

    it('throws NetworkError with timeout message on AbortError', async () => {
        const abortError = new Error('aborted');
        abortError.name  = 'AbortError';
        mockFetch.mockRejectedValue(abortError);

        await expect(client.fetchHtml('https://example.com', 1))
            .rejects
            .toThrow('timed out');
    });

    it('wraps unexpected errors in NetworkError', async () => {
        mockFetch.mockRejectedValue(new Error('DNS failure'));

        await expect(client.fetchHtml('https://bad.host'))
            .rejects
            .toThrow(NetworkError);
    });

    // ── Retry behaviour ────────────────────────────────────────────────────────

    it('does NOT retry on a 4xx response — fetch is called only once', async () => {
        mockFetch.mockResolvedValue({ ok: false, status: 401, statusText: 'Unauthorized' });

        await expect(client.fetchHtml('https://example.com')).rejects.toThrow(NetworkError);
        expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('retries on a 5xx response and resolves when a later attempt succeeds', async () => {
        mockFetch
            .mockResolvedValueOnce({ ok: false, status: 503, statusText: 'Service Unavailable' })
            .mockResolvedValueOnce({ ok: true, text: async () => '<html>ok</html>' });

        const result = await client.fetchHtml('https://example.com');
        expect(result).toBe('<html>ok</html>');
        expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it('retries on a transient network error and resolves on the next attempt', async () => {
        mockFetch
            .mockRejectedValueOnce(new Error('ECONNRESET'))
            .mockResolvedValueOnce({ ok: true, text: async () => '<html>recovered</html>' });

        const result = await client.fetchHtml('https://example.com');
        expect(result).toBe('<html>recovered</html>');
        expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it('exhausts all retries and rethrows after repeated 5xx failures', async () => {
        mockFetch.mockResolvedValue({ ok: false, status: 500, statusText: 'Internal Server Error' });

        await expect(client.fetchHtml('https://example.com')).rejects.toThrow(NetworkError);
        expect(mockFetch).toHaveBeenCalledTimes(4); // 1 initial + 3 retries
    });

    it('attaches the HTTP status code to the thrown NetworkError', async () => {
        mockFetch.mockResolvedValue({ ok: false, status: 503, statusText: 'Service Unavailable' });

        const error = await client.fetchHtml('https://example.com').catch((e) => e);
        expect(error).toBeInstanceOf(NetworkError);
        expect((error as NetworkError).statusCode).toBe(503);
    });
});
