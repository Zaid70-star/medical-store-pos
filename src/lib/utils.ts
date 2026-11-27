import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type {
  CartItem,
  DiscountType,
  ExpiryInfo,
  SaleItem,
  StoreSettings,
} from '../types/pharmacy';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Formats an amount in Pakistani Rupees (PKR), e.g., "₨ 1,250".
 */
export function formatPKR(amount: number): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const hasFraction = Math.abs(safeAmount - Math.round(safeAmount)) >= 0.005;
  const formatted = safeAmount.toLocaleString('en-US', {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: hasFraction ? 2 : 0,
  });
  return `₨ ${formatted}`;
}

/**
 * Returns local calendar date formatted as YYYY-MM-DD.
 */
export function getTodayISODate(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Computes expiry classification against today's date (or supplied reference YYYY-MM-DD).
 * - Expired: expiryDate < today
 * - Near Expiry: 0 <= daysRemaining <= 90
 * - Safe: daysRemaining > 90
 */
export function getExpiryInfo(
  expiryDate: string,
  referenceDate: string = getTodayISODate()
): ExpiryInfo {
  const parseUTC = (iso: string): number => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
    if (!match) return Number.NaN;
    return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  };

  const expMs = parseUTC(expiryDate);
  const refMs = parseUTC(referenceDate);

  if (Number.isNaN(expMs) || Number.isNaN(refMs)) {
    return { status: 'expired', daysRemaining: -1, label: 'Invalid Date' };
  }

  const daysRemaining = Math.floor((expMs - refMs) / 86_400_000);

  if (daysRemaining < 0) {
    return {
      status: 'expired',
      daysRemaining,
      label: `Expired (${Math.abs(daysRemaining)}d ago)`,
    };
  }
  if (daysRemaining <= 90) {
    return {
      status: 'near_expiry',
      daysRemaining,
      label: daysRemaining === 0 ? 'Expires Today' : `Expiring in ${daysRemaining}d`,
    };
  }
  return {
    status: 'safe',
    daysRemaining,
    label: `Safe (${daysRemaining}d)`,
  };
}

/**
 * Normalizes Pakistani mobile numbers into international WhatsApp format (923XXXXXXXXX).
 */
export function normalizePakistaniPhone(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0092')) {
    return digits.slice(2);
  }
  if (digits.startsWith('92')) {
    return digits;
  }
  if (digits.startsWith('0') && digits.length >= 10) {
    return `92${digits.slice(1)}`;
  }
  if (digits.startsWith('3') && digits.length === 10) {
    return `92${digits}`;
  }
  return digits;
}

/**
 * Calculates subtotal, bounded discount amount, net total, and item count.
 */
export function calculateCartTotals(
  items: CartItem[],
  discountType: DiscountType,
  discountValue: number
) {
  const subtotal = items.reduce(
    (sum, item) => sum + item.medicine.price * item.quantity,
    0
  );
  const roundedSubtotal = Math.round(subtotal * 100) / 100;
  const safeVal = Number.isFinite(discountValue) && discountValue > 0 ? discountValue : 0;

  let discountAmount = 0;
  if (discountType === 'percent') {
    const pct = Math.min(safeVal, 100);
    discountAmount = Math.round(((roundedSubtotal * pct) / 100) * 100) / 100;
  } else {
    discountAmount = Math.min(safeVal, roundedSubtotal);
    discountAmount = Math.round(discountAmount * 100) / 100;
  }

  const totalAmount = Math.max(
    0,
    Math.round((roundedSubtotal - discountAmount) * 100) / 100
  );
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);

  return {
    subtotal: roundedSubtotal,
    discountAmount,
    totalAmount,
    itemCount,
  };
}

/**
 * Generates a unique, human-readable invoice number.
 */
export function generateInvoiceNumber(now: Date = new Date()): string {
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `INV-${yy}${mm}${dd}-${rand}`;
}

/**
 * Generates an alphanumeric Firestore-safe document ID.
 */
export function generateDocId(prefix: string = 'id'): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${randomPart}`;
}

/**
 * Formats a WhatsApp invoice message and builds a valid wa.me URL.
 */
export function buildWhatsAppInvoiceMessage(params: {
  store: Pick<StoreSettings, 'pharmacyName' | 'phone' | 'address' | 'receiptFooter'>;
  invoiceNumber: string;
  customerName: string;
  dateText: string;
  items: Pick<SaleItem, 'medicineName' | 'quantity' | 'unitPrice' | 'lineTotal'>[];
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  paymentMethod: string;
}): string {
  const lines: string[] = [
    `*${params.store.pharmacyName}*`,
    params.store.address ? params.store.address : '',
    params.store.phone ? `Tel: ${params.store.phone}` : '',
    '--------------------------------',
    `Invoice: *${params.invoiceNumber}*`,
    `Date: ${params.dateText}`,
    `Customer: ${params.customerName}`,
    `Payment: ${params.paymentMethod}`,
    '--------------------------------',
    '*Items:*',
  ].filter(Boolean);

  for (const item of params.items) {
    lines.push(
      `• ${item.medicineName} x${item.quantity} @ ${formatPKR(item.unitPrice)} = *${formatPKR(item.lineTotal)}*`
    );
  }

  lines.push('--------------------------------');
  lines.push(`Subtotal: ${formatPKR(params.subtotal)}`);
  if (params.discountAmount > 0) {
    lines.push(`Discount: -${formatPKR(params.discountAmount)}`);
  }
  lines.push(`*Net Total: ${formatPKR(params.totalAmount)}*`);
  lines.push('');
  lines.push(
    params.store.receiptFooter ||
      'Thank you for your visit! Medicines once sold cannot be returned without receipt.'
  );

  return lines.join('\n');
}

export function buildWhatsAppInvoiceUrl(
  rawPhone: string,
  message: string
): string | null {
  const normalized = normalizePakistaniPhone(rawPhone);
  if (!normalized || normalized.length < 10) return null;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

/**
 * Normalizes customer billing name, falling back to "Walk-in Customer" when empty.
 */
export function normalizeCustomerName(rawName: string | null | undefined): string {
  const cleaned = typeof rawName === 'string' ? rawName.trim().slice(0, 120) : '';
  return cleaned || 'Walk-in Customer';
}

/**
 * Validates a single line item during transactional POS checkout and returns the decremented stock count.
 */
export function validateCheckoutStockAndExpiry(params: {
  medicineName: string;
  currentStock: number;
  requestedQty: number;
  expiryDate: string;
  blockExpiredSales: boolean;
  referenceDate?: string;
}): number {
  if (!Number.isInteger(params.requestedQty) || params.requestedQty <= 0) {
    throw new Error(`Invalid quantity for ${params.medicineName}.`);
  }
  if (
    params.blockExpiredSales &&
    getExpiryInfo(params.expiryDate, params.referenceDate).status === 'expired'
  ) {
    throw new Error(
      `Blocked: "${params.medicineName}" expired on ${params.expiryDate} and cannot be sold.`
    );
  }
  if (params.currentStock < params.requestedQty) {
    throw new Error(
      `Insufficient stock for "${params.medicineName}". Available: ${params.currentStock}, Requested: ${params.requestedQty}.`
    );
  }
  return params.currentStock - params.requestedQty;
}

