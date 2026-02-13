function normalizeDateField(dateString, context = {}) {
  if (!dateString || typeof dateString !== "string") {
    return { value: null, confidence: 0, issues: ["EMPTY_DATE"] };
  }

  // Strip common OCR artifacts
  const cleaned = dateString
    .replace(/[Oo]/g, "0") // Common OCR confusion
    .replace(/[Il]/g, "1")
    .replace(/[Ss]/g, "5")
    .trim();

  const parseAttempts = [
    // US format: MM/DD/YYYY
    {
      pattern: /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/,
      order: ["month", "day", "year"],
    },

    // European format: DD/MM/YYYY
    {
      pattern: /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/,
      order: ["day", "month", "year"],
    },

    // ISO format: YYYY-MM-DD
    {
      pattern: /^(\d{4})-(\d{1,2})-(\d{1,2})$/,
      order: ["year", "month", "day"],
    },

    // Written format: Jan 15, 2024
    {
      pattern: /^([A-Za-z]{3})\s+(\d{1,2}),?\s+(\d{4})$/,
      order: ["month_name", "day", "year"],
    },
  ];

  const issues = [];
  let parsedDate = null;
  let confidence = 1.0;

  for (const attempt of parseAttempts) {
    const match = cleaned.match(attempt.pattern);
    if (!match) continue;

    let [, part1, part2, part3] = match;
    let month, day, year;

    if (attempt.order[0] === "month_name") {
      const monthNames = {
        Jan: 1,
        Feb: 2,
        Mar: 3,
        Apr: 4,
        May: 5,
        Jun: 6,
        Jul: 7,
        Aug: 8,
        Sep: 9,
        Oct: 10,
        Nov: 11,
        Dec: 12,
      };
      month = monthNames[part1] || null;
      day = parseInt(part2, 10);
      year = parseInt(part3, 10);
    } else {
      const values = { part1, part2, part3 };
      month = parseInt(values[attempt.order.indexOf("month")], 10);
      day = parseInt(values[attempt.order.indexOf("day")], 10);
      year = parseInt(values[attempt.order.indexOf("year")], 10);
    }

    // Validate ranges
    if (month < 1 || month > 12) {
      issues.push("INVALID_MONTH");
      continue;
    }

    if (day < 1 || day > 31) {
      issues.push("INVALID_DAY");
      continue;
    }

    // Check for common OCR errors that create impossible dates
    const daysInMonth = new Date(year, month, 0).getDate();
    if (day > daysInMonth) {
      issues.push("DAY_EXCEEDS_MONTH_LENGTH");
      confidence *= 0.7; // Reduce confidence but don't reject - may be OCR error

      // Attempt correction: "35" might be "15"
      const correctedDay = parseInt(String(day).replace(/3/, "1"), 10);
      if (correctedDay >= 1 && correctedDay <= daysInMonth) {
        day = correctedDay;
        issues.push("DAY_AUTO_CORRECTED");
      } else {
        continue;
      }
    }

    parsedDate = new Date(year, month - 1, day);

    // Sanity check: date shouldn't be in the future
    const now = new Date();
    if (parsedDate > now) {
      issues.push("FUTURE_DATE");
      confidence *= 0.5;
    }

    // Sanity check: date shouldn't be more than 7 years old
    const sevenYearsAgo = new Date();
    sevenYearsAgo.setFullYear(now.getFullYear() - 7);
    if (parsedDate < sevenYearsAgo) {
      issues.push("VERY_OLD_DATE");
      confidence *= 0.6;
    }

    break; // Successfully parsed
  }

  return {
    value: parsedDate ? parsedDate.toISOString().split("T")[0] : null,
    confidence: parsedDate ? confidence : 0,
    issues: issues,
    original: dateString,
  };
}

function normalizeMoneyField(amountString, currencyContext = "USD") {
  if (!amountString) {
    return { value: null, confidence: 0, issues: ["EMPTY_AMOUNT"] };
  }

  const issues = [];
  let confidence = 1.0;

  // Convert to string and strip whitespace
  let cleaned = String(amountString).trim();

  // Remove currency symbols (but remember which we saw)
  const currencySymbols = {
    $: "USD",
    "€": "EUR",
    "£": "GBP",
    "¥": "JPY",
    "₹": "INR",
  };

  let detectedCurrency = null;
  Object.keys(currencySymbols).forEach((symbol) => {
    if (cleaned.includes(symbol)) {
      detectedCurrency = currencySymbols[symbol];
      cleaned = cleaned.replace(new RegExp("\\" + symbol, "g"), "");
    }
  });

  // Warn if detected currency doesn't match context
  if (detectedCurrency && detectedCurrency !== currencyContext) {
    issues.push("CURRENCY_MISMATCH");
    confidence *= 0.8;
  }

  // Remove thousands separators (commas in US, periods in EU)
  // This is tricky because periods are ALSO decimal points in US
  // Strategy: if there are multiple periods/commas, the last one is likely decimal

  const commaCount = (cleaned.match(/,/g) || []).length;
  const periodCount = (cleaned.match(/\./g) || []).length;

  if (commaCount > 1 || periodCount > 1) {
    issues.push("AMBIGUOUS_SEPARATORS");
    confidence *= 0.7;
  }

  // US convention: commas are thousands, period is decimal
  if (commaCount > 0 && periodCount <= 1) {
    cleaned = cleaned.replace(/,/g, "");
  }

  // European convention: periods are thousands, comma is decimal
  else if (periodCount > 0 && commaCount === 1) {
    cleaned = cleaned.replace(/\./g, "").replace(",", ".");
  }

  // OCR artifact corrections
  cleaned = cleaned
    .replace(/[Oo]/g, "0")
    .replace(/[Il]/g, "1")
    .replace(/[Ss]/g, "5")
    .replace(/\s+/g, ""); // Remove internal whitespace

  // Parse to float
  const parsed = parseFloat(cleaned);

  if (isNaN(parsed)) {
    return {
      value: null,
      confidence: 0,
      issues: [...issues, "PARSE_FAILED"],
      original: amountString,
    };
  }

  // Sanity checks on amount
  if (parsed < 0) {
    issues.push("NEGATIVE_AMOUNT");
    confidence *= 0.3; // Possible but unusual - likely OCR error
  }

  if (parsed === 0) {
    issues.push("ZERO_AMOUNT");
    confidence *= 0.5; // Could be legitimate (free items) but worth flagging
  }

  if (parsed > 10000) {
    issues.push("VERY_LARGE_AMOUNT");
    confidence *= 0.7; // Unusual for most receipts - might be OCR doubling
  }

  // Check decimal places - more than 2 suggests OCR error
  const decimalPart = cleaned.split(".")[1] || "";
  if (decimalPart.length > 2) {
    issues.push("EXCESSIVE_DECIMAL_PLACES");
    confidence *= 0.8;
  }

  // Round to 2 decimal places for currency
  const value = Math.round(parsed * 100) / 100;

  return {
    value: value,
    currency: detectedCurrency || currencyContext,
    confidence: confidence,
    issues: issues,
    original: amountString,
  };
}
