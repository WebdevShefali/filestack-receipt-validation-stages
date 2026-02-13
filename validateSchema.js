function validateSchema(data) {
  const requiredFields = [
    "merchant_name",
    "transaction_date",
    "total_amount",
    "line_items",
  ];

  const optionalFields = [
    "merchant_address",
    "transaction_time",
    "payment_method",
    "tax_amount",
    "tip_amount",
    "receipt_number",
  ];

  const errors = [];
  const warnings = [];

  // Check required fields
  requiredFields.forEach((field) => {
    if (!(field in data) || data[field] === null || data[field] === undefined) {
      errors.push({
        type: "MISSING_REQUIRED_FIELD",
        field: field,
        severity: "ERROR",
        message: `Required field '${field}' is missing or null`,
      });
    }
  });

  // Warn on missing optional fields that improve data quality
  optionalFields.forEach((field) => {
    if (!(field in data) || data[field] === null) {
      warnings.push({
        type: "MISSING_OPTIONAL_FIELD",
        field: field,
        severity: "WARNING",
        message: `Optional field '${field}' not found - reduced metadata`,
      });
    }
  });

  // Check for unexpected fields (possible extraction artifacts)
  const knownFields = new Set([...requiredFields, ...optionalFields]);
  Object.keys(data).forEach((field) => {
    if (!knownFields.has(field)) {
      warnings.push({
        type: "UNEXPECTED_FIELD",
        field: field,
        severity: "INFO",
        message: `Unexpected field '${field}' found in extraction`,
      });
    }
  });

  return {
    data: data,
    valid: errors.length === 0,
    errors: errors,
    warnings: warnings,
  };
}
