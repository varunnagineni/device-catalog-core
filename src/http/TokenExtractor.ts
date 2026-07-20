import { CoveoConfig } from '../models/CoveoConfig';
import { ParseError } from '../errors/ParseError';

/**
 * Extracts the Coveo search configuration that Medtronic embeds
 * directly in the listing page HTML as a JavaScript object literal.
 * By reading these values at runtime the scraper always uses the
 * latest public token — no hard-coded credentials required.
 */
export class TokenExtractor {
    static extract(html: string): CoveoConfig {
        const accessToken    = TokenExtractor.match(html, /accessToken\s*:\s*["']([^"']+)["']/);
        const organizationId = TokenExtractor.match(html, /organizationId\s*:\s*["']([^"']+)["']/);
        const queryPipeline  = TokenExtractor.matchOptional(html, /pipeline\s*:\s*["']([^"']+)["']/, 'medtronic-pipeline');
        const searchHubContext = TokenExtractor.matchOptional(html, /searchHub\s*:\s*["']([^"']+)["']/, 'medtronic');
        const useHipaaEndPoint = TokenExtractor.match(html, /useHipaaEndPoint\s*:\s*["']([^"']+)["']/) === 'true';

        if (!accessToken) {
            throw new ParseError(
                'Could not extract Coveo accessToken from page HTML. ' +
                'The page structure may have changed.'
            );
        }

        if (!organizationId) {
            throw new ParseError(
                'Could not extract Coveo organizationId from page HTML. ' +
                'The page structure may have changed.'
            );
        }

        return { accessToken, organizationId, queryPipeline, searchHubContext, useHipaaEndPoint };
    }

    private static match(html: string, regex: RegExp): string | null {
        const m = html.match(regex);
        return m?.[1] ?? null;
    }

    private static matchOptional(html: string, regex: RegExp, fallback: string): string {
        return TokenExtractor.match(html, regex) ?? fallback;
    }
}

