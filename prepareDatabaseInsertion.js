function prepareDatabaseInsertion(receipt) {
  const dbErrors = [];

  // Example schema constraints for a receipts table
  const constraints = {
    merchant_name: { maxLength: 255, required: true },
    merchant_address: { maxLength: 500, required: false },
    transaction_date: { type: "date", required: true },
    transaction_time: { maxLength: 20, required: false },
    total_amount: { type: "decimal", precision: 10, scale: 2, required: true },
    tax_amount: { type: "decimal", precision: 10, scale: 2, required: false },
    tip_amount: { type: "decimal", precision: 10, scale: 2, required: false },
    receipt_number: { maxLength: 100, required: false },
    payment_method: {
      enum: ["CASH", "CREDIT", "DEBIT", "OTHER"],
      required: false,
    },
  };

  Object.keys(constraints).forEach((field) => {
    const constraint = constraints[field];
    const value = receipt[field];

    // Check required fields
    if (
      constraint.required &&
      (value === null || value === undefined || value === "")
    ) {
      dbErrors.push({
        type: "CONSTRAINT_VIOLATION",
        field: field,
        constraint: "REQUIRED",
        message: `Field ${field} is required by database schema but is null or empty`,
      });
      return;
    }

    // Skip further checks if value is null and field is optional
    if (!constraint.required && (value === null || value === undefined)) {
      return;
    }

    // Check string length constraints
    if (constraint.maxLength && typeof value === "string") {
      if (value.length > constraint.maxLength) {
        dbErrors.push({
          type: "CONSTRAINT_VIOLATION",
          field: field,
          constraint: "MAX_LENGTH",
          details: { length: value.length, maxLength: constraint.maxLength },
          message: `Field ${field} exceeds maximum length of ${constraint.maxLength} characters`,
        });
      }
    }

    // Check decimal precision/scale
    if (
      constraint.type === "decimal" &&
      constraint.precision &&
      constraint.scale
    ) {
      const str = String(value);
      const parts = str.split(".");
      const integerDigits = parts[0].replace("-", "").length;
      const decimalDigits = parts[1] ? parts[1].length : 0;

      if (integerDigits + decimalDigits > constraint.precision) {
        dbErrors.push({
          type: "CONSTRAINT_VIOLATION",
          field: field,
          constraint: "PRECISION",
          details: {
            value: value,
            precision: constraint.precision,
            scale: constraint.scale,
            actualDigits: integerDigits + decimalDigits,
          },
          message: `Field ${field} exceeds decimal precision of ${constraint.precision}`,
        });
      }

      if (decimalDigits > constraint.scale) {
        dbErrors.push({
          type: "CONSTRAINT_VIOLATION",
          field: field,
          constraint: "SCALE",
          details: {
            value: value,
            scale: constraint.scale,
            actualScale: decimalDigits,
          },
          message: `Field ${field} exceeds decimal scale of ${constraint.scale}`,
        });
      }
    }

    // Check enum constraints
    if (constraint.enum && !constraint.enum.includes(value)) {
      dbErrors.push({
        type: "CONSTRAINT_VIOLATION",
        field: field,
        constraint: "ENUM",
        details: {
          value: value,
          allowedValues: constraint.enum,
        },
        message: `Field ${field} value "${value}" is not in allowed enum values: ${constraint.enum.join(", ")}`,
      });
    }
  });

  // Check for duplicate receipt prevention
  // (This would typically involve a database lookup, shown here as a placeholder)
  if (
    receipt.receipt_number &&
    receipt.merchant_name &&
    receipt.transaction_date
  ) {
    // In production, query database for existing receipt with same number/merchant/date
    // If found, add to dbErrors as 'DUPLICATE_RECEIPT'
  }

  return {
    ...receipt,
    database_ready: dbErrors.length === 0,
    database_errors: dbErrors,
  };
}
