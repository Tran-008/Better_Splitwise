export const UPI_VPA_REGEX = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/;

export function isValidUpiVpa(vpa: string): boolean {
  return UPI_VPA_REGEX.test(vpa.trim());
}

/**
 * Strips control characters, HTML angle brackets, and collapses excessive whitespace.
 * Never renders as raw HTML; safe for display, UPI notes, and storage.
 */
export function sanitizeText(input: string, maxLength = 120): string {
  return input
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export function sanitizeDisplayName(input: string): string {
  return sanitizeText(input, 36);
}

/**
 * Neutralizes spreadsheet CSV formula injection (=, +, -, @, tab, CR)
 * and wraps values cleanly in RFC 4180 quotes.
 */
export function escapeCsvCell(value: string): string {
  const safeControl = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  const formulaNeutralized = /^[=+\-@\t\r]/.test(safeControl)
    ? `'${safeControl}`
    : safeControl;
  return `"${formulaNeutralized.replace(/"/g, '""')}"`;
}
