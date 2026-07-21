import { NetworkError } from '../errors/NetworkError';
import { withRetry, RetryOptions } from '../utils/withRetry';

const DEFAULT_HEADERS: Record<string, string> = {
    'User-Agent':
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ' +
        'AppleWebKit/537.36 (KHTML, like Gecko) ' +
        'Chrome/124.0.0.0 Safari/537.36',
    Accept:
        'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.5',
};

export class HttpClient {
    private readonly retryOptions: RetryOptions;

    /**
     * @param retryOptions - Override retry behaviour (retries, baseDelayMs, sleepFn).
     *   Defaults: 3 retries with 1 s → 2 s → 4 s exponential backoff.
     *   Pass `{ sleepFn: async () => {} }` in tests to skip real delays.
     */
    constructor(retryOptions: RetryOptions = {}) {
        this.retryOptions = retryOptions;
    }

    /**
     * Fetches a URL and returns the raw HTML string.
     * Automatically retries up to 3 times on transient failures (5xx, timeouts,
     * network errors). Client errors (4xx) are thrown immediately without retrying.
     */
    async fetchHtml(url: string, timeoutMs = 30_000): Promise<string> {
        return withRetry(() => this._doFetch(url, timeoutMs), this.retryOptions);
    }

    private async _doFetch(url: string, timeoutMs: number): Promise<string> {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);

        try {
            const response = await fetch(url, {
                signal: controller.signal,
                headers: DEFAULT_HEADERS,
            });

            if (!response.ok) {
                throw new NetworkError(
                    `HTTP ${response.status} ${response.statusText} for URL: ${url}`,
                    response.status
                );
            }

            return await response.text();
        } catch (err) {
            if (err instanceof NetworkError) throw err;

            const error = err as Error;
            if (error.name === 'AbortError') {
                throw new NetworkError(
                    `Request timed out after ${timeoutMs}ms for URL: ${url}`
                );
            }
            throw new NetworkError(`Failed to fetch ${url}: ${error.message}`);
        } finally {
            clearTimeout(timer);
        }
    }
}
