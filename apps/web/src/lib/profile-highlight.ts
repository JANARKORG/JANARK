export const highlights = [
  "Education", "Healthcare", "Public transport", "Road safety",
  "Water and sanitation", "Environment", "Accessibility", "Public services",
  "Civic rights", "Government transparency", "Employment", "Community safety",
];

export function isHighlight(value: unknown): value is string {
  return typeof value === "string" && highlights.includes(value);
}
