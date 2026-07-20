import { DeviceType } from '../models/DeviceType';
import { IDeviceModel } from '../models/IDeviceModel';
import { TerminologyMap } from './TerminologyMap';

export class DeviceNormalizer {
    /**
     * Determines the DeviceType by searching name, description, and an
     * optional typeHint string for known terminology.
     * Returns null when no match is found — the caller should skip
     * that product entirely.
     */
    static mapToDeviceType(
        name: string,
        description: string,
        typeHint = ''
    ): DeviceType | null {
        const combined = [name, description, typeHint]
            .join(' ')
            .toLowerCase();

        for (const [term, type] of TerminologyMap) {
            if (combined.includes(term)) {
                return type;
            }
        }

        return null;
    }

    /**
     * Removes trademark / copyright / registered symbols and collapses
     * extra whitespace from a product name.
     */
    static normalizeName(raw: string): string {
        return raw
            .replace(/[™®©]/g, '')
            .replace(/\s{2,}/g, ' ')
            .trim();
    }

    /**
     * Filters out blank or header-like entries from the model list
     * to ensure only real model numbers are stored.
     */
    static extractModels(rawModels: IDeviceModel[]): IDeviceModel[] {
        const HEADER_STRINGS = new Set(['item number', 'model', 'models', '']);

        return rawModels.filter(
            ({ modelNumber }) =>
                modelNumber.trim() !== '' &&
                !HEADER_STRINGS.has(modelNumber.toLowerCase().trim())
        );
    }
}

