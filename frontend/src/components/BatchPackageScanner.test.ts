import { describe, expect, it } from 'vitest';
import { exactMedicineMatch, possibleMedicineMatches } from './BatchPackageScanner';

const medicines = [
    { id: 16, name: 'Paracetamol 500mg', sku: 'MED-016' },
    { id: 17, name: 'Paracetamol 250mg', sku: 'MED-017' },
];

describe('exactMedicineMatch', () => {
    it('matches a printed strength despite standard dosage-form words', () => {
        expect(exactMedicineMatch('Paracetamol Tablets IP 500 mg', medicines)).toEqual(medicines[0]);
    });

    it('matches an AI-normalized medicine name and strength', () => {
        expect(exactMedicineMatch('Paracetamol 500 mg', medicines)).toEqual(medicines[0]);
    });

    it('does not match the wrong strength', () => {
        expect(exactMedicineMatch('Paracetamol Tablets IP 100 mg', medicines)).toBeNull();
    });

    it('shows same-name strength choices without automatically selecting one', () => {
        expect(exactMedicineMatch('Paracetamol Tablets IP', medicines)).toBeNull();
        expect(possibleMedicineMatches('Paracetamol Tablets IP', medicines)).toEqual(medicines);
    });

    it('finds catalogue choices for a misspelled AI medicine suggestion without auto-matching it', () => {
        expect(exactMedicineMatch('Poracetonol Tobiers', medicines)).toBeNull();
        expect(possibleMedicineMatches('Poracetonol Tobiers', medicines)).toEqual(medicines);
    });

    it('does not suggest a catalogue strength that conflicts with the package strength', () => {
        const catalogue = [
            ...medicines,
            { id: 18, name: 'Paracetamol 650mg', sku: 'MED-018' },
        ];

        const scanText = 'Dolo-650 PoracetonolTobiers\nParacetamol';

        expect(possibleMedicineMatches(scanText, catalogue)).toEqual([catalogue[2]]);
        expect(possibleMedicineMatches(scanText, medicines)).toEqual([]);
    });

    it('does not auto-select a generic entry when same-name strengths are also available', () => {
        const catalogue = [
            { id: 15, name: 'Paracetamol', sku: 'MED-015' },
            ...medicines,
        ];
        expect(exactMedicineMatch('Paracetamol Tablets IP', catalogue)).toBeNull();
        expect(exactMedicineMatch('Paracetamol Tablets IP 500mg', catalogue)).toEqual(medicines[0]);
    });
});
