// Shared SSOT lead phone normalization & validation:
// strips spaces, hyphens, dots, and other non-digits, removes leading zeros only
// (preserving valid 10-digit Indian mobile numbers starting with 91), and checks exact 10 digits.
export function normalizeLeadPhone10(raw) {
  return String(raw || "").replace(/\D/g, "").replace(/^0+/, "");
}

export function validateLeadPhone10(raw, label = "Phone number", required = true) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return required ? `Please provide a ${label.toLowerCase()}` : "";
  const digits = normalizeLeadPhone10(trimmed);
  if (!digits) return `Please provide a valid ${label.toLowerCase()}`;
  if (digits.length < 10) return `${label} must be 10 digits`;
  if (digits.length > 10) return `${label} cannot be more than 10 digits`;
  return "";
}
