import { IDevice } from '../models/IDevice';
import { ScraperConfig } from '../models/ScraperConfig';
import { IScraperModule } from '../interfaces/IScraperModule';
import { HttpClient } from '../http/HttpClient';
import { TokenExtractor } from '../http/TokenExtractor';
import { CoveoSearchClient } from '../http/CoveoSearchClient';
import { HtmlParser } from '../parser/HtmlParser';
import { DeviceNormalizer } from '../normalizer/DeviceNormalizer';

export class MedtronicScraper implements IScraperModule {
    private readonly httpClient:        HttpClient;
    private readonly coveoSearchClient: CoveoSearchClient;
    private readonly htmlParser:        HtmlParser;

    constructor(
        httpClient        = new HttpClient(),
        coveoSearchClient = new CoveoSearchClient(),
        htmlParser        = new HtmlParser()
    ) {
        this.httpClient        = httpClient;
        this.coveoSearchClient = coveoSearchClient;
        this.htmlParser        = htmlParser;
    }

    /**
     * Full scrape flow:
     * 1. Fetch the Medtronic cardiac-rhythm listing page to bootstrap the Coveo token.
     * 2. Query Coveo API for all four product groups concurrently.
     * 3. Deduplicate results by URL.
     * 4. For each product that maps to a known DeviceType, fetch its detail page.
     * 5. Extract model numbers and clean metadata from the detail page.
     * 6. Return the assembled IDevice array.
     *
     * Uses Promise.allSettled throughout so a single failed product
     * never aborts the rest of the batch.
     */
    async scrape(config: ScraperConfig): Promise<IDevice[]> {
        const timeoutMs = config.timeoutMs ?? 30_000;

        // ── Step 1: Bootstrap Coveo token from the listing page ──────────────────
        console.log(`[MedtronicScraper] Fetching listing page: ${config.baseUrl}`);
        const listingHtml = await this.httpClient.fetchHtml(config.baseUrl, timeoutMs);
        const coveoConfig = TokenExtractor.extract(listingHtml);
        console.log(`[MedtronicScraper] Coveo token extracted for org: ${coveoConfig.organizationId}`);

        // ── Step 2: Search all product groups concurrently ────────────────────────
        console.log('[MedtronicScraper] Querying Coveo for all product groups...');
        const rawProducts = await this.coveoSearchClient.searchAllGroups(coveoConfig);
        console.log(`[MedtronicScraper] ${rawProducts.length} unique products found.`);

        const scrapedAt = new Date();

        // ── Steps 3-5: Fetch each product detail page concurrently ───────────────
        const settled = await Promise.allSettled(
            rawProducts.map(async (raw): Promise<IDevice | null> => {

                // Early type check using Coveo data — skip detail page fetch if no match
                const earlyType = DeviceNormalizer.mapToDeviceType(raw.name, raw.description);
                if (earlyType === null) {
                    console.log(`[MedtronicScraper] Skipping (no type match): "${raw.name}"`);
                    return null;
                }

                // Fetch the product detail page
                const detailHtml = await this.httpClient.fetchHtml(raw.url, timeoutMs);

                // Extract richer metadata from meta tags on the detail page
                const meta      = this.htmlParser.parseProductMeta(detailHtml);
                const finalName = meta.name       || raw.name;
                const finalDesc = meta.description || raw.description;

                // Re-evaluate type using fuller data from the detail page
                const finalType =
                    DeviceNormalizer.mapToDeviceType(finalName, finalDesc, meta.typeHint) ??
                    earlyType;

                // Extract and clean model numbers
                const models = DeviceNormalizer.extractModels(
                    this.htmlParser.parseProductModels(detailHtml)
                );

                return {
                    name:        DeviceNormalizer.normalizeName(finalName),
                    url:         raw.url,
                    description: finalDesc,
                    type:        finalType,
                    models,
                    scrapedAt,
                };
            })
        );

        // ── Step 6: Collect fulfilled, warn on rejected ───────────────────────────
        const devices: IDevice[] = [];

        settled.forEach((result, index) => {
            if (result.status === 'fulfilled') {
                if (result.value !== null) {
                    devices.push(result.value);
                }
            } else {
                console.warn(
                    `[MedtronicScraper] Failed to process product "${rawProducts[index]?.name}": ` +
                    result.reason
                );
            }
        });

        console.log(`[MedtronicScraper] Scrape complete. ${devices.length} devices assembled.`);
        return devices;
    }
}

