import { describe, it, expect, jest } from '@jest/globals';
import { withRetry } from './withRetry';
import { NetworkError } from '../errors/NetworkError';

/** No-op sleep used throughout so tests run without real delays. */
const noopSleep = async (_ms: number): Promise<void> => {};

describe('withRetry', () => {
    it('returns the resolved value immediately on the first successful attempt', async () => {
        const fn = jest.fn<() => Promise<string>>().mockResolvedValue('ok');

        const result = await withRetry(fn, { sleepFn: noopSleep });

        expect(result).toBe('ok');
        expect(fn).toHaveBeenCalledTimes(1);
    });

    it('retries after a transient failure and resolves on the second attempt', async () => {
        const fn = jest.fn<() => Promise<string>>()
            .mockRejectedValueOnce(new NetworkError('server error', 500))
            .mockResolvedValueOnce('recovered');

        const result = await withRetry(fn, { sleepFn: noopSleep });

        expect(result).toBe('recovered');
        expect(fn).toHaveBeenCalledTimes(2);
    });

    it('exhausts all retries and rethrows the last error', async () => {
        const err = new NetworkError('gateway timeout', 504);
        const fn = jest.fn<() => Promise<string>>().mockRejectedValue(err);

        await expect(withRetry(fn, { retries: 3, sleepFn: noopSleep }))
            .rejects.toBe(err);

        expect(fn).toHaveBeenCalledTimes(4); // 1 initial + 3 retries
    });

    it('does NOT retry on a 4xx NetworkError (permanent client error)', async () => {
        const err = new NetworkError('Unauthorized', 401);
        const fn = jest.fn<() => Promise<string>>().mockRejectedValue(err);

        await expect(withRetry(fn, { sleepFn: noopSleep }))
            .rejects.toBe(err);

        expect(fn).toHaveBeenCalledTimes(1);
    });

    it('does NOT retry on any 4xx status code (400–499)', async () => {
        for (const status of [400, 403, 404, 422, 429, 499]) {
            const fn = jest.fn<() => Promise<void>>()
                .mockRejectedValue(new NetworkError(`Error ${status}`, status));

            await expect(withRetry(fn, { sleepFn: noopSleep })).rejects.toThrow(NetworkError);
            expect(fn).toHaveBeenCalledTimes(1);
            fn.mockClear();
        }
    });

    it('retries on 5xx NetworkError', async () => {
        const fn = jest.fn<() => Promise<string>>()
            .mockRejectedValueOnce(new NetworkError('internal server error', 500))
            .mockRejectedValueOnce(new NetworkError('bad gateway', 502))
            .mockResolvedValueOnce('success');

        const result = await withRetry(fn, { retries: 3, sleepFn: noopSleep });

        expect(result).toBe('success');
        expect(fn).toHaveBeenCalledTimes(3);
    });

    it('retries on a generic (non-NetworkError) exception', async () => {
        const fn = jest.fn<() => Promise<string>>()
            .mockRejectedValueOnce(new Error('ECONNRESET'))
            .mockResolvedValueOnce('ok');

        const result = await withRetry(fn, { sleepFn: noopSleep });

        expect(result).toBe('ok');
        expect(fn).toHaveBeenCalledTimes(2);
    });

    it('retries on a NetworkError with no statusCode (e.g. timeout)', async () => {
        const timeoutError = new NetworkError('Request timed out after 30000ms');
        const fn = jest.fn<() => Promise<string>>()
            .mockRejectedValueOnce(timeoutError)
            .mockResolvedValueOnce('ok');

        const result = await withRetry(fn, { sleepFn: noopSleep });

        expect(result).toBe('ok');
        expect(fn).toHaveBeenCalledTimes(2);
    });

    it('calls sleepFn with exponential-backoff delays (1 s → 2 s → 4 s)', async () => {
        const delays: number[] = [];
        const trackingSleep = async (ms: number): Promise<void> => { delays.push(ms); };

        const fn = jest.fn<() => Promise<never>>()
            .mockRejectedValue(new NetworkError('server error', 500));

        await expect(
            withRetry(fn, { retries: 3, baseDelayMs: 1_000, sleepFn: trackingSleep })
        ).rejects.toThrow();

        expect(delays).toEqual([1_000, 2_000, 4_000]);
    });

    it('respects a custom retries count', async () => {
        const fn = jest.fn<() => Promise<never>>()
            .mockRejectedValue(new Error('fail'));

        await expect(withRetry(fn, { retries: 1, sleepFn: noopSleep })).rejects.toThrow();
        expect(fn).toHaveBeenCalledTimes(2); // 1 initial + 1 retry
    });

    it('uses retries=3 and baseDelayMs=1000 as defaults', async () => {
        const delays: number[] = [];
        const trackingSleep = async (ms: number): Promise<void> => { delays.push(ms); };

        const fn = jest.fn<() => Promise<never>>()
            .mockRejectedValue(new Error('fail'));

        await expect(withRetry(fn, { sleepFn: trackingSleep })).rejects.toThrow();

        expect(fn).toHaveBeenCalledTimes(4);   // retries default = 3
        expect(delays).toEqual([1_000, 2_000, 4_000]); // baseDelayMs default = 1 000
    });
});
