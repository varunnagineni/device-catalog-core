import { NetworkError } from '../errors/NetworkError';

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
    /**
     * Fetches a URL and returns the raw HTML string.
     * Uses native Node 20 fetch — no external HTTP library required.
     */
    async fetchHtml(url: string, timeoutMs = 30_000): Promise<string> {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);

        try {
            const response = await fetch(url, {
                signal: controller.signal,
                headers: DEFAULT_HEADERS,
            });

            if (!response.ok) {
                throw new NetworkError(
                    `HTTP ${response.status} ${response.statusText} for URL: ${url}`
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

