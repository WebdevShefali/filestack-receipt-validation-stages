# Filestack Receipt Validation – Stage Reference Implementation

This repository contains standalone validation stage examples.

The examples demonstrate how to build a structured validation pipeline for receipt data extracted using Filestack’s Intelligence API.

This is not a complete production application.
It is a reference collection of validation stage implementations.

---

## Purpose

Filestack’s Intelligence API extracts structured receipt data including:

- Merchant name
- Transaction date
- Line items
- Subtotal, tax, total

While extraction is structured, additional validation is required before database insertion.

These files show how to implement:

1. Schema validation
2. Data normalization
3. Business rule validation
4. Cross-field consistency checks
5. Confidence scoring
6. Database constraint validation

Each stage is isolated for clarity and maintainability.

---

## Files Included

### `validateSchema.js`

Validates required and optional fields before deeper processing.

### `normalizeDataTypes.js`

Standardizes date, currency, and text formats.

### `validateBusinessRules.js`

Ensures financial integrity:

- Line items match subtotal
- Total calculation is correct
- Tax rate within reasonable bounds

### `validateCrossFieldConsistency.js`

Checks logical relationships between fields.

### `scoreConfidence.js`

Aggregates validation metadata and extraction confidence signals.

### `prepareDatabaseInsertion.js`

Validates database constraints before insertion.

---

## How to Use

These functions are designed to be composed in sequence:

```js
const schemaValidated = validateSchema(data);
const normalized = normalizeDataTypes(schemaValidated);
const businessValidated = validateBusinessRules(normalized);
const consistencyChecked = validateCrossFieldConsistency(businessValidated);
const scored = scoreConfidence(consistencyChecked, metadata);
const dbReady = prepareDatabaseInsertion(scored);
```

You can integrate these stages into your own ingestion pipeline as needed.

---

## Related Filestack Documentation

- Intelligence API
  [https://www.filestack.com/products/artificial-intelligence/](https://www.filestack.com/products/artificial-intelligence/)

- OCR Overview
  [https://www.filestack.com/docs/transformations/intelligence/ocr/](https://www.filestack.com/docs/transformations/intelligence/ocr/)

- JavaScript SDK
  [https://www.filestack.com/sdks/javascript/](https://www.filestack.com/sdks/javascript/)

---

## Important

These examples are provided for educational and architectural reference.
Production implementations should include:

- Structured logging
- Observability hooks
- Error monitoring
- Test coverage
- Idempotency checks

---
