function validateCrossFieldConsistency(receipt) {
  const issues = [];

  // Check 1: If payment_method is "CASH", tip_amount should be zero or reasonable
  if (receipt.payment_method === "CASH" && receipt.tip_amount) {
    const tipAmount = parseFloat(receipt.tip_amount);
    const total = parseFloat(receipt.total_amount);

    // Cash tips >25% of total are unusual (might be OCR error)
    if (tipAmount > total * 0.25) {
      issues.push({
        type: "UNUSUAL_CASH_TIP",
        severity: "WARNING",
        details: {
          tip: tipAmount,
          total: total,
          percentage: ((tipAmount / total) * 100).toFixed(1) + "%",
        },
        message: `Cash tip of ${tipAmount} (${((tipAmount / total) * 100).toFixed(1)}%) seems high`,
      });
    }
  }

  // Check 2: Line item quantities should make sense
  if (receipt.line_items) {
    receipt.line_items.forEach((item, index) => {
      if (item.quantity && item.unit_price && item.amount) {
        const calculated = item.quantity * item.unit_price;
        const reported = parseFloat(item.amount);

        if (Math.abs(calculated - reported) > 0.02) {
          issues.push({
            type: "LINE_ITEM_MATH_ERROR",
            severity: "WARNING",
            details: {
              lineItem: index,
              quantity: item.quantity,
              unitPrice: item.unit_price,
              calculated: calculated,
              reported: reported,
            },
            message: `Line item ${index}: ${item.quantity} × ${item.unit_price} = ${calculated}, but amount is ${reported}`,
          });
        }
      }
    });
  }

  // Check 3: Transaction time should match date context
  if (receipt.transaction_date && receipt.transaction_time) {
    const date = new Date(receipt.transaction_date);
    const timeMatch = receipt.transaction_time.match(
      /(\d{1,2}):(\d{2})\s*(AM|PM)?/i,
    );

    if (timeMatch) {
      let hours = parseInt(timeMatch[1]);
      const minutes = parseInt(timeMatch[2]);
      const meridiem = timeMatch[3];

      // Convert to 24h format
      if (meridiem && meridiem.toUpperCase() === "PM" && hours !== 12) {
        hours += 12;
      } else if (meridiem && meridiem.toUpperCase() === "AM" && hours === 12) {
        hours = 0;
      }

      // Combine date and time
      const fullDateTime = new Date(date);
      fullDateTime.setHours(hours, minutes, 0, 0);

      // Check if in the future
      if (fullDateTime > new Date()) {
        issues.push({
          type: "FUTURE_TRANSACTION_DATETIME",
          severity: "ERROR",
          details: {
            date: receipt.transaction_date,
            time: receipt.transaction_time,
            combined: fullDateTime.toISOString(),
          },
          message: `Combined date/time ${fullDateTime.toISOString()} is in the future`,
        });
      }
    }
  }

  // Check 4: Discount amount shouldn't exceed subtotal
  if (receipt.discount_amount && receipt.subtotal) {
    const discount = parseFloat(receipt.discount_amount);
    const subtotal = parseFloat(receipt.subtotal);

    if (discount > subtotal) {
      issues.push({
        type: "DISCOUNT_EXCEEDS_SUBTOTAL",
        severity: "ERROR",
        details: { discount: discount, subtotal: subtotal },
        message: `Discount ${discount} exceeds subtotal ${subtotal}`,
      });
    }
  }

  return {
    receipt: receipt,
    issues: issues,
  };
}
