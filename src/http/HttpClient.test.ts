import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { HttpClient }   from '../http/HttpClient';
import { NetworkError } from '../errors/NetworkError';

describe('HttpClient', () => {
    const client = new HttpClient();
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
});
