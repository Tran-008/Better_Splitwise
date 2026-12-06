import { formatPlainInrDecimal, MAX_BILL_PAISE } from '../engine/money.ts';
import { isValidUpiVpa, sanitizeText } from './validation.ts';

export interface UpiPaymentUriParams {
  vpa: string;
  payeeName: string;
  amountPaise: number;
  note?: string;
}

/**
 * Builds an NPCI-compliant UPI intent URI with strict parameter validation and URL encoding
 * so query-parameter injection via friend names or notes is impossible.
 */
export function buildUpiPaymentUri(params: UpiPaymentUriParams): string {
  const vpa = params.vpa.trim();
  if (!isValidUpiVpa(vpa)) {
    throw new Error('Invalid UPI ID format. Expected format: name@bank');
  }

  const amountPaise = Math.round(params.amountPaise);
  if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0 || amountPaise > MAX_BILL_PAISE) {
    throw new Error('Settlement amount must be greater than ₹0 and within safe limits.');
  }

  // NPCI restricts pn/tn characters cleanly; strip punctuation that breaks strict PSP parsers
  const cleanName = sanitizeText(params.payeeName, 48).replace(/[^a-zA-Z0-9 ._-]/g, '') || 'Friend';
  const cleanNote =
    sanitizeText(params.note || 'Squad settle', 48).replace(/[^a-zA-Z0-9 ._-]/g, '') ||
    'Squad settle';

  const am = formatPlainInrDecimal(amountPaise);

  const query = [
    `pa=${encodeURIComponent(vpa)}`,
    `pn=${encodeURIComponent(cleanName)}`,
    `am=${encodeURIComponent(am)}`,
    `cu=INR`,
    `tn=${encodeURIComponent(cleanNote)}`,
  ].join('&');

  return `upi://pay?${query}`;
}
