# Vision-Assisted Medicine Package, Batch, and Expiry Recognition

## Purpose

This feature uses camera capture, OCR, and optional AI-assisted text structuring
to identify medicine packaging and prepare a reviewable record containing the
medicine name, batch number, and expiry date. These scan records are kept
separate from inventory until a staff member deliberately starts and saves a
stock entry. Scanning or saving a record alone does not create stock, change
quantities, or update an inventory batch.

## User workflow

1. Open the package scanner and capture the medicine packaging, or capture
   a close-up of its expiry marking.
2. The image is sent to the backend for local OCR. OCR text can optionally be
   structured by the locally hosted Ollama model.
3. The scanner proposes the medicine name, batch number, and expiry date.
   Pharmacy catalogue matches and barcode information can assist with
   identification, but the result remains subject to staff review.
4. Compare the suggestions with the printed package, edit any incorrect
   values, and explicitly save the scan record.
5. To receive this lot into inventory, choose **Create stock draft** beside
   the saved scan. The batch form pre-fills the batch number and expiry date,
   and selects the medicine only when an unambiguous catalogue match is found.
6. Verify the prefilled values, choose the medicine if needed, and enter
   supplier, quantity, and other receipt details. Inventory is updated only
   after staff explicitly save the batch.

## Workflow diagram

```mermaid
flowchart TD
    A[Capture package or expiry close-up] --> B[Image processed in memory]
    B --> C[Backend runs local OCR]
    B --> D[Scanner attempts barcode reading]
    C --> E[OCR text]
    E --> F[Local parser finds batch and expiry candidates]
    E --> G{Local Ollama available?}
    G -->|Yes| H[Ollama structures field suggestions]
    G -->|No| I[Continue with OCR/parser candidates]
    D --> J[Catalogue and barcode assistance]
    F --> K[Combine suggestions]
    H --> K
    I --> K
    J --> K
    K --> L[Review and edit medicine, batch, and expiry]
    L --> M{Ready to save?}
    M -->|No| L
    M -->|Yes| N[Save reviewed values through pharmacy-scoped API]
    N --> O[(package_scan_records)]
    O --> P{Create stock draft?}
    P -->|No| Q[Scan record remains separate from inventory]
    P -->|Yes| R[Open batch form with scan values prefilled]
    R --> S[Staff verifies scan and enters receipt details]
    S --> T{Save batch?}
    T -->|No| U[Inventory remains unchanged]
    T -->|Yes| V[Create inventory batch and update stock]
    B -. image and OCR text are not persisted .-> W[Image and OCR text discarded after processing][End of scan processing]
```

## Recognition approach

- **Medicine name:** OCR text is compared with the pharmacy medicine catalogue
  to provide exact or possible matches. Suggestions are not silently saved.
- **Batch number:** The parser recognizes common labels including `BATCH`,
  `BATCH NO`, `B.NO`, and `LOT`, including cases where the value is on the next
  OCR line. When OCR places multiple alphanumeric values after a label, nearby
  candidates are compared so a batch-like code can be preferred over a
  brand-like value. If no label is recognized, it looks for a unique
  alphanumeric code near the MFG/EXP section. Explicit `BATCH`/`B.NO` values
  take priority over `LOT` values; ambiguous candidates are left for review.
- **Expiry date:** Dates are taken from expiry-labelled text rather than
  manufacturing dates when the label is readable. If the expiry label is
  unreadable but multiple dates are detected, the latest date is offered as a
  reviewable expiry candidate. Date-like text embedded in a manufacturing
  licence identifier is excluded. A month/year expiry is recorded as the last
  day of that month; ambiguous dates are not guessed.
- **Human review:** All three saved values are editable. OCR and AI suggestions
  can be incorrect, so values should be verified against the package.

## Automation scope

The current implementation automates OCR, barcode and catalogue assistance,
batch/expiry candidate extraction, and date formatting. A person still positions
and captures the package, checks or corrects the suggested values, and confirms
the scan save. Moving a saved scan into inventory is an explicit draft workflow:
the staff member verifies the fields and supplies required receipt details
before saving a real batch. An unambiguous medicine catalogue match can be
selected automatically; otherwise the medicine must be selected manually.

A possible future enhancement is confidence-gated processing: automatically
save only high-confidence scan records and route uncertain or conflicting
results for review. This is not currently implemented. Even with that
enhancement, scan records should remain separate from inventory and should not
automatically change stock.

## Data storage and privacy

Reviewed scans are saved through pharmacy-scoped package scan endpoints in the
`package_scan_records` table. The record contains the reviewed medicine name,
batch number, and expiry date, along with its record ID, pharmacy ownership, and
creation timestamp. It is not an inventory record and has no stock side
effects. Starting a stock draft does not alter this record or inventory; only
successfully saving the separate batch form creates or changes inventory.

The captured image and raw OCR text are processed for the scan but are not
stored as part of the scan record.

## Implementation components

- `frontend/src/components/BatchPackageScanner.tsx` provides camera capture,
  review fields, catalogue/barcode assistance, and the explicit save action.
- `frontend/src/expiryOcr.ts` coordinates OCR and optional text structuring,
  parses batch/date candidates, and applies local fallbacks.
- `backend/app/api/vision.py` provides OCR, text-structuring, and
  pharmacy-scoped scan-record endpoints.
- `backend/app/services/package_ai.py` validates structured AI suggestions
  against the OCR evidence.
- `backend/app/models/entities.py` defines the package scan record model.

## Verification

The focused OCR suite has 29 tests covering labelled and nearby batch
candidates, ambiguous candidates, OCR/AI fallback behavior, and expiry parsing.
The frontend production build also succeeds.
