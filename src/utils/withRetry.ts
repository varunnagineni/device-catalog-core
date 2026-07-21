import { NetworkError } from '../errors/NetworkError';

export interface RetryOptions {
    /**
     * Maximum number of additional attempts after the first failure.
     * Total calls = retries + 1.  Default: 3 (delays: 1 s → 2 s → 4 s).
     */
    retries?: number;
    /** Base delay in milliseconds for the first retry. Doubles on each attempt. Default: 1 000. */
    baseDelayMs?: number;
    /**
     * Custom sleep implementation. Override in tests to skip real delays.
     * Defaults to a setTimeout-based Promise.
     */
    sleepFn?: (ms: number) => Promise<void>;
}

function defaultSleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Returns true for HTTP client errors (4xx) that cannot recover with a retry.
 * Server errors (5xx), timeouts, and network failures are all considered transient.
 */
function isNonRetryable(err: unknown): boolean {
    return (
        err instanceof NetworkError &&
        err.statusCode !== undefined &&
        err.statusCode >= 400 &&
        err.statusCode < 500
    );
}

/**
 * Wraps an async operation with exponential-backoff retry logic.
 *
 * Behaviour:
 *  - On success, returns the resolved value immediately.
 *  - On failure, waits `baseDelayMs * 2^attempt` before each retry.
 *  - 4xx `NetworkError` (permanent client errors) are rethrown immediately
 *    without consuming any retry budget.
 *  - After all retries are exhausted, the last error is rethrown.
 *
 * @example
 * // 3 retries: 1 s → 2 s → 4 s
 * const html = await withRetry(() => client.fetchHtml(url));
 */
export async function withRetry<T>(
    fn: () => Promise<T>,
    options: RetryOptions = {}
): Promise<T> {
    const {
        retries    = 3,
        baseDelayMs = 1_000,
        sleepFn    = defaultSleep,
    } = options;

    let lastError: unknown;

    for (let attempt = 0; attempt <= retries; attempt++) {
        try {
            return await fn();
        } catch (err) {
            lastError = err;

            if (isNonRetryable(err)) throw err;

            if (attempt < retries) {
                const delay = baseDelayMs * Math.pow(2, attempt); // 1 s, 2 s, 4 s
                await sleepFn(delay);
            }
        }
    }

    throw lastError;
}
