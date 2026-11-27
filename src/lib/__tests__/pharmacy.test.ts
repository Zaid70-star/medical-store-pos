import { describe, expect, it } from 'vitest';
import {
  generateSampleCsv,
  parseRFC4180Csv,
  validateMedicineCsv,
} from '../csv';
import {
  buildCsvPayload,
  buildInventoryCsvRows,
  buildSalesCsvRows,
  computeMedicineBackupStatus,
  escapeCsvField,
  formatSaleDateTime,
  INVENTORY_EXPORT_HEADERS,
  SALES_EXPORT_HEADERS,
} from '../exportCsv';
import {
  buildWhatsAppInvoiceMessage,
  buildWhatsAppInvoiceUrl,
  calculateCartTotals,
  formatPKR,
  getExpiryInfo,
  normalizeCustomerName,
  normalizePakistaniPhone,
  validateCheckoutStockAndExpiry,
} from '../utils';
import type { CartItem, Medicine, Sale, SaleItem } from '../../types/pharmacy';

const makeMed = (overrides: Partial<Medicine> = {}): Medicine => ({
  id: 'med_1',
  ownerId: 'user_abc',
  name: 'Panadol 500mg',
  genericName: 'Paracetamol',
  category: 'Tablets',
  sku: 'SKU-001',
  batchNumber: 'B-10',
  expiryDate: '2027-06-01',
  price: 100,
  stock: 20,
  lowStockThreshold: 10,
  ...overrides,
});

describe('PKR Currency Formatting', () => {
  it('formats whole rupee amounts with comma grouping', () => {
    expect(formatPKR(1250)).toBe('₨ 1,250');
    expect(formatPKR(0)).toBe('₨ 0');
    expect(formatPKR(45000)).toBe('₨ 45,000');
  });

  it('formats fractional paisa values cleanly', () => {
    expect(formatPKR(1250.5)).toBe('₨ 1,250.50');
  });
});

describe('Expiry Tracking Classification', () => {
  const ref = '2026-11-23';

  it('marks past dates as expired', () => {
    const res = getExpiryInfo('2026-11-22', ref);
    expect(res.status).toBe('expired');
    expect(res.daysRemaining).toBe(-1);
  });

  it('marks 0 to 90 days as near_expiry', () => {
    expect(getExpiryInfo('2026-11-23', ref).status).toBe('near_expiry');
    expect(getExpiryInfo('2027-02-21', ref).status).toBe('near_expiry');
    expect(getExpiryInfo('2027-02-21', ref).daysRemaining).toBe(90);
  });

  it('marks > 90 days as safe', () => {
    const res = getExpiryInfo('2027-02-22', ref);
    expect(res.status).toBe('safe');
    expect(res.daysRemaining).toBe(91);
  });
});

describe('Cart Totals & Discount Calculation', () => {
  const cart: CartItem[] = [
    { medicine: makeMed({ id: 'm1', price: 250 }), quantity: 2 },
    { medicine: makeMed({ id: 'm2', price: 150 }), quantity: 3 },
  ]; // subtotal = 500 + 450 = 950

  it('calculates fixed PKR discount bounded by subtotal', () => {
    const res = calculateCartTotals(cart, 'fixed', 150);
    expect(res.subtotal).toBe(950);
    expect(res.discountAmount).toBe(150);
    expect(res.totalAmount).toBe(800);
    expect(res.itemCount).toBe(5);

    const overDiscount = calculateCartTotals(cart, 'fixed', 5000);
    expect(overDiscount.discountAmount).toBe(950);
    expect(overDiscount.totalAmount).toBe(0);
  });

  it('calculates percentage discount bounded to 100%', () => {
    const res = calculateCartTotals(cart, 'percent', 10);
    expect(res.discountAmount).toBe(95);
    expect(res.totalAmount).toBe(855);

    const overPct = calculateCartTotals(cart, 'percent', 150);
    expect(overPct.discountAmount).toBe(950);
    expect(overPct.totalAmount).toBe(0);
  });
});

describe('WhatsApp Pakistani Phone Normalization & Invoice URL', () => {
  it('normalizes local 03XX and +92 formats to 923XXXXXXXXX', () => {
    expect(normalizePakistaniPhone('0300-1234567')).toBe('923001234567');
    expect(normalizePakistaniPhone('+92 321 9876543')).toBe('923219876543');
    expect(normalizePakistaniPhone('00923331112233')).toBe('923331112233');
    expect(normalizePakistaniPhone('3451112233')).toBe('923451112233');
  });

  it('builds a valid wa.me URL containing encoded invoice breakdown', () => {
    const msg = buildWhatsAppInvoiceMessage({
      store: {
        pharmacyName: 'Al-Shifa Medical Store',
        phone: '0300-4129876',
        address: 'Gulberg III, Lahore',
        receiptFooter: 'Thank you for your visit!',
      },
      invoiceNumber: 'INV-261123-1001',
      customerName: 'Muhammad Ali',
      dateText: 'Nov 23, 2026',
      items: [
        {
          medicineName: 'Panadol 500mg',
          quantity: 2,
          unitPrice: 40,
          lineTotal: 80,
        },
      ],
      subtotal: 80,
      discountAmount: 0,
      totalAmount: 80,
      paymentMethod: 'EasyPaisa / JazzCash',
    });

    const url = buildWhatsAppInvoiceUrl('0300-1234567', msg);
    expect(url).toContain('https://wa.me/923001234567?text=');
    expect(decodeURIComponent(url!)).toContain('Al-Shifa Medical Store');
    expect(decodeURIComponent(url!)).toContain('INV-261123-1001');
    expect(decodeURIComponent(url!)).toContain('₨ 80');
  });
});

describe('RFC 4180 CSV Parser & Medicine Import Validator', () => {
  it('parses quoted commas and escaped double quotes accurately', () => {
    const csv = [
      'name,generic_name,category,sku,price,stock,expiry_date',
      '"Panadol, ""Extra"" 500mg","Paracetamol, Caffeine",Tablets,SKU-1,45,100,2027-08-01',
    ].join('\r\n');

    const rows = parseRFC4180Csv(csv);
    expect(rows).toHaveLength(2);
    expect(rows[1]?.[0]).toBe('Panadol, "Extra" 500mg');
    expect(rows[1]?.[1]).toBe('Paracetamol, Caffeine');
  });

  it('validates sample CSV cleanly with zero errors', () => {
    const sample = generateSampleCsv();
    const res = validateMedicineCsv(sample, new Set());
    expect(res.headerErrors).toHaveLength(0);
    expect(res.validRows).toHaveLength(4);
  });

  it('rejects missing headers, duplicate SKUs, invalid dates, and negative values', () => {
    const badCsv = [
      'name,generic_name,category,sku,price,stock,expiry_date',
      'Med A,Formula A,Tablets,DUP-1,-10,5,2027-01-01',
      'Med B,Formula B,Syrups,DUP-1,100,5.5,2026-02-30',
      'Med C,Formula C,Drops,EXIST-1,50,10,2027-05-01',
    ].join('\n');

    const res = validateMedicineCsv(badCsv, new Set(['exist-1']));
    expect(res.validRows).toHaveLength(0);
    expect(res.rows[0]?.errors.join(' ')).toContain('Price');
    expect(res.rows[1]?.errors.join(' ')).toContain('Duplicate SKU');
    expect(res.rows[1]?.errors.join(' ')).toContain('Stock');
    expect(res.rows[1]?.errors.join(' ')).toContain('Expiry date');
    expect(res.rows[2]?.errors.join(' ')).toContain('already exists');
  });
});

describe('RFC-4180 & Excel UTF-8 BOM CSV Backup Export', () => {
  it('escapes commas, double quotes, newlines, and nullish fields', () => {
    expect(escapeCsvField(null)).toBe('');
    expect(escapeCsvField(undefined)).toBe('');
    expect(escapeCsvField('Panadol 500mg')).toBe('Panadol 500mg');
    expect(escapeCsvField('Paracetamol, Caffeine')).toBe('"Paracetamol, Caffeine"');
    expect(escapeCsvField('Panadol "Extra"')).toBe('"Panadol ""Extra"""');
    expect(escapeCsvField('Line 1\nLine 2')).toBe('"Line 1\nLine 2"');
  });

  it('prepends UTF-8 BOM and joins lines with CRLF', () => {
    const payload = buildCsvPayload(
      ['Col A', 'Col B'],
      [['Value, 1', 'Quote "2"']]
    );
    expect(payload.startsWith('\uFEFF')).toBe(true);
    expect(payload).toBe('\uFEFFCol A,Col B\r\n"Value, 1","Quote ""2"""');
  });

  it('computes all five inventory backup statuses accurately', () => {
    const ref = '2026-11-26';
    expect(
      computeMedicineBackupStatus(
        makeMed({ stock: 0, expiryDate: '2027-06-01' }),
        ref
      )
    ).toBe('Out of Stock');
    expect(
      computeMedicineBackupStatus(
        makeMed({ stock: 25, expiryDate: '2026-11-25' }),
        ref
      )
    ).toBe('Expired');
    expect(
      computeMedicineBackupStatus(
        makeMed({ stock: 25, expiryDate: '2026-12-20' }),
        ref
      )
    ).toBe('Expiring Soon');
    expect(
      computeMedicineBackupStatus(
        makeMed({ stock: 8, lowStockThreshold: 10, expiryDate: '2027-06-01' }),
        ref
      )
    ).toBe('Low Stock');
    expect(
      computeMedicineBackupStatus(
        makeMed({ stock: 50, lowStockThreshold: 10, expiryDate: '2027-06-01' }),
        ref
      )
    ).toBe('In Stock');
  });

  it('builds inventory CSV rows matching the 9 required headers', () => {
    const rows = buildInventoryCsvRows(
      [makeMed({ batchNumber: 'B-99', price: 1250, stock: 5 })],
      '2026-11-26'
    );
    expect(INVENTORY_EXPORT_HEADERS).toEqual([
      'Medicine Name',
      'Generic Name',
      'Category',
      'SKU',
      'Batch Number',
      'Expiry Date',
      'Price (PKR)',
      'Stock Quantity',
      'Status',
    ]);
    expect(rows[0]).toEqual([
      'Panadol 500mg',
      'Paracetamol',
      'Tablets',
      'SKU-001',
      'B-99',
      '2027-06-01',
      1250,
      5,
      'Low Stock',
    ]);
  });

  it('builds sales CSV rows with readable timestamps, Walk-in Customer fallback, and item summaries', () => {
    const saleDate = new Date(2026, 10, 26, 14, 30);
    expect(formatSaleDateTime(saleDate)).toBe('2026-11-26 14:30');

    const sales: Sale[] = [
      {
        id: 'sale_1',
        ownerId: 'user_abc',
        invoiceNumber: 'INV-261126-1042',
        customerName: '   ',
        customerPhone: '',
        subtotal: 450,
        discountType: 'fixed',
        discountValue: 0,
        discountAmount: 0,
        totalAmount: 450,
        paymentMethod: 'Cash',
        itemCount: 3,
        createdAt: saleDate,
      },
    ];

    const itemsBySaleId: Record<string, SaleItem[]> = {
      sale_1: [
        {
          id: 'item_1',
          ownerId: 'user_abc',
          saleId: 'sale_1',
          medicineId: 'med_1',
          medicineName: 'Panadol 500mg',
          genericName: 'Paracetamol',
          sku: 'SKU-001',
          quantity: 2,
          unitPrice: 100,
          lineTotal: 200,
        },
        {
          id: 'item_2',
          ownerId: 'user_abc',
          saleId: 'sale_1',
          medicineId: 'med_2',
          medicineName: 'Rigix 10mg',
          genericName: 'Cetirizine',
          sku: 'SKU-002',
          quantity: 1,
          unitPrice: 250,
          lineTotal: 250,
        },
      ],
    };

    const rows = buildSalesCsvRows(sales, itemsBySaleId);
    expect(SALES_EXPORT_HEADERS).toEqual([
      'Sale ID',
      'Date & Time',
      'Customer Name',
      'Payment Method',
      'Items Summary',
      'Total (PKR)',
    ]);
    expect(rows[0]).toEqual([
      'INV-261126-1042',
      '2026-11-26 14:30',
      'Walk-in Customer',
      'Cash',
      'Panadol 500mg x2, Rigix 10mg x1',
      450,
    ]);
  });
});

describe('Customer Billing & Transactional Checkout Validation', () => {
  it('normalizes empty, whitespace, nullish, and oversized customer names', () => {
    expect(normalizeCustomerName('')).toBe('Walk-in Customer');
    expect(normalizeCustomerName('   \t\n ')).toBe('Walk-in Customer');
    expect(normalizeCustomerName(null)).toBe('Walk-in Customer');
    expect(normalizeCustomerName(undefined)).toBe('Walk-in Customer');
    expect(normalizeCustomerName('  Ayesha Khan  ')).toBe('Ayesha Khan');
    expect(normalizeCustomerName('A'.repeat(150))).toHaveLength(120);
  });

  it('returns decremented stock for valid non-expired line items', () => {
    const remaining = validateCheckoutStockAndExpiry({
      medicineName: 'Augmentin 625mg',
      currentStock: 25,
      requestedQty: 3,
      expiryDate: '2027-06-01',
      blockExpiredSales: true,
      referenceDate: '2026-11-26',
    });
    expect(remaining).toBe(22);
  });

  it('rejects zero, negative, and fractional checkout quantities', () => {
    for (const badQty of [0, -1, 1.5, Number.NaN]) {
      expect(() =>
        validateCheckoutStockAndExpiry({
          medicineName: 'Panadol 500mg',
          currentStock: 10,
          requestedQty: badQty,
          expiryDate: '2027-06-01',
          blockExpiredSales: true,
          referenceDate: '2026-11-26',
        })
      ).toThrow(/Invalid quantity/);
    }
  });

  it('rejects checkout when requested quantity exceeds available stock', () => {
    expect(() =>
      validateCheckoutStockAndExpiry({
        medicineName: 'Rigix 10mg',
        currentStock: 4,
        requestedQty: 5,
        expiryDate: '2027-06-01',
        blockExpiredSales: true,
        referenceDate: '2026-11-26',
      })
    ).toThrow(/Insufficient stock/);
  });

  it('enforces blockExpiredSales toggle strictly on expired batches', () => {
    expect(() =>
      validateCheckoutStockAndExpiry({
        medicineName: 'Old Syrup',
        currentStock: 12,
        requestedQty: 2,
        expiryDate: '2026-11-25',
        blockExpiredSales: true,
        referenceDate: '2026-11-26',
      })
    ).toThrow(/Blocked:/);

    expect(
      validateCheckoutStockAndExpiry({
        medicineName: 'Old Syrup',
        currentStock: 12,
        requestedQty: 2,
        expiryDate: '2026-11-25',
        blockExpiredSales: false,
        referenceDate: '2026-11-26',
      })
    ).toBe(10);
  });

  it('returns null WhatsApp URL for empty or invalid short phone numbers and formats discount rows', () => {
    expect(buildWhatsAppInvoiceUrl('', 'hello')).toBeNull();
    expect(buildWhatsAppInvoiceUrl('12345', 'hello')).toBeNull();

    const discountedMsg = buildWhatsAppInvoiceMessage({
      store: {
        pharmacyName: 'CarePlus Pharmacy',
        phone: '0321-0001112',
        address: 'Model Town, Lahore',
        receiptFooter: '',
      },
      invoiceNumber: 'INV-261126-2001',
      customerName: 'Walk-in Customer',
      dateText: 'Nov 26, 2026',
      items: [
        {
          medicineName: 'Calpol Syrup',
          quantity: 2,
          unitPrice: 150,
          lineTotal: 300,
        },
      ],
      subtotal: 300,
      discountAmount: 30,
      totalAmount: 270,
      paymentMethod: 'Cash',
    });

    expect(discountedMsg).toContain('CarePlus Pharmacy');
    expect(discountedMsg).toContain('Discount: -₨ 30');
    expect(discountedMsg).toContain('*Net Total: ₨ 270*');
    expect(discountedMsg).toContain('Medicines once sold cannot be returned without receipt.');
  });
});

