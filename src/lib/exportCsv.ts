import { getExpiryInfo, getTodayISODate } from './utils';
import type { Medicine, Sale, SaleItem } from '../types/pharmacy';

export const INVENTORY_EXPORT_HEADERS = [
  'Medicine Name',
  'Generic Name',
  'Category',
  'SKU',
  'Batch Number',
  'Expiry Date',
  'Price (PKR)',
  'Stock Quantity',
  'Status',
];

export const SALES_EXPORT_HEADERS = [
  'Sale ID',
  'Date & Time',
  'Customer Name',
  'Payment Method',
  'Items Summary',
  'Total (PKR)',
];

/**
 * Escapes a single CSV field following RFC-4180 rules.
 */
export function escapeCsvField(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (
    str.includes(',') ||
    str.includes('"') ||
    str.includes('\n') ||
    str.includes('\r')
  ) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Builds an Excel-compatible UTF-8 BOM + CRLF RFC-4180 CSV payload.
 */
export function buildCsvPayload(
  headers: string[],
  rows: (string | number | null | undefined)[][]
): string {
  const headerLine = headers.map(escapeCsvField).join(',');
  const dataLines = rows.map((row) => row.map(escapeCsvField).join(','));
  return '\uFEFF' + [headerLine, ...dataLines].join('\r\n');
}

/**
 * Converts headers and row data into a downloadable CSV blob and triggers browser download.
 */
export function triggerCsvDownload(
  filename: string,
  headers: string[],
  rows: (string | number | null | undefined)[][]
): void {
  const csvContent = buildCsvPayload(headers, rows);

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Computes human-readable stock/expiry status for inventory CSV export.
 */
export function computeMedicineBackupStatus(
  med: Pick<Medicine, 'stock' | 'lowStockThreshold' | 'expiryDate'>,
  referenceDate: string = getTodayISODate()
): 'In Stock' | 'Low Stock' | 'Out of Stock' | 'Expired' | 'Expiring Soon' {
  if (med.stock <= 0) {
    return 'Out of Stock';
  }
  const expiry = getExpiryInfo(med.expiryDate, referenceDate);
  if (expiry.status === 'expired') {
    return 'Expired';
  }
  if (expiry.status === 'near_expiry') {
    return 'Expiring Soon';
  }
  if (med.stock <= med.lowStockThreshold) {
    return 'Low Stock';
  }
  return 'In Stock';
}

export function buildInventoryCsvRows(
  medicines: Medicine[],
  referenceDate: string = getTodayISODate()
): (string | number)[][] {
  return medicines.map((med) => [
    med.name,
    med.genericName,
    med.category,
    med.sku,
    med.batchNumber || '',
    med.expiryDate,
    med.price,
    med.stock,
    computeMedicineBackupStatus(med, referenceDate),
  ]);
}

export function exportInventoryCsv(
  medicines: Medicine[],
  now: Date = new Date()
): string {
  const dateStr = getTodayISODate(now);
  const filename = `inventory-backup-${dateStr}.csv`;
  const rows = buildInventoryCsvRows(medicines, dateStr);
  triggerCsvDownload(filename, INVENTORY_EXPORT_HEADERS, rows);
  return filename;
}

/**
 * Formats a Date into "YYYY-MM-DD HH:mm" (24-hour local time) for readable Excel reports.
 */
export function formatSaleDateTime(date: Date | null): string {
  if (!date) return 'Pending';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}`;
}

export function formatSaleItemsSummary(
  items: Pick<SaleItem, 'medicineName' | 'quantity'>[] | undefined,
  fallbackItemCount: number
): string {
  if (items && items.length > 0) {
    return items.map((item) => `${item.medicineName} x${item.quantity}`).join(', ');
  }
  return `${fallbackItemCount} ${fallbackItemCount === 1 ? 'item' : 'items'}`;
}

export function buildSalesCsvRows(
  sales: Sale[],
  itemsBySaleId: Record<string, SaleItem[]> = {}
): (string | number)[][] {
  return sales.map((sale) => [
    sale.invoiceNumber || sale.id,
    formatSaleDateTime(sale.createdAt),
    sale.customerName?.trim() || 'Walk-in Customer',
    sale.paymentMethod,
    formatSaleItemsSummary(itemsBySaleId[sale.id], sale.itemCount),
    sale.totalAmount,
  ]);
}

export function exportSalesCsv(
  sales: Sale[],
  itemsBySaleId: Record<string, SaleItem[]> = {},
  now: Date = new Date()
): string {
  const dateStr = getTodayISODate(now);
  const filename = `sales-report-${dateStr}.csv`;
  const rows = buildSalesCsvRows(sales, itemsBySaleId);
  triggerCsvDownload(filename, SALES_EXPORT_HEADERS, rows);
  return filename;
}
