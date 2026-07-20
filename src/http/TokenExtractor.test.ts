import { describe, it, expect } from '@jest/globals';
import { TokenExtractor } from './TokenExtractor';
import { ParseError } from '../errors/ParseError';

const FULL_HTML = `
  <script>
    accessToken: "tok-123",
    organizationId: "org-abc",
    pipeline: 'custom-pipeline',
    searchHub: 'custom-hub',
    useHipaaEndPoint: 'true',
  </script>
`;

const MINIMAL_HTML = `
  <script>
    accessToken: "tok-123",
    organizationId: "org-abc",
  </script>
`;

describe('TokenExtractor', () => {
    it('extracts accessToken and organizationId from page HTML', () => {
        const config = TokenExtractor.extract(FULL_HTML);
        expect(config.accessToken).toBe('tok-123');
        expect(config.organizationId).toBe('org-abc');
    });

    it('extracts optional pipeline and searchHub when present', () => {
        const config = TokenExtractor.extract(FULL_HTML);
        expect(config.queryPipeline).toBe('custom-pipeline');
        expect(config.searchHubContext).toBe('custom-hub');
    });

    it('falls back to defaults when pipeline and searchHub are absent', () => {
        const config = TokenExtractor.extract(MINIMAL_HTML);
        expect(config.queryPipeline).toBe('medtronic-pipeline');
        expect(config.searchHubContext).toBe('medtronic');
    });

    it('extracts useHipaaEndPoint as true when present in page HTML', () => {
        const config = TokenExtractor.extract(FULL_HTML);
        expect(config.useHipaaEndPoint).toBe(true);
    });

    it('defaults useHipaaEndPoint to false when absent from page HTML', () => {
        const config = TokenExtractor.extract(MINIMAL_HTML);
        expect(config.useHipaaEndPoint).toBe(false);
    });

    it('throws ParseError when accessToken is missing', () => {
        const html = `<script>organizationId: "org-abc",</script>`;
        expect(() => TokenExtractor.extract(html)).toThrow(ParseError);
    });

    it('throws ParseError when organizationId is missing', () => {
        const html = `<script>accessToken: "tok-123",</script>`;
        expect(() => TokenExtractor.extract(html)).toThrow(ParseError);
    });
});
