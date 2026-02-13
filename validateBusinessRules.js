function validateBusinessRules(receipt) {
  const errors = [];
  const warnings = [];

  // Rule 1: Line items should sum to subtotal (within rounding tolerance)
  if (receipt.line_items && receipt.line_items.length > 0) {
    const lineItemSum = receipt.line_items.reduce((sum, item) => {
      return sum + (parseFloat(item.amount) || 0);
    }, 0);

    const subtotal = parseFloat(receipt.subtotal) || lineItemSum;
    const difference = Math.abs(lineItemSum - subtotal);

    // Allow 1 cent per line item for rounding differences
    const tolerance = receipt.line_items.length * 0.01;

    if (difference > tolerance) {
      errors.push({
        type: "LINE_ITEM_SUM_MISMATCH",
        severity: "ERROR",
        details: {
          calculated: lineItemSum,
          reported: subtotal,
          difference: difference,
        },
        message: `Line items sum to ${lineItemSum} but subtotal is ${subtotal}`,
      });
    }
  }

  // Rule 2: Total should equal subtotal + tax + tip - discounts
  if (receipt.total_amount && receipt.subtotal) {
    const calculatedTotal =
      parseFloat(receipt.subtotal) +
      (parseFloat(receipt.tax_amount) || 0) +
      (parseFloat(receipt.tip_amount) || 0) -
      (parseFloat(receipt.discount_amount) || 0);

    const reportedTotal = parseFloat(receipt.total_amount);
    const difference = Math.abs(calculatedTotal - reportedTotal);

    if (difference > 0.02) {
      // 2 cent tolerance for rounding
      errors.push({
        type: "TOTAL_CALCULATION_MISMATCH",
        severity: "ERROR",
        details: {
          calculated: calculatedTotal,
          reported: reportedTotal,
          difference: difference,
          components: {
            subtotal: receipt.subtotal,
            tax: receipt.tax_amount,
            tip: receipt.tip_amount,
            discount: receipt.discount_amount,
          },
        },
        message: `Calculated total ${calculatedTotal} doesn't match reported ${reportedTotal}`,
      });
    }
  }

  // Rule 3: Tax rate should be within reasonable bounds for region
  if (receipt.tax_amount && receipt.subtotal) {
    const taxRate =
      parseFloat(receipt.tax_amount) / parseFloat(receipt.subtotal);

    // Most sales tax rates are between 0% and 15%
    if (taxRate < 0 || taxRate > 0.15) {
      warnings.push({
        type: "UNUSUAL_TAX_RATE",
        severity: "WARNING",
        details: { taxRate: (taxRate * 100).toFixed(2) + "%" },
        message: `Tax rate of ${(taxRate * 100).toFixed(2)}% is outside normal range`,
      });
    }
  }

  // Rule 4: Duplicate line items should be flagged
  if (receipt.line_items && receipt.line_items.length > 1) {
    const itemNames = receipt.line_items.map((item) =>
      item.description.toLowerCase().trim(),
    );

    const duplicates = itemNames.filter(
      (name, index) => itemNames.indexOf(name) !== index,
    );

    if (duplicates.length > 0) {
      warnings.push({
        type: "DUPLICATE_LINE_ITEMS",
        severity: "WARNING",
        details: { duplicates: [...new Set(duplicates)] },
        message: `Found duplicate line items: ${[...new Set(duplicates)].join(", ")}`,
      });
    }
  }

  // Rule 5: Transaction date shouldn't be in the future
  if (receipt.transaction_date) {
    const txDate = new Date(receipt.transaction_date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (txDate > today) {
      errors.push({
        type: "FUTURE_TRANSACTION_DATE",
        severity: "ERROR",
        details: { date: receipt.transaction_date },
        message: `Transaction date ${receipt.transaction_date} is in the future`,
      });
    }
  }

  // Rule 6: Merchant name shouldn't be empty or nonsensical
  if (receipt.merchant_name) {
    const cleaned = receipt.merchant_name.trim();

    if (cleaned.length < 2) {
      errors.push({
        type: "INVALID_MERCHANT_NAME",
        severity: "ERROR",
        message: `Merchant name "${cleaned}" is too short`,
      });
    }

    // Flag if merchant name is all numbers or special characters
    if (!/[a-zA-Z]{2,}/.test(cleaned)) {
      warnings.push({
        type: "SUSPICIOUS_MERCHANT_NAME",
        severity: "WARNING",
        details: { name: cleaned },
        message: `Merchant name "${cleaned}" contains no letters`,
      });
    }
  }

  return {
    receipt: receipt,
    valid: errors.length === 0,
    errors: errors,
    warnings: warnings,
  };
}
