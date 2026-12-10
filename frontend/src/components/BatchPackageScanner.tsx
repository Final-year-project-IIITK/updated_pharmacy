import { useEffect, useRef, useState } from 'react';
import { extractPackageTextFields, scanExpiryImage, scanPackageLabel, type PackageLabelScan } from '../expiryOcr';

export type MedicineOption = { id: number; name: string; sku: string };
type BarcodeMedicine = { medicine_id: number; medicine_name: string; medicine_sku: string };
export type PackageScanRecordInput = {
    medicine_name: string | null;
    batch_number: string | null;
    expiry_date: string | null;
};

type BatchPackageScannerProps = {
    apiBase: string;
    token: string;
    medicines: MedicineOption[];
    disabled?: boolean;
    onSave: (record: PackageScanRecordInput) => Promise<void>;
};

function normalize(value: string): string {
    return value
        .toLocaleLowerCase()
        .replace(/\b(?:tablets?|capsules?|caplets?|ip|usp|bp)\b/g, ' ')
        .replace(/[^a-z0-9]/g, '');
}

function medicineTokens(value: string): string[] {
    return value
        .toLocaleLowerCase()
        .replace(/\b(?:tablets?|capsules?|caplets?|ip|usp|bp|batch|lot|expiry|exp|date|mfg|manufactured|no|number|pack|size|contents|trade|mark)\b/g, ' ')
        .replace(/\d+(?:\.\d+)?\s*(?:mcg|mg|g|ml|iu)?/g, ' ')
        .match(/[a-z]{3,}/g) ?? [];
}

function tokenSimilarity(left: string, right: string): number {
    const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
    for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
        const current = [leftIndex];
        for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
            current[rightIndex] = Math.min(
                current[rightIndex - 1] + 1,
                previous[rightIndex] + 1,
                previous[rightIndex - 1] + (left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1),
            );
        }
        previous.splice(0, previous.length, ...current);
    }
    return 1 - previous[right.length] / Math.max(left.length, right.length);
}

function medicineStrength(value: string): number | null {
    const match = value.match(/\b(\d+(?:\.\d+)?)\s*(?:mcg|mg|g|ml|iu)\b/i);
    return match ? Number(match[1]) : null;
}

function printedStrengths(text: string): Set<number> {
    const strengths = new Set<number>();
    for (const match of text.matchAll(/\b(\d{2,4})\s*(?:mcg|mg|g|ml|iu)\b/gi)) {
        strengths.add(Number(match[1]));
    }
    for (const match of text.matchAll(/\b([a-z]{3,})\s*-\s*(\d{2,4})\b/gi)) {
        if (!['batch', 'expiry', 'exp', 'date', 'lot', 'mfg', 'pack'].includes(match[1].toLowerCase())) {
            strengths.add(Number(match[2]));
        }
    }
    for (const match of text.matchAll(/\b(\d{2,4})\s*-\s*\d{1,3}\s*([a-z]{3,})\b/gi)) {
        if (!['batch', 'expiry', 'exp', 'date', 'lot', 'mfg', 'pack'].includes(match[2].toLowerCase())) {
            strengths.add(Number(match[1]));
        }
    }
    return strengths;
}

export function exactMedicineMatch(text: string, medicines: MedicineOption[]): MedicineOption | null {
    const lines = text.split(/\r?\n/).map(normalize).filter(Boolean);
    const skuMatches = medicines.filter((medicine) => lines.includes(normalize(medicine.sku)));
    if (skuMatches.length === 1) {
        return skuMatches[0];
    }

    const nameMatches = medicines.filter((medicine) => {
        const name = normalize(medicine.name);
        return lines.some((line) => line === name || line.startsWith(name));
    });
    if (!nameMatches.length) {
        return null;
    }

    const longestMatchLength = Math.max(...nameMatches.map((medicine) => normalize(medicine.name).length));
    const bestMatches = nameMatches.filter((medicine) => normalize(medicine.name).length === longestMatchLength);
    if (bestMatches.length !== 1) {
        return null;
    }

    const match = bestMatches[0];
    const normalizedName = normalize(match.name);
    const baseName = normalizedName.replace(/\d+(?:mcg|mg|g|ml|iu)?$/, '');
    const sameNameVariants = medicines.filter((medicine) =>
        normalize(medicine.name).replace(/\d+(?:mcg|mg|g|ml|iu)?$/, '') === baseName,
    );
    const strengthWasRead = normalizedName !== baseName
        && lines.some((line) => line.includes(normalizedName));
    return sameNameVariants.length > 1 && !strengthWasRead ? null : match;
}

export function possibleMedicineMatches(text: string, medicines: MedicineOption[]): MedicineOption[] {
    const lines = text.split(/\r?\n/).map(normalize).filter(Boolean);
    const observedTokens = [...new Set(medicineTokens(text))];
    const observedStrengths = printedStrengths(text);
    return medicines
        .map((medicine) => {
            const baseName = normalize(medicine.name).replace(/\d+(?:mcg|mg|g|ml|iu)?$/, '');
            const strength = medicineStrength(medicine.name);
            if (strength !== null && observedStrengths.size > 0 && !observedStrengths.has(strength)) {
                return { medicine, similarity: 0 };
            }
            const exact = baseName.length >= 4 && lines.some((line) => line === baseName || line.startsWith(baseName));
            const nameTokens = medicineTokens(medicine.name).filter((token) => token.length >= 4);
            const exactToken = nameTokens.some((nameToken) => observedTokens.includes(nameToken));
            const similarity = exact
                ? 1
                : exactToken
                    ? 0.98
                : Math.max(
                    0,
                    ...nameTokens.flatMap((nameToken) =>
                        observedTokens
                            .filter((observedToken) => observedToken.length >= 5)
                            .map((observedToken) => tokenSimilarity(nameToken, observedToken)),
                    ),
                );
            return { medicine, similarity };
        })
        .filter((candidate) => candidate.similarity >= 0.72)
        .sort((left, right) => right.similarity - left.similarity)
        .slice(0, 5)
        .map((candidate) => candidate.medicine);
}

export default function BatchPackageScanner({ apiBase, token, medicines, disabled = false, onSave }: BatchPackageScannerProps) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const [cameraOn, setCameraOn] = useState(false);
    const [busy, setBusy] = useState(false);
    const [readingCapturedImage, setReadingCapturedImage] = useState(false);
    const [capturedImage, setCapturedImage] = useState<string | null>(null);
    const [scan, setScan] = useState<PackageLabelScan | null>(null);
    const [barcodeMedicine, setBarcodeMedicine] = useState<BarcodeMedicine | null>(null);
    const [recordMedicineName, setRecordMedicineName] = useState('');
    const [recordBatchNumber, setRecordBatchNumber] = useState('');
    const [recordExpiryDate, setRecordExpiryDate] = useState('');
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');

    useEffect(() => () => {
        streamRef.current?.getTracks().forEach((track) => track.stop());
    }, []);

    useEffect(() => {
        const video = videoRef.current;
        if (cameraOn && video && streamRef.current) {
            video.srcObject = streamRef.current;
            void video.play().catch((cameraError: unknown) => {
                setError(cameraError instanceof Error ? cameraError.message : 'Camera preview could not be played');
            });
        }
    }, [cameraOn]);

    async function startCamera() {
        setError('');
        setMessage('');
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: {
                    facingMode: { ideal: 'environment' },
                    width: { ideal: 1920 },
                    height: { ideal: 1080 },
                },
                audio: false,
            });
            streamRef.current = stream;
            setCameraOn(true);
        } catch (cameraError) {
            setError(cameraError instanceof Error ? cameraError.message : 'Camera could not be started');
        }
    }

    function stopCamera() {
        streamRef.current?.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        if (videoRef.current) {
            videoRef.current.srcObject = null;
        }
        setCameraOn(false);
    }

    async function captureAndScan(mode: 'package' | 'expiry') {
        const video = videoRef.current;
        if (!video || !video.videoWidth || !video.videoHeight) {
            setError('Wait for the camera preview before scanning');
            return;
        }

        setBusy(true);
        setReadingCapturedImage(false);
        setError('');
        setMessage('');
        try {
            const cropWidth = Math.round(video.videoWidth * (mode === 'expiry' ? 0.9 : 1));
            const cropHeight = Math.round(video.videoHeight * (mode === 'expiry' ? 0.5 : 1));
            const cropX = Math.round((video.videoWidth - cropWidth) / 2);
            const cropY = Math.round((video.videoHeight - cropHeight) / 2);
            const canvas = document.createElement('canvas');
            canvas.width = cropWidth;
            canvas.height = cropHeight;
            const context = canvas.getContext('2d');
            if (!context) {
                throw new Error('Could not capture an image from the camera');
            }
            context.drawImage(
                video,
                cropX,
                cropY,
                cropWidth,
                cropHeight,
                0,
                0,
                cropWidth,
                cropHeight,
            );
            const imageUrl = canvas.toDataURL('image/jpeg', 0.95);
            setCapturedImage(imageUrl);
            setReadingCapturedImage(true);
            if (mode === 'expiry') {
                const expiryResult = await scanExpiryImage(imageUrl, apiBase, token);
                const batchNumber = extractPackageTextFields(expiryResult.text).batchNumber;
                if (batchNumber) {
                    setRecordBatchNumber(batchNumber);
                }
                if (expiryResult.candidate) {
                    setRecordExpiryDate(expiryResult.candidate.date);
                }
                setScan((previous) => ({
                    text: [previous?.text, expiryResult.text].filter(Boolean).join('\n'),
                    medicineName: previous?.medicineName ?? null,
                    medicineNameEvidence: previous?.medicineNameEvidence ?? null,
                    strength: previous?.strength ?? null,
                    strengthEvidence: previous?.strengthEvidence ?? null,
                    batchNumber: batchNumber ?? previous?.batchNumber ?? null,
                    batchNumberEvidence: batchNumber ? null : previous?.batchNumberEvidence ?? null,
                    manufacturedOn: previous?.manufacturedOn ?? null,
                    expiry: expiryResult.candidate,
                    packageSize: previous?.packageSize ?? null,
                    packageSizeEvidence: previous?.packageSizeEvidence ?? null,
                    barcode: previous?.barcode ?? null,
                    aiStatus: expiryResult.aiStatus,
                    aiError: expiryResult.aiError,
                    aiWarnings: expiryResult.aiWarnings,
                }));
                setMessage(expiryResult.candidate
                    ? `${expiryResult.aiStatus === 'used' ? 'AI expiry suggestion' : 'Expiry candidate'}: ${expiryResult.candidate.date}. Review it before saving.`
                    : 'No expiry date candidate found. Center the EXP/EXPIRY marking and date in the camera view, then scan again.');
                return;
            }

            const result = await scanPackageLabel(imageUrl, apiBase, token);
            let mappedMedicine: BarcodeMedicine | null = null;
            if (result.barcode) {
                const response = await fetch(`${apiBase.replace(/\/$/, '')}/vision/barcodes/lookup`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({ barcode: result.barcode }),
                });
                if (response.ok) {
                    mappedMedicine = await response.json() as BarcodeMedicine;
                } else if (response.status !== 404) {
                    const body = await response.json().catch(() => null) as { detail?: string } | null;
                    throw new Error(body?.detail ?? 'Barcode lookup failed');
                }
            }
            const exactTextMatch = exactMedicineMatch(
                [result.text, result.medicineNameEvidence ? result.medicineName : null].filter(Boolean).join('\n'),
                medicines,
            );
            const barcodeTextConflict = mappedMedicine && exactTextMatch && mappedMedicine.medicine_id !== exactTextMatch.id;
            setRecordMedicineName((previous) => barcodeTextConflict
                ? ''
                : mappedMedicine?.medicine_name ?? exactTextMatch?.name ?? result.medicineName ?? previous);
            if (result.batchNumber) {
                setRecordBatchNumber(result.batchNumber);
            }
            if (result.expiry?.date) {
                setRecordExpiryDate(result.expiry.date);
            }
            setScan((previous) => ({
                text: [previous?.text, result.text].filter(Boolean).join('\n'),
                medicineName: result.medicineName ?? previous?.medicineName ?? null,
                medicineNameEvidence: result.medicineNameEvidence ?? previous?.medicineNameEvidence ?? null,
                strength: result.strength ?? previous?.strength ?? null,
                strengthEvidence: result.strengthEvidence ?? previous?.strengthEvidence ?? null,
                batchNumber: result.batchNumber ?? previous?.batchNumber ?? null,
                batchNumberEvidence: result.batchNumberEvidence ?? previous?.batchNumberEvidence ?? null,
                manufacturedOn: result.manufacturedOn ?? previous?.manufacturedOn ?? null,
                expiry: result.expiry ?? previous?.expiry ?? null,
                packageSize: result.packageSize ?? previous?.packageSize ?? null,
                packageSizeEvidence: result.packageSizeEvidence ?? previous?.packageSizeEvidence ?? null,
                barcode: result.barcode ?? previous?.barcode ?? null,
                aiStatus: result.aiStatus,
                aiError: result.aiError,
                aiWarnings: result.aiWarnings,
            }));
            setBarcodeMedicine(mappedMedicine);
            if (!result.text.trim() && !result.barcode) {
                setMessage('No readable package details found. Try a closer, sharper image with the text in focus.');
            }
        } catch (scanError) {
            setError(scanError instanceof Error ? scanError.message : 'Package scan failed');
        } finally {
            setReadingCapturedImage(false);
            setBusy(false);
        }
    }

    const aiMedicineSuggestion = scan
        ? [
            scan.medicineNameEvidence ? scan.medicineName : null,
            scan.strengthEvidence ? scan.strength : null,
        ].filter(Boolean).join(' ')
        : '';
    const medicineEvidence = scan ? [scan.text, aiMedicineSuggestion].filter(Boolean).join('\n') : '';
    const textMedicine = scan ? exactMedicineMatch(medicineEvidence, medicines) : null;
    const barcodeTextConflict = Boolean(barcodeMedicine && textMedicine && barcodeMedicine.medicine_id !== textMedicine.id);
    const catalogueSearchText = scan
        ? [scan.text, scan.medicineName, scan.strength].filter(Boolean).join('\n')
        : '';
    const possibleMatches = scan && !textMedicine ? possibleMedicineMatches(catalogueSearchText, medicines) : [];

    async function saveScanRecord() {
        const record = {
            medicine_name: recordMedicineName.trim() || null,
            batch_number: recordBatchNumber.trim() || null,
            expiry_date: recordExpiryDate || null,
        };
        if (!record.medicine_name && !record.batch_number && !record.expiry_date) {
            setError('Enter or scan at least one of the medicine name, batch number, or expiry date.');
            return;
        }
        setBusy(true);
        setError('');
        try {
            await onSave(record);
            setMessage('Scan record saved separately. Inventory was not changed.');
            setScan(null);
            setCapturedImage(null);
            setBarcodeMedicine(null);
            setRecordMedicineName('');
            setRecordBatchNumber('');
            setRecordExpiryDate('');
        } catch (saveError) {
            setError(saveError instanceof Error ? saveError.message : 'Scan record could not be saved');
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="panel scanner-panel">
            <div className="panel-header">
                <div>
                    <div className="section-title">Package camera scan</div>
                    <p className="muted">Scan a medicine package, review the name, batch number, and expiry date, then save them as a separate record. The image and OCR text are not saved, and saving never changes inventory.</p>
                </div>
            </div>
            {cameraOn && (
                <div className="camera-preview">
                    <div className="camera-frame">
                        <video ref={videoRef} autoPlay playsInline muted />
                        <div className="expiry-scan-guide" aria-hidden="true" />
                    </div>
                </div>
            )}
            {cameraOn && <p className="muted">For expiry, center the printed EXP/EXPIRY/USE BEFORE marking and its date. Capture the date label close-up, not the medicine name side.</p>}
            <div className="action-row">
                {!cameraOn
                    ? <button className="secondary inline" onClick={() => void startCamera()} disabled={disabled || busy}>Start camera</button>
                    : <>
                        <button className="primary inline" onClick={() => void captureAndScan('package')} disabled={disabled || busy}>
                            {busy ? 'Reading package…' : 'Scan package details'}
                        </button>
                        <button className="secondary inline" onClick={() => void captureAndScan('expiry')} disabled={disabled || busy}>
                            {busy ? 'Reading expiry…' : 'Scan expiry close-up'}
                        </button>
                        <button className="secondary inline" onClick={stopCamera} disabled={busy}>Stop camera</button>
                    </>}
            </div>
            {error && <p className="camera-error" role="alert">{error}</p>}
            {readingCapturedImage && (
                <p className="camera-demo-notice" role="status" aria-live="polite">
                    Image captured. You can move the package away; the scan will continue from the captured image.
                </p>
            )}
            {message && <p className="muted" role="status">{message}</p>}
            {scan && (
                <div className="camera-result">
                    <strong>
                        {barcodeMedicine
                            ? `Verified barcode mapping: ${barcodeMedicine.medicine_name} (${barcodeMedicine.medicine_sku})`
                            : textMedicine
                                ? `Exact printed-text match: ${textMedicine.name} (${textMedicine.sku})`
                                : 'Medicine not matched; select it manually'}
                    </strong>
                    {barcodeTextConflict && (
                        <span className="camera-error" role="alert">
                            The barcode mapping conflicts with the printed medicine name. Check the package and enter the correct catalogue name before saving.
                        </span>
                    )}
                    {scan.aiStatus === 'used' && <span>AI-structured suggestions from OCR text. Check the printed evidence before applying.</span>}
                    {scan.aiStatus === 'unavailable' && (
                        <span className="camera-error" role="status">Local AI unavailable; these suggestions use OCR-only rules. {scan.aiError}</span>
                    )}
                    {scan.aiWarnings.length > 0 && (
                        <span className="camera-error" role="status">{scan.aiWarnings.join(' ')}</span>
                    )}
                    {!barcodeMedicine && !textMedicine && possibleMatches.length > 0 && (
                        <div>
                            <span>Possible catalogue matches (not confirmed). Choose one only if it matches the package:</span>
                            <div className="action-row">
                                {possibleMatches.map((medicine) => (
                                    <button key={medicine.id} type="button" className="ghost" onClick={() => setRecordMedicineName(medicine.name)}>
                                        Use {medicine.name}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                    {scan.medicineName && (
                        <span>
                            {scan.medicineNameEvidence ? 'AI medicine candidate' : 'Unverified AI medicine suggestion; confirm manually'}: {scan.medicineName}
                            {scan.medicineNameEvidence && ` · label: “${scan.medicineNameEvidence}”`}
                        </span>
                    )}
                    {scan.batchNumber && <span>Batch / lot: {scan.batchNumber}{scan.batchNumberEvidence && ` · label: “${scan.batchNumberEvidence}”`}</span>}
                    {scan.expiry && <span>Expiry date candidate: {scan.expiry.date} · OCR read “{scan.expiry.sourceText}”</span>}
                    {!scan.expiry && <span>No expiry candidate detected</span>}
                    <div className="form-grid">
                        <label className="field">
                            <span>Medicine name</span>
                            <input maxLength={128} value={recordMedicineName} onChange={(event) => setRecordMedicineName(event.target.value)} />
                        </label>
                        <label className="field">
                            <span>Batch number</span>
                            <input maxLength={64} value={recordBatchNumber} onChange={(event) => setRecordBatchNumber(event.target.value)} />
                        </label>
                        <label className="field">
                            <span>Expiry date</span>
                            <input type="date" value={recordExpiryDate} onChange={(event) => setRecordExpiryDate(event.target.value)} />
                        </label>
                    </div>
                    <button className="primary inline" onClick={() => void saveScanRecord()} disabled={disabled || busy}>
                        {busy ? 'Saving…' : 'Save scan record'}
                    </button>
                    <details>
                        <summary>Review OCR text</summary>
                        <pre>{scan.text || 'No text recognized'}</pre>
                    </details>
                    {capturedImage && (
                        <details>
                            <summary>View captured image</summary>
                            <img className="package-scan-image" src={capturedImage} alt="Image captured for package scanning" />
                        </details>
                    )}
                </div>
            )}
        </div>
    );
}
