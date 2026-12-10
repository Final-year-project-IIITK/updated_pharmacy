import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    extractPackageTextFields,
    findExpiryCandidate,
    findManufactureDate,
    isBarcodeNotDetected,
    scanExpiryImage,
    scanPackageLabel,
} from './expiryOcr';

vi.mock('@zxing/browser', () => ({
    BrowserMultiFormatReader: class {
        async decodeFromImageElement() {
            throw new Error('No MultiFormat Readers were able to detect the code.');
        }
    },
}));

describe('findExpiryCandidate', () => {
    it('extracts a month/year date from an expiry-labelled line and uses the month end', () => {
        expect(findExpiryCandidate('MFG 02/2024\nEXP: 05/2027')).toEqual({
            date: '2027-05-31',
            sourceText: 'EXP: 05/2027',
        });
    });

    it('reads an expiry date on the line following its label', () => {
        expect(findExpiryCandidate('EXPIRY DATE\n31/05/2027')).toEqual({
            date: '2027-05-31',
            sourceText: 'EXPIRY DATE 31/05/2027',
        });
    });

    describe('package label extraction', () => {
        it('extracts manufacturing month/year as the first day of that month', () => {
            expect(findManufactureDate('MFG: 02/2024')).toEqual({
                date: '2024-02-01',
                sourceText: 'MFG: 02/2024',
            });
        });

        it('extracts a date from compact OCR label text', () => {
            expect(findExpiryCandidate('EXPIRY DATEJUL.2019')).toEqual({
                date: '2019-07-31',
                sourceText: 'EXPIRY DATEJUL.2019',
            });
            expect(findExpiryCandidate('EXPIRYDATEUL.2019')).toEqual({
                date: '2019-07-31',
                sourceText: 'EXPIRYDATEUL.2019',
            });
            expect(findManufactureDate('MFGDATE.AUG.2016')).toEqual({
                date: '2016-08-01',
                sourceText: 'MFGDATE.AUG.2016',
            });
        });

        describe('barcode scan errors', () => {
            it('treats a missing barcode as an empty result so OCR can continue', () => {
                expect(isBarcodeNotDetected(new Error('No MultiFormat Readers were able to detect the code.'))).toBe(true);
                expect(isBarcodeNotDetected(new Error('Image could not be decoded'))).toBe(false);
            });
        });

        it('does not interpret an expiry date as the manufacturing date', () => {
            expect(findManufactureDate('EXP: 05/2027')).toBeNull();
        });

        it('extracts labelled batch and package-size values with both date candidates', () => {
            expect(extractPackageTextFields('BATCH NO: AB123\nMFD: 02/2024\nEXP: 05/2027\nPACK SIZE: 10 tablets')).toEqual({
                batchNumber: 'AB123',
                manufacturedOn: { date: '2024-02-01', sourceText: 'MFD: 02/2024' },
                expiry: { date: '2027-05-31', sourceText: 'EXP: 05/2027' },
                packageSize: '10 tablets',
            });
        });

        it('accepts common batch label variants and single-character batch values', () => {
            expect(extractPackageTextFields('B.NO: GROS3118').batchNumber).toBe('GROS3118');
            expect(extractPackageTextFields('B. NO. 7').batchNumber).toBe('7');
            expect(extractPackageTextFields('LOT NO: 42').batchNumber).toBe('42');
            expect(extractPackageTextFields('BATCH CODE: X').batchNumber).toBe('X');
            expect(extractPackageTextFields('B.NO\nGROS3118\nEXP: 05/2027').batchNumber).toBe('GROS3118');
        });

        it('extracts batch and dates from the local neural OCR output', () => {
            expect(extractPackageTextFields(
                'BATCH NO.PFT6160S\nMFGDATE.AUG.2016\nEXPIRYDATEUL.2019\nBATCH NO.PFT6',
            )).toEqual({
                batchNumber: 'PFT6160S',
                manufacturedOn: { date: '2016-08-01', sourceText: 'MFGDATE.AUG.2016' },
                expiry: { date: '2019-07-31', sourceText: 'EXPIRYDATEUL.2019' },
                packageSize: null,
            });
        });

        it('prefers a batch number label over a conflicting lot label', () => {
            expect(extractPackageTextFields('LOT PFA053\nEXP 04/2021\nBatch No.\n307002\nMfg.Date\n09/07/2013').batchNumber)
                .toBe('307002');
            expect(extractPackageTextFields('LOT PFA053\nB. No. : A7F23\nMfg. Dt.: 06/2024\nExp. Dt.: 06/2027').batchNumber)
                .toBe('A7F23');
        });

        it('extracts the batch code following a split Batch No label in package OCR', () => {
            expect(extractPackageTextFields(
                'Batch No\nEXPD-0443\nNOV.2021\nMig. Date\nOCT.2023\n36-00\nMRP',
            )).toMatchObject({
                batchNumber: 'EXPD-0443',
                expiry: { date: '2023-10-31' },
            });
            expect(extractPackageTextFields(
                'Batch No.:\nEXPD-0443\nNOV.2021\nMfg.Date\nOCT-2023\n36.00\nExp.Date:',
            ).batchNumber).toBe('EXPD-0443');
        });

        it('chooses the batch code instead of a nearby alphanumeric brand name', () => {
            const text = [
                'Enalapril Maleate Tablets IP5mg.',
                'Mfg.Lic.No.:S-MNB/08/30',
                'Batch No.',
                'Enap-5',
                'EXPD-0443',
                'Mfg.Date',
                'NOV.2021',
                'Ethixin',
                'OCT.2023',
                '36.00',
                'Exp.Date:',
                'M.R.P.',
            ].join('\n');

            expect(extractPackageTextFields(text)).toMatchObject({
                batchNumber: 'EXPD-0443',
                expiry: { date: '2023-10-31' },
                manufacturedOn: { date: '2021-11-01' },
            });
        });

        it('leaves the batch number unset when equally strong batch labels conflict', () => {
            expect(extractPackageTextFields('BATCH NO.PFT6160S\nBATCH: AB123456').batchNumber).toBeNull();
        });

        it('infers a batch-like code beside manufacturing or expiry text without a batch label', () => {
            expect(extractPackageTextFields('MFG 02/2024 EXP 05/2027 XZ837A').batchNumber).toBe('XZ837A');
            expect(extractPackageTextFields('MFG 02/2024\nXZ837A\nEXP 05/2027').batchNumber).toBe('XZ837A');
            expect(extractPackageTextFields('MFG 02/2024 EXP 05/2027 12345').batchNumber).toBe('12345');
        });

        it('does not infer dates or medicine strengths as batch numbers', () => {
            expect(extractPackageTextFields('MFG 02/2024\nEXP 05/2027\n500MG').batchNumber).toBeNull();
            expect(extractPackageTextFields('MFG 02/2024\nEXP 05/2027\n1000 MG').batchNumber).toBeNull();
        });

        it('leaves nearby inference unset when equally close codes conflict', () => {
            expect(extractPackageTextFields('MFG 02/2024 AB123\nEXP 05/2027 CD456').batchNumber).toBeNull();
        });
    });

    it('supports an unambiguous day/month date with a two-digit year', () => {
        expect(findExpiryCandidate('EXP: 31/05/27')).toEqual({
            date: '2027-05-31',
            sourceText: 'EXP: 31/05/27',
        });
    });

    it('uses the latest of multiple detected dates when the expiry label is unreadable', () => {
        expect(findExpiryCandidate('MFG 02/2024\n05/2027')).toEqual({
            date: '2027-05-31',
            sourceText: 'Latest detected date: 05/2027',
        });
        expect(findExpiryCandidate('Batch No\nEXPD-0443\nNOV.2021\nMig. Date\nOCT.2023\n36-00\nMRP')).toEqual({
            date: '2023-10-31',
            sourceText: 'Latest detected date: OCT.2023',
        });
    });

    it('does not infer expiry from a single unlabeled date', () => {
        expect(findExpiryCandidate('MFG 02/2024')).toBeNull();
    });

    it('does not treat a manufacturing licence number as a date or manufacture date', () => {
        expect(findManufactureDate('Mfg.Lic.No.:S-MNB/08/30\nMfg.Date\nNOV.2021')).toEqual({
            date: '2021-11-01',
            sourceText: 'Mfg.Date NOV.2021',
        });
        expect(findExpiryCandidate('Mfg.Lic.No.:S-MNB/08/30\nNOV.2021\nOCT.2023')).toEqual({
            date: '2023-10-31',
            sourceText: 'Latest detected date: OCT.2023',
        });
    });

    it('rejects ambiguous numeric day/month dates rather than guessing', () => {
        expect(findExpiryCandidate('EXP 05/06/2027')).toBeNull();
    });

    it('supports month names printed next to an expiry label', () => {
        expect(findExpiryCandidate('EXP: May 2027')).toEqual({
            date: '2027-05-31',
            sourceText: 'EXP: May 2027',
        });
    });

    it('recovers a compact month/year after a common OCR-corrupted expiry label', () => {
        expect(findExpiryCandidate('RERY DATE .JUL2049')).toEqual({
            date: '2049-07-31',
            sourceText: 'RERY DATE .JUL2049',
        });
    });

    it('recovers a merged month/year after a partially recognized expiry label', () => {
        expect(findExpiryCandidate('EXPR y DATELUL2019')).toEqual({
            date: '2019-07-31',
            sourceText: 'EXPR y DATELUL2019',
        });
    });

    it('recovers July 2019 from OCR variants found on the captured expiry label', () => {
        expect(findExpiryCandidate('SPRY DATELUL 2019')).toEqual({
            date: '2019-07-31',
            sourceText: 'SPRY DATELUL 2019',
        });
        expect(findExpiryCandidate('SXPRY DATELUL 2019')).toEqual({
            date: '2019-07-31',
            sourceText: 'SXPRY DATELUL 2019',
        });
        expect(findExpiryCandidate('ERY. DATELUL.2019')).toEqual({
            date: '2019-07-31',
            sourceText: 'ERY. DATELUL.2019',
        });
        expect(findExpiryCandidate('DREN DATEWUL2019')).toEqual({
            date: '2019-07-31',
            sourceText: 'DREN DATEWUL2019',
        });
        expect(findExpiryCandidate('RY. DATEWUL2019')).toEqual({
            date: '2019-07-31',
            sourceText: 'RY. DATEWUL2019',
        });
    });

    it('does not guess a year when the expiry OCR only returns a final digit', () => {
        expect(findExpiryCandidate('dd DATE JUL 9')).toBeNull();
    });
});

describe('scanExpiryImage', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('sends the captured image to local OCR and parses the recognized expiry line', async () => {
        const fetchMock = vi.fn().mockResolvedValue({
            ok: true,
            json: async () => ({ text: 'EXPIRY DATEJUL.2019', confidence: 0.904 }),
        }).mockResolvedValueOnce({
            ok: true,
            json: async () => ({ text: 'EXPIRY DATEJUL.2019', confidence: 0.904 }),
        }).mockResolvedValueOnce({
            ok: true,
            json: async () => ({
                medicine_name: { value: null, evidence: null },
                strength: { value: null, evidence: null },
                batch_number: { value: null, evidence: null },
                manufactured_on: { value: null, evidence: null },
                expiry: { value: '2019-07-31', evidence: 'EXPIRY DATEJUL.2019' },
                package_size: { value: null, evidence: null },
                warnings: [],
            }),
        });

        vi.stubGlobal('fetch', fetchMock);

        const result = await scanExpiryImage('data:image/jpeg;base64,aGVsbG8=', 'http://localhost:8000/api/v1/', 'token');

        expect(fetchMock).toHaveBeenCalledWith(
            'http://localhost:8000/api/v1/vision/ocr',
            expect.objectContaining({
                body: JSON.stringify({ image_base64: 'aGVsbG8=' }),
            }),
        );
        expect(fetchMock).toHaveBeenNthCalledWith(
            2,
            'http://localhost:8000/api/v1/vision/structure-package-text',
            expect.objectContaining({
                body: JSON.stringify({ text: 'EXPIRY DATEJUL.2019' }),
            }),
        );
        expect(result.candidate?.date).toBe('2019-07-31');
        expect(result.aiStatus).toBe('used');
    });

    it('shows parser suggestions and an explicit warning when local AI is unavailable', async () => {
        const fetchMock = vi.fn()
            .mockResolvedValueOnce({
                ok: true,
                json: async () => ({ text: 'EXPIRY: 05/2027', confidence: 0.904 }),
            })
            .mockResolvedValueOnce({
                ok: false,
                status: 503,
                json: async () => ({ detail: 'Start Ollama' }),
            });
        vi.stubGlobal('fetch', fetchMock);

        const result = await scanExpiryImage('data:image/jpeg;base64,aGVsbG8=', 'http://localhost:8000/api/v1', 'token');

        expect(result.candidate?.date).toBe('2027-05-31');
        expect(result.aiStatus).toBe('unavailable');
        expect(result.aiError).toBe('Start Ollama');
    });

    it('uses the label-based month end when AI returns the first day for an expiry month', async () => {
        const fetchMock = vi.fn()
            .mockResolvedValueOnce({
                ok: true,
                json: async () => ({ text: 'EXPIRY DATE FEB.2029', confidence: 0.904 }),
            })
            .mockResolvedValueOnce({
                ok: true,
                json: async () => ({
                    medicine_name: { value: null, evidence: null },
                    strength: { value: null, evidence: null },
                    batch_number: { value: null, evidence: null },
                    manufactured_on: { value: null, evidence: null },
                    expiry: { value: '2029-02-01', evidence: 'FEB.2029' },
                    package_size: { value: null, evidence: null },
                    warnings: [],
                }),
            });
        vi.stubGlobal('fetch', fetchMock);

        const result = await scanExpiryImage('data:image/jpeg;base64,aGVsbG8=', 'http://localhost:8000/api/v1', 'token');

        expect(result.candidate?.date).toBe('2029-02-28');
        expect(result.aiWarnings).toContain(
            'AI expiry date differed from the printed month/year; using the label-based date 2029-02-28.',
        );
    });
});

describe('scanPackageLabel', () => {
    it('prefers the nearby batch code over a brand-like value and AI guess', async () => {
        vi.stubGlobal('Image', class {
            src = '';

            async decode(): Promise<void> {}
        });
        const fetchMock = vi.fn()
            .mockResolvedValueOnce({
                ok: true,
                json: async () => ({
                    text: [
                        'Enalapril Maleate Tablets IP5mg.',
                        'Mfg.Lic.No.:S-MNB/08/30',
                        'Batch No.',
                        'Enap-5',
                        'EXPD-0443',
                        'Mfg.Date',
                        'NOV.2021',
                        'Ethixin',
                        'OCT.2023',
                        '36.00',
                        'Exp.Date:',
                        'M.R.P.',
                    ].join('\n'),
                    confidence: 0.96,
                }),
            })
            .mockResolvedValueOnce({
                ok: true,
                json: async () => ({
                    medicine_name: { value: null, evidence: null },
                    strength: { value: null, evidence: null },
                    batch_number: { value: 'Enap-5', evidence: 'Batch No. Enap-5' },
                    manufactured_on: { value: null, evidence: null },
                    expiry: { value: null, evidence: null },
                    package_size: { value: null, evidence: null },
                    warnings: [],
                }),
            });
        vi.stubGlobal('fetch', fetchMock);

        try {
            const result = await scanPackageLabel(
                'data:image/jpeg;base64,aGVsbG8=',
                'http://localhost:8000/api/v1',
                'token',
            );

            expect(result.batchNumber).toBe('EXPD-0443');
        } finally {
            vi.unstubAllGlobals();
        }
    });

    it('uses the labelled OCR batch candidate when AI does not return a batch number', async () => {
        vi.stubGlobal('Image', class {
            src = '';

            async decode(): Promise<void> {}
        });
        const fetchMock = vi.fn()
            .mockResolvedValueOnce({
                ok: true,
                json: async () => ({ text: 'BATCH: GROS3118', confidence: 0.96 }),
            })
            .mockResolvedValueOnce({
                ok: true,
                json: async () => ({
                    medicine_name: { value: null, evidence: null },
                    strength: { value: null, evidence: null },
                    batch_number: { value: null, evidence: null },
                    manufactured_on: { value: null, evidence: null },
                    expiry: { value: null, evidence: null },
                    package_size: { value: null, evidence: null },
                    warnings: [],
                }),
            });
        vi.stubGlobal('fetch', fetchMock);

        try {
            const result = await scanPackageLabel(
                'data:image/jpeg;base64,aGVsbG8=',
                'http://localhost:8000/api/v1',
                'token',
            );

            expect(result.batchNumber).toBe('GROS3118');
        } finally {
            vi.unstubAllGlobals();
        }
    });

    it('prefers the local batch-label match over an AI candidate from a lot label', async () => {
        vi.stubGlobal('Image', class {
            src = '';

            async decode(): Promise<void> {}
        });
        const fetchMock = vi.fn()
            .mockResolvedValueOnce({
                ok: true,
                json: async () => ({ text: 'LOT PFA053\nB. No. : A7F23\nMfg. Dt.: 06/2024\nExp. Dt.: 06/2027', confidence: 0.96 }),
            })
            .mockResolvedValueOnce({
                ok: true,
                json: async () => ({
                    medicine_name: { value: null, evidence: null },
                    strength: { value: null, evidence: null },
                    batch_number: { value: 'PFA053', evidence: 'LOT PFA053' },
                    manufactured_on: { value: null, evidence: null },
                    expiry: { value: null, evidence: null },
                    package_size: { value: null, evidence: null },
                    warnings: [],
                }),
            });
        vi.stubGlobal('fetch', fetchMock);

        try {
            const result = await scanPackageLabel(
                'data:image/jpeg;base64,aGVsbG8=',
                'http://localhost:8000/api/v1',
                'token',
            );

            expect(result.batchNumber).toBe('A7F23');
            expect(result.batchNumberEvidence).toBeNull();
        } finally {
            vi.unstubAllGlobals();
        }
    });
});
