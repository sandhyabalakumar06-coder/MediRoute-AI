export interface SeverityResult {
  severity: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
  severityScore: number;
  severityExplanation: string;
  recommendedAction: string;
}

export function predictEmergencySeverity(
  symptoms: string
): SeverityResult {
  if (!symptoms || !symptoms.trim()) {
    throw new Error("Symptoms are required.");
  }

  // Normalize user input
  const text = symptoms
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Breathing difficulty variations
  const breathingPatterns = [
    "cannot breathe",
    "cannot breath",
    "can't breathe",
    "can't breath",
    "cannot able to breathe",
    "cannot able to breath",
    "not able to breathe",
    "not able to breath",
    "unable to breathe",
    "unable to breath",
    "difficulty breathing",
    "difficulty in breathing",
    "trouble breathing",
    "shortness of breath",
    "breathing difficulty",
    "severe breathing difficulty",
    "gasping for air",
    "not breathing",
    "stopped breathing",
  ];

  // Chest pain variations
  const chestPainPatterns = [
    "chest pain",
    "heart pain",
    "pain in chest",
    "pain in my chest",
    "chest hurts",
    "tightness in chest",
    "chest pressure",
    "heart hurts",
  ];

  // Other emergency warning signs
  const criticalPatterns = [
    "unconscious",
    "unresponsive",
    "cardiac arrest",
    "face drooping",
    "sudden weakness",
    "severe bleeding",
    "heavy bleeding",
    "vomiting blood",
    "coughing blood",
    "seizure",
    "convulsion",
    "choking",
    "blue lips",
    "stroke symptoms",
    "severe chest pain",
  ];

  const highPatterns = [
    "high fever",
    "severe abdominal pain",
    "head injury",
    "fracture",
    "severe headache",
    "allergic reaction",
    "persistent vomiting",
    "severe pain",
  ];

  const breathingMatch = breathingPatterns.find((pattern) =>
    text.includes(pattern)
  );

  const chestPainMatch = chestPainPatterns.find((pattern) =>
    text.includes(pattern)
  );

  const criticalMatch = criticalPatterns.find((pattern) =>
    text.includes(pattern)
  );

  // Breathing difficulty or chest pain with breathing difficulty
  if (breathingMatch) {
    return {
      severity: "CRITICAL",
      severityScore: 95,
      severityExplanation:
        `Potential emergency warning sign detected: ${breathingMatch}. Breathing difficulty requires immediate professional assessment. This automated result is not a medical diagnosis.`,
      recommendedAction:
        "Call 112 in India immediately. Do not wait for this application's prediction. Follow emergency professionals' instructions.",
    };
  }

  // Chest pain requires urgent assessment
  if (chestPainMatch) {
    return {
      severity: "CRITICAL",
      severityScore: 95,
      severityExplanation:
        `Potential emergency warning sign detected: ${chestPainMatch}. Chest pain can have serious causes and requires immediate professional assessment.`,
      recommendedAction:
        "Call 112 in India immediately, particularly if chest pain is new, severe, persistent, or accompanied by sweating, dizziness, or breathing difficulty.",
    };
  }

  if (criticalMatch) {
    return {
      severity: "CRITICAL",
      severityScore: 95,
      severityExplanation:
        `Potential emergency warning sign detected: ${criticalMatch}. Immediate professional assessment is required.`,
      recommendedAction:
        "Call 112 in India or your local emergency number immediately. Do not wait for this application's prediction.",
    };
  }

  const highMatch = highPatterns.find((pattern) =>
    text.includes(pattern)
  );

  if (highMatch) {
    return {
      severity: "HIGH",
      severityScore: 80,
      severityExplanation:
        `Potentially serious symptom detected: ${highMatch}. Urgent medical assessment is recommended.`,
      recommendedAction:
        "Seek urgent medical attention. If symptoms are severe, worsening, or accompanied by danger signs, call 112 in India.",
    };
  }

  const mediumPatterns = [
    "fever",
    "pain",
    "dizziness",
    "vomiting",
    "diarrhea",
    "diarrhoea",
    "stomach ache",
    "headache",
    "cough",
    "weakness",
  ];

  const mediumMatch = mediumPatterns.find((pattern) =>
    text.includes(pattern)
  );

  if (mediumMatch) {
    return {
      severity: "MEDIUM",
      severityScore: 50,
      severityExplanation:
        `Symptom detected: ${mediumMatch}. Medical assessment may be necessary. The available information is insufficient to determine the actual urgency.`,
      recommendedAction:
        "Contact a healthcare professional for assessment. Seek emergency help if symptoms worsen or danger signs appear.",
    };
  }

  return {
    severity: "LOW",
    severityScore: 20,
    severityExplanation:
      "No predefined emergency warning phrase was detected. This does not rule out a serious condition.",
    recommendedAction:
      "Monitor symptoms and consult a healthcare professional if symptoms persist or worsen.",
  };
}