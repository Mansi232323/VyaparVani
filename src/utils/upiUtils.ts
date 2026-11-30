export interface UpiPayParams {
  upiId: string;
  payeeName: string;
  amount?: number;
  note?: string;
  transactionRef?: string;
}

export interface ParsedUpiPayload {
  valid: boolean;
  raw: string;
  upiId?: string;
  payeeName?: string;
  amount?: number;
  note?: string;
  currency?: string;
  transactionRef?: string;
  error?: string;
}

const UPI_VPA_REGEX = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z0-9.-]{2,64}$/;

export function isValidUpiId(vpa: string): boolean {
  return UPI_VPA_REGEX.test(vpa.trim());
}

export function extractUpiIdFromText(text: string): string | undefined {
  const match = text.match(/\b([a-zA-Z0-9._-]{2,64}@[a-zA-Z]{2,32})\b/);
  if (!match) return undefined;
  return isValidUpiId(match[1]) ? match[1].toLowerCase() : undefined;
}

export function buildUpiPayUri(params: UpiPayParams): string {
  const pa = params.upiId.trim();
  const pn = (params.payeeName || 'VyaparVani Merchant').trim();
  const search = new URLSearchParams();
  search.set('pa', pa);
  search.set('pn', pn);
  if (params.amount !== undefined && Number.isFinite(params.amount) && params.amount > 0) {
    search.set('am', Number(params.amount).toFixed(2).replace(/\.00$/, ''));
  }
  search.set('cu', 'INR');
  if (params.note && params.note.trim()) {
    search.set('tn', params.note.trim().slice(0, 80));
  }
  if (params.transactionRef && params.transactionRef.trim()) {
    search.set('tr', params.transactionRef.trim().slice(0, 35));
  }
  return `upi://pay?${search.toString()}`;
}

export function parseUpiUri(rawInput: string): ParsedUpiPayload {
  const raw = rawInput.trim();
  if (!raw) {
    return { valid: false, raw, error: 'Empty UPI payload.' };
  }

  // Direct VPA (e.g. "ramesh@okicici" or spoken "ramesh@okicici 500")
  if (!/^upi:\/\//i.test(raw)) {
    const vpa = extractUpiIdFromText(raw);
    if (!vpa) {
      return { valid: false, raw, error: 'Could not detect a valid UPI ID (e.g. name@okaxis) or upi://pay link.' };
    }
    const amtMatch = raw.match(/(?:₹|rs\.?|inr|am=)?\s*(\d+(?:\.\d{1,2})?)/i);
    const amount = amtMatch ? Number(amtMatch[1]) : undefined;
    return {
      valid: true,
      raw,
      upiId: vpa,
      payeeName: vpa.split('@')[0],
      amount: amount && amount > 0 ? amount : undefined,
      currency: 'INR',
      note: 'UPI QR Scan',
    };
  }

  try {
    const queryIdx = raw.indexOf('?');
    const queryStr = queryIdx >= 0 ? raw.slice(queryIdx + 1) : '';
    const params = new URLSearchParams(queryStr);
    const pa = (params.get('pa') || '').trim();
    if (!isValidUpiId(pa)) {
      return { valid: false, raw, error: 'UPI link is missing a valid payee VPA (pa=).' };
    }
    const pn = (params.get('pn') || pa.split('@')[0]).trim();
    const amStr = params.get('am');
    const parsedAmt = amStr !== null && amStr.trim() !== '' ? Number(amStr) : undefined;
    if (parsedAmt !== undefined && (!Number.isFinite(parsedAmt) || parsedAmt < 0)) {
      return { valid: false, raw, error: 'UPI link contains an invalid amount (am=).' };
    }

    return {
      valid: true,
      raw,
      upiId: pa.toLowerCase(),
      payeeName: pn,
      amount: parsedAmt && parsedAmt > 0 ? parsedAmt : undefined,
      note: (params.get('tn') || '').trim() || undefined,
      currency: (params.get('cu') || 'INR').trim().toUpperCase(),
      transactionRef: (params.get('tr') || '').trim() || undefined,
    };
  } catch {
    return { valid: false, raw, error: 'Malformed UPI URI format.' };
  }
}

export function deriveFeedbackSentiment(rating: number): 'positive' | 'neutral' | 'negative' {
  if (rating >= 4) return 'positive';
  if (rating === 3) return 'neutral';
  return 'negative';
}
