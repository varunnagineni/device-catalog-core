import { describe, it, expect } from '@jest/globals';
import * as fs from 'fs';
import * as path from 'path';
import { HtmlParser } from '../parser/HtmlParser';

// Load real Sample.html as a fixture for accurate selector testing
// Place Sample.html in src/__fixtures__/ or point to the project root copy
function loadFixture(filename: string): string {
    const fixturePath = path.resolve(__dirname, '../../__fixtures__', filename);
    if (fs.existsSync(fixturePath)) {
        return fs.readFileSync(fixturePath, 'utf8');
    }
    return '';
}

const ORDERING_HTML = `
<html>
  <body>
    <div class="controlledtitle"><h2>Ordering information</h2></div>
    <table border="1">
      <tbody>
        <tr style="background-color: rgb(245,245,245);">
          <td><p><strong>Item number</strong></p></td>
          <td><p><strong>Product</strong></p></td>
          <td><p><strong>Description</strong></p></td>
        </tr>
      </tbody>
      <tbody>
        <tr><td><span class="cfnDetailLink">DVEA3E4</span></td><td>Aurora EV-ICD</td><td>Defibrillator</td></tr>
        <tr><td><span class="cfnDetailLink">EV240152</span></td><td>Epsila EV</td><td>Lead 52cm</td></tr>
        <tr><td><span class="cfnDetailLink">EV240163</span></td><td>Epsila EV</td><td>Lead 63cm</td></tr>
      </tbody>
    </table>
  </body>
</html>
`;

const META_HTML = `
<html>
  <head>
    <meta name="products-model_en"  content="Aurora EV-ICD™ system"/>
    <meta name="description"        content="The Aurora EV-ICD system is used to treat sudden cardiac arrest."/>
    <meta name="products-type_en"   content="Implantable cardioverter defibrillators"/>
    <meta name="products-group_en"  content="Defibrillators"/>
  </head>
  <body></body>
</html>
`;

describe('HtmlParser', () => {
    const parser = new HtmlParser();

    describe('parseProductModels', () => {
        it('extracts all cfnDetailLink model numbers', () => {
            const models = parser.parseProductModels(ORDERING_HTML);
            expect(models).toHaveLength(3);
            expect(models[0].modelNumber).toBe('DVEA3E4');
            expect(models[1].modelNumber).toBe('EV240152');
            expect(models[2].modelNumber).toBe('EV240163');
        });

        it('returns empty array when no cfnDetailLink elements exist', () => {
            const models = parser.parseProductModels('<html><body>no models</body></html>');
            expect(models).toEqual([]);
        });

        it('filters out empty text nodes', () => {
            const html = '<span class="cfnDetailLink">  </span><span class="cfnDetailLink">ABC123</span>';
            const models = parser.parseProductModels(html);
            expect(models).toHaveLength(1);
            expect(models[0].modelNumber).toBe('ABC123');
        });

        // Medtronic's current AEM template no longer wraps the item number in a
        // cfnDetailLink span — it's a plain table with a <th> header row (in its
        // own <tbody>) followed by data rows in a separate <tbody>.
        it('extracts model numbers from a plain "Item number" table with no cfnDetailLink markup', () => {
            const html = `
              <html>
                <body>
                  <div id="ordering-information"></div>
                  <h2>Ordering information</h2>
                  <table border="1">
                    <tbody><tr><th>Item number</th><th>Product</th><th>Description</th></tr></tbody>
                    <tbody>
                      <tr><td>DVEA3E4</td><td>Aurora EV-ICD™ MRI SureScan™</td><td>Defibrillator</td></tr>
                      <tr><td>EV240152</td><td>Epsila EV™ MRI SureScan™</td><td>Lead 52cm</td></tr>
                    </tbody>
                  </table>
                </body>
              </html>
            `;
            const models = parser.parseProductModels(html);
            expect(models).toHaveLength(2);
            expect(models[0].modelNumber).toBe('DVEA3E4');
            expect(models[1].modelNumber).toBe('EV240152');
        });

        it('does not extract rows from unrelated tables without an "Item number" header', () => {
            const html = `
              <table><tr><th>Feature</th><th>Value</th></tr><tr><td>Battery life</td><td>10 years</td></tr></table>
            `;
            const models = parser.parseProductModels(html);
            expect(models).toEqual([]);
        });
    });

    describe('parseProductMeta', () => {
        it('extracts name from products-model_en meta tag', () => {
            const meta = parser.parseProductMeta(META_HTML);
            expect(meta.name).toBe('Aurora EV-ICD™ system');
        });

        it('extracts description from description meta tag', () => {
            const meta = parser.parseProductMeta(META_HTML);
            expect(meta.description).toContain('sudden cardiac arrest');
        });

        it('extracts typeHint from products-type_en meta tag', () => {
            const meta = parser.parseProductMeta(META_HTML);
            expect(meta.typeHint).toBe('Implantable cardioverter defibrillators');
        });

        it('falls back to products-group_en when products-type_en is absent', () => {
            const html = META_HTML.replace(/<meta name="products-type_en".*\/>/,'');
            const meta = parser.parseProductMeta(html);
            expect(meta.typeHint).toBe('Defibrillators');
        });

        it('returns empty strings when meta tags are absent', () => {
            const meta = parser.parseProductMeta('<html><head></head></html>');
            expect(meta.name).toBe('');
            expect(meta.description).toBe('');
            expect(meta.typeHint).toBe('');
        });
    });

    describe('with real Sample.html fixture (if present)', () => {
        const sampleHtml = loadFixture('Sample.html');

        const maybeIt = sampleHtml ? it : it.skip;

        maybeIt('extracts known model numbers from Sample.html', () => {
            const models  = parser.parseProductModels(sampleHtml);
            const numbers = models.map(m => m.modelNumber);
            expect(numbers).toContain('DVEA3E4');
            expect(numbers).toContain('EV240152');
        });

        maybeIt('extracts Aurora product name from Sample.html', () => {
            const meta = parser.parseProductMeta(sampleHtml);
            expect(meta.name).toBe('Aurora EV-ICD™ system');
        });
    });
});
