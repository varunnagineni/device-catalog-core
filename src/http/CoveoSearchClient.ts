import { CoveoConfig } from '../models/CoveoConfig';
import { RawProduct } from '../models/RawProduct';
import { NetworkError } from '../errors/NetworkError';
import { withRetry, RetryOptions } from '../utils/withRetry';

const COVEO_ENDPOINT       = 'https://platform.cloud.coveo.com/rest/search/v2';
// Medtronic's org is HIPAA-hosted (see CoveoConfig.useHipaaEndPoint). Requests made
// with a HIPAA org's token against the standard endpoint above come back HTTP 401
// "Invalid token" — the HIPAA endpoint below must be used instead.
const COVEO_HIPAA_ENDPOINT = 'https://platformhipaa.cloud.coveo.com/rest/search/v2';
const MEDTRONIC_ORIGIN = 'https://www.medtronic.com';
const MEDTRONIC_REFERER =
  'https://www.medtronic.com/en-us/healthcare-professionals/products/cardiac-rhythm.html';

/**
 * Headers that simulate a browser request originating from medtronic.com.
 * Coveo validates the Origin/Referer to authorise the public search token —
 * omitting them causes HTTP 401 even with a valid token.
 */
const BROWSER_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json',
  Accept:         'application/json',
  Origin:         MEDTRONIC_ORIGIN,
  Referer:        MEDTRONIC_REFERER,
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ' +
    'AppleWebKit/537.36 (KHTML, like Gecko) ' +
    'Chrome/124.0.0.0 Safari/537.36',
};

/**
 * The four cardiac-rhythm product groups we want to scrape.
 * These are conceptual/UI-level groupings — Coveo's index has no single field
 * that stores them verbatim. Each one is resolved to the real @products_type_en
 * facet values it covers via PRODUCT_GROUP_FIELD_VALUES below.
 */
export const PRODUCT_GROUPS = [
  'Pacing systems',
  'Cardiac monitoring',
  'Cardiac resynchronization therapy',
  'Implantable cardioverter defibrillators',
] as const;

/**
 * Maps each conceptual product group to the actual @products_type_en values
 * present in Coveo's index (confirmed by sampling live product-model results —
 * the index has no "productgroupsen"/"Pacing systems" style field at all).
 */
const PRODUCT_GROUP_FIELD_VALUES: Record<(typeof PRODUCT_GROUPS)[number], readonly string[]> = {
  'Pacing systems': [
    'Pacemakers',
    'Temporary pacemakers',
    'Pacing leads and delivery systems',
    'Pacing accessories',
  ],
  'Cardiac monitoring': [
    'Remote cardiac monitors',
    'Insertable cardiac monitors',
    'Cardiac monitoring software',
  ],
  'Cardiac resynchronization therapy': ['CRT-Ds', 'CRT-Ps'],
  'Implantable cardioverter defibrillators': ['Implantable cardioverter defibrillators'],
};

/** Shape of a single item inside the Coveo search results array */
interface CoveoResult {
  clickUri:  string;
  title:     string;
  excerpt?:  string;
  raw?: Record<string, unknown>;
}

/** Shape of the full Coveo REST API response */
interface CoveoResponse {
  results:    CoveoResult[];
  totalCount: number;
}

export class CoveoSearchClient {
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
   * Queries Coveo for a single product group and maps the results to RawProduct objects.
   * Automatically retries up to 3 times on transient failures (5xx, timeouts, network
   * errors). Client errors (4xx) are thrown immediately without retrying.
   */
  async searchByGroup(
    config: CoveoConfig,
    groupName: string,
    timeoutMs = 30_000
  ): Promise<RawProduct[]> {
    return withRetry(
      () => this._doSearch(config, groupName, timeoutMs),
      this.retryOptions
    );
  }

  private async _doSearch(
    config: CoveoConfig,
    groupName: string,
    timeoutMs: number
  ): Promise<RawProduct[]> {
    const fieldValues = PRODUCT_GROUP_FIELD_VALUES[groupName as (typeof PRODUCT_GROUPS)[number]]
      ?? [groupName];
    const valueList = fieldValues.map((v) => `"${v}"`).join(',');

    const body = {
      q:  '',
      // @products_type_en holds the granular product type (e.g. "Pacemakers", "CRT-Ds").
      // @pagetype restricts to actual product-model pages (excludes articles/videos/PDFs).
      // @language keeps results in English — the index also carries French (fr-ca) entries.
      aq: `@products_type_en==(${valueList}) @pagetype==("product-model") @language==("English")`,
      organizationId:  config.organizationId,
      pipeline:        config.queryPipeline,
      searchHub:       config.searchHubContext,
      numberOfResults: 100,
      firstResult:     0,
    };

    const endpoint = config.useHipaaEndPoint ? COVEO_HIPAA_ENDPOINT : COVEO_ENDPOINT;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(endpoint, {
        method:  'POST',
        signal:  controller.signal,
        headers: {
          // Authorization must come first; spread browser headers after
          Authorization: `Bearer ${config.accessToken}`,
          ...BROWSER_HEADERS,
        },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const detail = response.status === 401
          ? ' — check that the Coveo token is current and Origin header is correct'
          : '';
        throw new NetworkError(
          `Coveo API responded with HTTP ${response.status} for group "${groupName}"${detail}`,
          response.status
        );
      }

      const data = (await response.json()) as CoveoResponse;

      return (data.results ?? [])
        .filter((r) => r.clickUri && r.title)
        .map((r) => ({
          url:         r.clickUri.trim(),
          name:        r.title.trim(),
          description: (r.excerpt ?? '').trim(),
        }));
    } catch (err) {
      if (err instanceof NetworkError) throw err;

      const error = err as Error;
      if (error.name === 'AbortError') {
        throw new NetworkError(
          `Coveo request timed out after ${timeoutMs}ms for group "${groupName}"`
        );
      }
      throw new NetworkError(
        `Coveo search failed for group "${groupName}": ${error.message}`
      );
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Queries all four product groups concurrently, merges the results,
   * and deduplicates by URL.
   * A failed group logs a warning but does not abort the other groups.
   */
  async searchAllGroups(config: CoveoConfig): Promise<RawProduct[]> {
    const settled = await Promise.allSettled(
      PRODUCT_GROUPS.map((group) => this.searchByGroup(config, group))
    );

    const all: RawProduct[] = [];

    settled.forEach((result, index) => {
      if (result.status === 'fulfilled') {
        all.push(...result.value);
      } else {
        console.warn(
          `[CoveoSearchClient] Failed to fetch group "${PRODUCT_GROUPS[index]}": ` +
          result.reason
        );
      }
    });

    // Deduplicate by URL — keep first occurrence
    const seen = new Map<string, RawProduct>();
    for (const product of all) {
      if (!seen.has(product.url)) {
        seen.set(product.url, product);
      }
    }

    return Array.from(seen.values());
  }
}
