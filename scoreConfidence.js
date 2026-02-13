function scoreConfidence(receipt, extractionMetadata) {
  let confidenceScore = 1.0;
  const confidenceFactors = [];

  // Factor 1: Filestack's OCR confidence (if available in metadata)
  if (extractionMetadata && extractionMetadata.ocr_confidence) {
    const ocrConfidence = extractionMetadata.ocr_confidence;
    confidenceScore *= ocrConfidence;
    confidenceFactors.push({
      factor: "OCR_CONFIDENCE",
      impact: ocrConfidence,
      description: `Filestack OCR confidence: ${(ocrConfidence * 100).toFixed(1)}%`,
    });
  }

  // Factor 2: Image quality indicators
  if (extractionMetadata && extractionMetadata.image_quality) {
    const qualityScore = extractionMetadata.image_quality.score || 1.0;
    confidenceScore *= qualityScore;
    confidenceFactors.push({
      factor: "IMAGE_QUALITY",
      impact: qualityScore,
      description: `Image quality score: ${(qualityScore * 100).toFixed(1)}%`,
    });
  }

  // Factor 3: Field-level confidence from normalization
  const fieldConfidences = [];

  if (
    receipt.transaction_date_meta &&
    receipt.transaction_date_meta.confidence
  ) {
    fieldConfidences.push(receipt.transaction_date_meta.confidence);
  }

  if (receipt.total_amount_meta && receipt.total_amount_meta.confidence) {
    fieldConfidences.push(receipt.total_amount_meta.confidence);
  }

  if (receipt.merchant_name_meta && receipt.merchant_name_meta.confidence) {
    fieldConfidences.push(receipt.merchant_name_meta.confidence);
  }

  if (fieldConfidences.length > 0) {
    const avgFieldConfidence =
      fieldConfidences.reduce((a, b) => a + b, 0) / fieldConfidences.length;
    confidenceScore *= avgFieldConfidence;
    confidenceFactors.push({
      factor: "FIELD_CONFIDENCE",
      impact: avgFieldConfidence,
      description: `Average field confidence: ${(avgFieldConfidence * 100).toFixed(1)}%`,
    });
  }

  // Factor 4: Validation errors reduce confidence
  const errorCount = (receipt.validation_errors || []).length;
  const warningCount = (receipt.validation_warnings || []).length;

  if (errorCount > 0) {
    const errorPenalty = Math.pow(0.7, errorCount); // Each error reduces confidence by 30%
    confidenceScore *= errorPenalty;
    confidenceFactors.push({
      factor: "VALIDATION_ERRORS",
      impact: errorPenalty,
      description: `${errorCount} validation error(s) found`,
    });
  }

  if (warningCount > 0) {
    const warningPenalty = Math.pow(0.9, warningCount); // Each warning reduces by 10%
    confidenceScore *= warningPenalty;
    confidenceFactors.push({
      factor: "VALIDATION_WARNINGS",
      impact: warningPenalty,
      description: `${warningCount} validation warning(s) found`,
    });
  }

  // Factor 5: Missing optional fields
  const optionalFields = [
    "merchant_address",
    "receipt_number",
    "payment_method",
  ];
  const missingOptional = optionalFields.filter((field) => !receipt[field]);

  if (missingOptional.length > 0) {
    const missingPenalty = 1 - missingOptional.length * 0.05; // 5% per missing field
    confidenceScore *= missingPenalty;
    confidenceFactors.push({
      factor: "MISSING_OPTIONAL_FIELDS",
      impact: missingPenalty,
      description: `Missing ${missingOptional.length} optional field(s)`,
    });
  }

  // Determine review requirement based on confidence threshold
  let requiresReview = false;
  let reviewReason = null;

  if (confidenceScore < 0.6) {
    requiresReview = true;
    reviewReason = "LOW_CONFIDENCE";
  } else if (errorCount > 0) {
    requiresReview = true;
    reviewReason = "VALIDATION_ERRORS";
  } else if (confidenceScore < 0.8 && parseFloat(receipt.total_amount) > 100) {
    requiresReview = true;
    reviewReason = "MEDIUM_CONFIDENCE_HIGH_VALUE";
  }

  return {
    ...receipt,
    confidence_score: Math.max(0, Math.min(1, confidenceScore)), // Clamp to [0,1]
    confidence_factors: confidenceFactors,
    requires_manual_review: requiresReview,
    review_reason: reviewReason,
    auto_approved: !requiresReview && confidenceScore >= 0.8,
  };
}
