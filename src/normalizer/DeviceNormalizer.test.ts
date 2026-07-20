import { describe, it, expect } from '@jest/globals';
import { DeviceNormalizer } from '../normalizer/DeviceNormalizer';
import { DeviceType }       from '../models/DeviceType';

describe('DeviceNormalizer', () => {

    describe('mapToDeviceType', () => {
        // Pacer mappings
        it('maps "pacemaker" in name to Pacer', () => {
            expect(DeviceNormalizer.mapToDeviceType('Azure Pacemaker', '', '')).toBe(DeviceType.Pacer);
        });
        it('maps "CRT-P" in name to Pacer', () => {
            expect(DeviceNormalizer.mapToDeviceType('Claria MRI CRT-P', '', '')).toBe(DeviceType.Pacer);
        });
        it('maps "pacing systems" in typeHint to Pacer', () => {
            expect(DeviceNormalizer.mapToDeviceType('', '', 'Pacing systems')).toBe(DeviceType.Pacer);
        });

        // Loop mappings
        it('maps "ICM" in name to Loop', () => {
            expect(DeviceNormalizer.mapToDeviceType('Reveal LINQ ICM', '', '')).toBe(DeviceType.Loop);
        });
        it('maps "implantable cardiac monitor" in description to Loop', () => {
            expect(DeviceNormalizer.mapToDeviceType('', 'implantable cardiac monitor device', '')).toBe(DeviceType.Loop);
        });
        it('maps "cardiac monitoring" in typeHint to Loop', () => {
            expect(DeviceNormalizer.mapToDeviceType('', '', 'Cardiac monitoring')).toBe(DeviceType.Loop);
        });

        // ICD mappings
        it('maps "ICD" in name to ICD', () => {
            expect(DeviceNormalizer.mapToDeviceType('Cobalt XT ICD', '', '')).toBe(DeviceType.ICD);
        });
        it('maps "CRT-D" in name to ICD', () => {
            expect(DeviceNormalizer.mapToDeviceType('Claria MRI CRT-D', '', '')).toBe(DeviceType.ICD);
        });
        it('maps "defibrillator" in description to ICD', () => {
            expect(DeviceNormalizer.mapToDeviceType('Aurora', 'used to deliver defibrillator therapy', '')).toBe(DeviceType.ICD);
        });
        it('maps "implantable cardioverter defibrillators" in typeHint to ICD', () => {
            expect(DeviceNormalizer.mapToDeviceType('', '', 'Implantable cardioverter defibrillators')).toBe(DeviceType.ICD);
        });

        // Unknown
        it('returns null for an unrecognised product', () => {
            expect(DeviceNormalizer.mapToDeviceType('Unknown Widget', 'Some accessory', '')).toBeNull();
        });

        it('is case-insensitive', () => {
            expect(DeviceNormalizer.mapToDeviceType('PACEMAKER', '', '')).toBe(DeviceType.Pacer);
        });
    });

    describe('normalizeName', () => {
        it('removes trademark symbol', () => {
            expect(DeviceNormalizer.normalizeName('Azure™ MRI SureScan™')).toBe('Azure MRI SureScan');
        });
        it('removes registered symbol', () => {
            expect(DeviceNormalizer.normalizeName('Reveal LINQ®')).toBe('Reveal LINQ');
        });
        it('removes copyright symbol', () => {
            expect(DeviceNormalizer.normalizeName('Device© Corp')).toBe('Device Corp');
        });
        it('collapses multiple spaces', () => {
            expect(DeviceNormalizer.normalizeName('Azure   MRI  SureScan')).toBe('Azure MRI SureScan');
        });
        it('trims leading and trailing whitespace', () => {
            expect(DeviceNormalizer.normalizeName('  Azure  ')).toBe('Azure');
        });
    });

    describe('extractModels', () => {
        it('keeps valid model numbers', () => {
            const input = [{ modelNumber: 'DVEA3E4' }, { modelNumber: 'EV240152' }];
            expect(DeviceNormalizer.extractModels(input)).toHaveLength(2);
        });
        it('removes blank model numbers', () => {
            const input = [{ modelNumber: '' }, { modelNumber: 'DVEA3E4' }];
            expect(DeviceNormalizer.extractModels(input)).toHaveLength(1);
        });
        it('removes "item number" header strings', () => {
            const input = [{ modelNumber: 'Item number' }, { modelNumber: 'DVEA3E4' }];
            expect(DeviceNormalizer.extractModels(input)).toHaveLength(1);
            expect(DeviceNormalizer.extractModels(input)[0].modelNumber).toBe('DVEA3E4');
        });
    });
});