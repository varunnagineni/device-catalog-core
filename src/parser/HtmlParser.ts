import * as cheerio from "cheerio";
import { IDeviceModel } from "../models/IDeviceModel";

export interface ProductMeta {
    name:        string;
    description: string;
    typeHint:    string;
}

export class HtmlParser {
    parseProductModels(html: string): IDeviceModel[] {
        const $ = cheerio.load(html);
        const models: IDeviceModel[] = [];
        const seen = new Set<string>();

        const push = (rawModelNumber: string) => {
            const modelNumber = rawModelNumber.trim();
            if (modelNumber && !seen.has(modelNumber)) {
                seen.add(modelNumber);
                models.push({ modelNumber });
            }
        };

        $('span.cfnDetailLink').each((_index, element) => {
            push($(element).text());
        });

        $('table').each((_tableIndex, table) => {
            const rows = $(table).find('tr').toArray();
            if (rows.length === 0) return;

            const isOrderingTable = $(rows[0])
                .find('th, td')
                .toArray()
                .some((cell) => $(cell).text().trim().toLowerCase().includes('item number'));

            if (!isOrderingTable) return;

            for (const row of rows.slice(1)) {
                push($(row).find('td, th').first().text());
            }
        });

        return models;
    }

    parseProductMeta(html: string): ProductMeta {
        const $ = cheerio.load(html);

        const name = $('meta[name="products-model_en"]').attr('content')?.trim() ?? '';
        const description = $('meta[name="description"]').attr('content')?.trim() ?? '';
        const typeHint =
            $('meta[name="products-type_en"]').attr('content')?.trim() ??
            $('meta[name="products-group_en"]').attr('content')?.trim() ??
            '';

        return { name, description, typeHint };
    }
}