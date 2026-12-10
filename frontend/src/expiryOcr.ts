export type ExpiryCandidate = {
    date: string;
    sourceText: string;
};

export type PackageLabelScan = {
    text: string;
    medicineName: string | null;
    medicineNameEvidence: string | null;
    strength: string | null;
    strengthEvidence: string | null;
    batchNumber: string | null;
    batchNumberEvidence: string | null;
    manufacturedOn: ExpiryCandidate | null;
    expiry: ExpiryCandidate | null;
    packageSize: string | null;
    packageSizeEvidence: string | null;
    barcode: string | null;
    aiStatus: 'used' | 'unavailable' | 'skipped';
    aiError: string | null;
    aiWarnings: string[];
};

export type PackageTextFields = Pick<PackageLabelScan, 'batchNumber' | 'manufacturedOn' | 'expiry' | 'packageSize'>;

type PackageAIField = { value: string | null; evidence: string | null };
type PackageAIResponse = {
    medicine_name: PackageAIField;
    strength: PackageAIField;
    batch_number: PackageAIField;
    manufactured_on: PackageAIField;
    expiry: PackageAIField;
    package_size: PackageAIField;
    warnings: string[];
};

function monthBoundary(year: number, month: number, boundary: 'start' | 'end'): string {
    const day = boundary === 'start' ? 1 : 0;
    return new Date(Date.UTC(year, month - 1 + (boundary === 'end' ? 1 : 0), day)).toISOString().slice(0, 10);
}

function parseDate(text: string, monthOnlyBoundary: 'start' | 'end'): string | null {
    const isoDate = text.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
    if (isoDate) {
        const [, yearText, monthText, dayText] = isoDate;
        const year = Number(yearText);
        const month = Number(monthText);
        const day = Number(dayText);
        const parsed = new Date(Date.UTC(year, month - 1, day));
        if (parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day) {
            return parsed.toISOString().slice(0, 10);
        }
        return null;
    }

    const numericDate = text.match(/\b(\d{1,2})\s*[/. -]\s*(\d{1,2})\s*[/. -]\s*(\d{2}|\d{4})\b/);
    if (numericDate) {
        const [, firstText, secondText, yearText] = numericDate;
        const first = Number(firstText);
        const second = Number(secondText);
        const shortYear = Number(yearText);
        const year = yearText.length === 2 ? (shortYear < 50 ? 2000 + shortYear : 1900 + shortYear) : shortYear;
        if (first <= 12 && second <= 12) {
            return null;
        }
        const month = first > 12 ? second : first;
        const day = first > 12 ? first : second;
        const parsed = new Date(Date.UTC(year, month - 1, day));
        if (parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day) {
            return parsed.toISOString().slice(0, 10);
        }
        return null;
    }

    const monthNames = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    const namedDayDate = text.match(/\b(\d{1,2})\s+([a-z]{3,9})\s+(20\d{2})\b/i);
    const datePrefixedMonthYear = text.match(/\bDATE[\s:.,-]*([a-z]{2,9})\.?\s*[-/.]?\s*(20\d{2})\b/i)
        ?? text.match(/\bDATE([a-z]{3,9})(20\d{2})\b/i);
    const namedMonthYear = text.match(/\b([a-z]{3,9})\.?\s*[-/.]?\s*(20\d{2})\b/i);
    if (namedDayDate || datePrefixedMonthYear || namedMonthYear) {
        const monthText = namedDayDate
            ? namedDayDate[2]
            : datePrefixedMonthYear
                ? datePrefixedMonthYear[1]
                : namedMonthYear?.[1] ?? '';
        const normalizedMonth = monthText.slice(0, 3).toLowerCase();
        const month = ['ul', 'lul', 'wul'].includes(normalizedMonth)
            ? 7
            : monthNames.findIndex((name) => name === normalizedMonth) + 1;
        const year = Number(namedDayDate ? namedDayDate[3] : (datePrefixedMonthYear ?? namedMonthYear)?.[2]);
        if (!month) {
            return null;
        }
        if (namedDayDate) {
            const day = Number(namedDayDate[1]);
            const parsed = new Date(Date.UTC(year, month - 1, day));
            if (parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) {
                return null;
            }
            return parsed.toISOString().slice(0, 10);
        }
        return monthBoundary(year, month, monthOnlyBoundary);
    }

    const monthYear = text.match(/\b(0?[1-9]|1[0-2])\s*[/. -]\s*(\d{2}|\d{4})\b/);
    if (monthYear) {
        const month = Number(monthYear[1]);
        const yearText = monthYear[2];
        const shortYear = Number(yearText);
        const year = yearText.length === 2 ? (shortYear < 50 ? 2000 + shortYear : 1900 + shortYear) : shortYear;
        return monthBoundary(year, month, monthOnlyBoundary);
    }

    return null;
}

function findLabeledDate(
    text: string,
    labelPattern: RegExp,
    monthOnlyBoundary: 'start' | 'end',
): ExpiryCandidate | null {
    const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const otherLabel = /\b(?:(?:MFG|MFD|MANUFACTURED|PKD|BATCH|LOT|PACK|STRIP)\b|B\s*\.?\s*NO\b|EXP(?:IRY|IRATION)?(?=\b|DATE))/i;

    for (let index = 0; index < lines.length; index += 1) {
        const label = labelPattern.exec(lines[index]);
        if (!label) {
            continue;
        }

        const sameLineText = lines[index].slice(label.index + label[0].length);
        const nextLine = lines[index + 1] && !otherLabel.test(lines[index + 1]) ? lines[index + 1] : '';
        const date = parseDate(sameLineText, monthOnlyBoundary) ?? parseDate(nextLine, monthOnlyBoundary);
        if (date) {
            return {
                date,
                sourceText: `${lines[index]} ${nextLine}`.trim().slice(0, 128),
            };
        }
    }

    return null;
}

export function findExpiryCandidate(text: string): ExpiryCandidate | null {
    const labeledCandidate = findLabeledDate(
        text,
        /\b(?:EXP(?:IRY|IRATION|R)?\.?(?=\b|DATE)|USE\s*BEFORE|RERY\s+DATE|(?:SXPRY|SPRY|ERY|DREN|RY)\.?(?=\s*DATE(?:\b|(?:LUL|JUL|WUL)[\s.]*20\d{2})))/i,
        'end',
    );
    const datePattern = /\b(?:20\d{2}[-/.]\d{1,2}(?:[-/.]\d{1,2})?|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{1,2}[-/.]\d{2,4}|(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC|LUL|WUL|UL)\.?\s*[-/.]?\s*(?:20)?\d{2,4})\b/gi;
    const dateCandidates = new Map<string, string[]>();
    if (labeledCandidate) {
        dateCandidates.set(labeledCandidate.date, [labeledCandidate.sourceText]);
    }
    for (const match of text.matchAll(datePattern)) {
        const precedingIdentifier = text.slice(0, match.index).match(/[A-Z0-9-]+\/$/i)?.[0];
        if (precedingIdentifier && /[A-Z]/i.test(precedingIdentifier)) {
            continue;
        }
        const date = parseDate(match[0], 'end');
        if (date) {
            const evidence = dateCandidates.get(date) ?? [];
            if (!evidence.includes(match[0])) {
                dateCandidates.set(date, [...evidence, match[0]]);
            }
        }
    }

    if (dateCandidates.size < 2) {
        return labeledCandidate;
    }

    const sortedDates = [...dateCandidates.keys()].sort();
    const latestDate = sortedDates[sortedDates.length - 1];
    if (!latestDate) {
        return labeledCandidate;
    }
    if (labeledCandidate?.date === latestDate) {
        return labeledCandidate;
    }
    return {
        date: latestDate,
        sourceText: `Latest detected date: ${dateCandidates.get(latestDate)?.join(', ') ?? latestDate}`.slice(0, 128),
    };
}

export function findManufactureDate(text: string): ExpiryCandidate | null {
    return findLabeledDate(
        text,
        /\b(?:MFG|MFD|MANUFACTURED)(?:\s*\.?\s*DATE)?\b(?!\s*\.?\s*(?:LIC|LICENCE|LICENSE)\b)/i,
        'start',
    );
}

function findLabelValues(text: string, labelPattern: RegExp): string[] {
    const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const values: string[] = [];
    for (const line of lines) {
        const label = labelPattern.exec(line);
        if (!label) {
            continue;
        }
        const value = line
            .slice(label.index + label[0].length)
            .replace(/^\s*(?:(?:NO|NUMBER)\.?\s*)?[:#-]?\s*/i, '')
            .trim();
        if (value) {
            values.push(value.slice(0, 128));
        }
    }
    return values;
}

function findLabelValue(text: string, labelPattern: RegExp): string | null {
    return findLabelValues(text, labelPattern)[0] ?? null;
}

function findBatchNumber(text: string): string | null {
    const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const labelPattern = /\b(?:BATCH(?:\s*(?:NO|NUMBER|CODE))?|LOT(?:\s*(?:NO|NUMBER|CODE))?|B\s*\.?\s*NO)\b\.?/i;
    const nextLineLabel = /\b(?:(?:MFG|MFD|MANUFACTURED|PKD|BATCH|LOT|PACK|STRIP)\b|B\s*\.?\s*NO\b|EXP(?:IRY|IRATION)?(?=\b|DATE))/i;
    const candidates: Array<{ value: string; priority: number }> = [];
    for (let index = 0; index < lines.length; index += 1) {
        const label = labelPattern.exec(lines[index]);
        if (!label) {
            continue;
        }
        const value = lines[index]
            .slice(label.index + label[0].length)
            .replace(/^\s*(?:(?:NO|NUMBER)\.?\s*)?[:#-]?\s*/i, '')
            .trim();
        const isBatchLabel = /\bBATCH\b|B\s*\.?\s*NO/i.test(label[0]);
        const priority = isBatchLabel ? 2 : 1;
        const inlineCandidate = value.match(/^[A-Z0-9][A-Z0-9./_-]{0,63}/i)?.[0];
        if (inlineCandidate) {
            candidates.push({ value: inlineCandidate, priority });
            continue;
        }

        const nearbyCandidates: string[] = [];
        for (let nextIndex = index + 1; nextIndex < Math.min(lines.length, index + 4); nextIndex += 1) {
            if (nextLineLabel.test(lines[nextIndex])) {
                break;
            }
            const candidate = lines[nextIndex].match(/^[A-Z0-9][A-Z0-9./_-]{0,63}/i)?.[0];
            if (candidate && /\d/.test(candidate)) {
                nearbyCandidates.push(candidate);
            }
        }
        if (nearbyCandidates.length) {
            const digitCount = Math.max(...nearbyCandidates.map((candidate) => (candidate.match(/\d/g) ?? []).length));
            const digitCandidates = nearbyCandidates.filter(
                (candidate) => (candidate.match(/\d/g) ?? []).length === digitCount,
            );
            const longestLength = Math.max(...digitCandidates.map((candidate) => candidate.length));
            const bestCandidates = [...new Set(digitCandidates.filter((candidate) => candidate.length === longestLength))];
            if (bestCandidates.length === 1) {
                candidates.push({ value: bestCandidates[0], priority });
            }
        }
    }
    if (candidates.length) {
        const highestPriority = Math.max(...candidates.map(({ priority }) => priority));
        const uniqueCandidates = [...new Set(
            candidates.filter(({ priority }) => priority === highestPriority).map(({ value }) => value),
        )];
        const longestLength = Math.max(...uniqueCandidates.map((candidate) => candidate.length));
        const longestCandidates = uniqueCandidates.filter((candidate) => candidate.length === longestLength);
        return longestCandidates.length === 1 ? longestCandidates[0] : null;
    }

    const dateSectionLabel = /\b(?:(?:MFG|MFD|MANUFACTURED|EXP(?:IRY|IRATION)?|USE\s*BEFORE)(?:\s*DATE)?|(?:SXPRY|SPRY|ERY|DREN|RERY)\s*DATE)\b/i;
    const dateText = /\b(?:20\d{2}[-/.]\d{1,2}(?:[-/.]\d{1,2})?|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{1,2}[-/.]\d{2,4})\b|(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC|LUL|WUL|UL)\.?\s*[-/.]?\s*(?:20)?\d{2,4}/gi;
    const labels = lines.flatMap((line, index) => dateSectionLabel.test(line) ? [index] : []);
    const nearbyCandidates = new Map<string, number>();
    for (let index = 0; index < lines.length; index += 1) {
        const distance = Math.min(...labels.map((labelIndex) => Math.abs(index - labelIndex)));
        if (distance > 1) {
            continue;
        }

        const searchableLine = lines[index]
            .replace(dateSectionLabel, ' ')
            .replace(dateText, ' ');
        const strengthValues = new Set(
            [...searchableLine.matchAll(/\b(\d+)\s*(?:MCG|MG|G|ML|IU|TABS?|CAPS?)\b/gi)]
                .map((match) => match[1]),
        );
        for (const match of searchableLine.matchAll(/[A-Z0-9]+(?:[-/][A-Z0-9]+)*/gi)) {
            const candidate = match[0];
            const normalized = candidate.replace(/[-/]/g, '');
            const hasLettersAndDigits = /[A-Z]/i.test(normalized) && /\d/.test(normalized);
            const isNumericBatch = /^\d{4,}$/.test(normalized) && !strengthValues.has(normalized);
            if (
                normalized.length < 3
                || (!hasLettersAndDigits && !isNumericBatch)
                || /^\d+(?:MCG|MG|G|ML|IU|TAB|TABS|CAP|CAPS)$/i.test(normalized)
            ) {
                continue;
            }
            nearbyCandidates.set(candidate, Math.min(nearbyCandidates.get(candidate) ?? Infinity, distance));
        }
    }

    if (!nearbyCandidates.size) {
        return null;
    }
    const closestDistance = Math.min(...nearbyCandidates.values());
    const closestCandidates = [...nearbyCandidates]
        .filter(([, distance]) => distance === closestDistance)
        .map(([candidate]) => candidate);
    return closestCandidates.length === 1 ? closestCandidates[0] : null;
}

export function extractPackageTextFields(text: string): PackageTextFields {
    return {
        batchNumber: findBatchNumber(text),
        manufacturedOn: findManufactureDate(text),
        expiry: findExpiryCandidate(text),
        packageSize: findLabelValue(text, /\b(?:PACK\s*(?:SIZE|OF)|STRIP\s*OF|CONTENTS)\b/i),
    };
}

export function isBarcodeNotDetected(error: unknown): boolean {
    if (error instanceof Error) {
        return ['NotFoundException', 'ChecksumException', 'FormatException'].includes(error.name)
            || error.message === 'No MultiFormat Readers were able to detect the code.';
    }
    if (typeof error !== 'object' || error === null) {
        return false;
    }
    const barcodeError = error as { name?: unknown; message?: unknown; getKind?: () => unknown };
    const kind = typeof barcodeError.getKind === 'function' ? barcodeError.getKind() : null;
    return ['NotFoundException', 'ChecksumException', 'FormatException'].includes(String(barcodeError.name ?? kind ?? ''))
        || barcodeError.message === 'No MultiFormat Readers were able to detect the code.';
}

async function decodeBarcode(imageUrl: string): Promise<string | null> {
    const { BrowserMultiFormatReader } = await import('@zxing/browser');
    const image = new Image();
    image.src = imageUrl;
    await image.decode();
    try {
        const result = await new BrowserMultiFormatReader().decodeFromImageElement(image);
        return result.getText();
    } catch (error) {
        if (isBarcodeNotDetected(error)) {
            return null;
        }
        throw error;
    }
}

type PackageOcrResponse = {
    text: string;
    confidence: number;
};

async function recognizePackageImage(imageUrl: string, apiBase: string, token: string): Promise<PackageOcrResponse> {
    const dataUrlSeparator = imageUrl.indexOf(';base64,');
    if (!imageUrl.startsWith('data:image/') || dataUrlSeparator < 0) {
        throw new Error('Captured image is not a supported base64 image');
    }

    const response = await fetch(`${apiBase.replace(/\/$/, '')}/vision/ocr`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ image_base64: imageUrl.slice(dataUrlSeparator + ';base64,'.length) }),
    });
    if (!response.ok) {
        const body = await response.json().catch(() => null) as { detail?: unknown } | null;
        throw new Error(typeof body?.detail === 'string' ? body.detail : `Local OCR failed (${response.status})`);
    }

    const body: unknown = await response.json();
    if (
        typeof body !== 'object'
        || body === null
        || !('text' in body)
        || typeof body.text !== 'string'
        || !('confidence' in body)
        || typeof body.confidence !== 'number'
    ) {
        throw new Error('Local OCR returned an invalid response');
    }
    return { text: body.text, confidence: body.confidence };
}

function isPackageAIField(value: unknown): value is PackageAIField {
    return typeof value === 'object'
        && value !== null
        && 'value' in value
        && (typeof value.value === 'string' || value.value === null)
        && 'evidence' in value
        && (typeof value.evidence === 'string' || value.evidence === null);
}

function isPackageAIResponse(value: unknown): value is PackageAIResponse {
    return typeof value === 'object'
        && value !== null
        && 'medicine_name' in value && isPackageAIField(value.medicine_name)
        && 'strength' in value && isPackageAIField(value.strength)
        && 'batch_number' in value && isPackageAIField(value.batch_number)
        && 'manufactured_on' in value && isPackageAIField(value.manufactured_on)
        && 'expiry' in value && isPackageAIField(value.expiry)
        && 'package_size' in value && isPackageAIField(value.package_size)
        && 'warnings' in value && Array.isArray(value.warnings)
        && value.warnings.every((warning) => typeof warning === 'string');
}

async function structurePackageText(
    text: string,
    apiBase: string,
    token: string,
): Promise<PackageAIResponse> {
    const response = await fetch(`${apiBase.replace(/\/$/, '')}/vision/structure-package-text`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ text }),
    });
    if (!response.ok) {
        const body = await response.json().catch(() => null) as { detail?: unknown } | null;
        throw new Error(typeof body?.detail === 'string' ? body.detail : `Local AI failed (${response.status})`);
    }

    const body: unknown = await response.json();
    if (!isPackageAIResponse(body)) {
        throw new Error('Local AI returned an invalid response');
    }
    return body;
}

export async function scanExpiryImage(
    imageUrl: string,
    apiBase: string,
    token: string,
): Promise<{
    candidate: ExpiryCandidate | null;
    text: string;
    aiStatus: PackageLabelScan['aiStatus'];
    aiError: string | null;
    aiWarnings: string[];
}> {
    const result = await recognizePackageImage(imageUrl, apiBase, token);
    if (!result.text.trim()) {
        return { candidate: null, text: result.text, aiStatus: 'skipped', aiError: null, aiWarnings: [] };
    }
    try {
        const structured = await structurePackageText(result.text, apiBase, token);
        const aiCandidate = structured.expiry.value
            ? { date: structured.expiry.value, sourceText: structured.expiry.evidence ?? '' }
            : null;
        const ruleCandidate = findExpiryCandidate(result.text);
        const aiWarnings = [...structured.warnings];
        if (ruleCandidate && aiCandidate && ruleCandidate.date !== aiCandidate.date) {
            aiWarnings.push(
                `AI expiry date differed from the printed month/year; using the label-based date ${ruleCandidate.date}.`,
            );
        }
        return {
            candidate: ruleCandidate ?? aiCandidate,
            text: result.text,
            aiStatus: 'used',
            aiError: null,
            aiWarnings,
        };
    } catch (error) {
        return {
            candidate: findExpiryCandidate(result.text),
            text: result.text,
            aiStatus: 'unavailable',
            aiError: error instanceof Error ? error.message : 'Local AI could not structure the OCR text',
            aiWarnings: [],
        };
    }
}

export async function scanPackageLabel(
    imageUrl: string,
    apiBase: string,
    token: string,
): Promise<PackageLabelScan> {
    const [result, barcode] = await Promise.all([
        recognizePackageImage(imageUrl, apiBase, token),
        decodeBarcode(imageUrl),
    ]);
    let structured: PackageAIResponse | null = null;
    let aiError: string | null = null;
    let aiWarnings: string[] = [];
    let aiStatus: PackageLabelScan['aiStatus'] = 'skipped';
    if (result.text.trim()) {
        try {
            structured = await structurePackageText(result.text, apiBase, token);
            aiStatus = 'used';
            aiWarnings = structured.warnings;
        } catch (error) {
            aiStatus = 'unavailable';
            aiError = error instanceof Error ? error.message : 'Local AI could not structure the OCR text';
        }
    }
    const localFields = extractPackageTextFields(result.text);
    const aiManufacturedOn = structured?.manufactured_on.value
        ? { date: structured.manufactured_on.value, sourceText: structured.manufactured_on.evidence ?? '' }
        : null;
    const aiExpiry = structured?.expiry.value
        ? { date: structured.expiry.value, sourceText: structured.expiry.evidence ?? '' }
        : null;
    if (localFields.manufacturedOn && aiManufacturedOn && localFields.manufacturedOn.date !== aiManufacturedOn.date) {
        aiWarnings.push(
            `AI manufacture date differed from the printed month/year; using the label-based date ${localFields.manufacturedOn.date}.`,
        );
    }
    if (localFields.expiry && aiExpiry && localFields.expiry.date !== aiExpiry.date) {
        aiWarnings.push(
            `AI expiry date differed from the printed month/year; using the label-based date ${localFields.expiry.date}.`,
        );
    }
    const batchNumber = localFields.batchNumber ?? structured?.batch_number.value ?? null;
    return {
        text: result.text,
        medicineName: structured?.medicine_name.value ?? null,
        medicineNameEvidence: structured?.medicine_name.evidence ?? null,
        strength: structured?.strength.value ?? null,
        strengthEvidence: structured?.strength.evidence ?? null,
        batchNumber,
        batchNumberEvidence: structured?.batch_number.value === batchNumber
            ? structured.batch_number.evidence
            : null,
        manufacturedOn: localFields.manufacturedOn ?? aiManufacturedOn,
        expiry: localFields.expiry ?? aiExpiry,
        packageSize: structured ? structured.package_size.value : localFields.packageSize,
        packageSizeEvidence: structured?.package_size.evidence ?? null,
        barcode,
        aiStatus,
        aiError,
        aiWarnings,
    };
}
