import {
  MEDICINE_CATEGORIES,
  type CsvImportRow,
  type CsvValidationResult,
  type MedicineCategory,
  type MedicineFormInput,
} from '../types/pharmacy';

export const REQUIRED_CSV_HEADERS = [
  'name',
  'generic_name',
  'category',
  'sku',
  'price',
  'stock',
  'expiry_date',
] as const;

/**
 * RFC 4180 compliant CSV parser supporting quoted fields, escaped quotes (""),
 * embedded commas/newlines inside quotes, CRLF/LF line endings, and UTF-8 BOM.
 */
export function parseRFC4180Csv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          currentField += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') {
        i++;
      }
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else if (ch === '\n') {
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  currentRow.push(currentField.trim());
  if (currentRow.some((cell) => cell.length > 0)) {
    rows.push(currentRow);
  }

  return rows;
}

function isValidIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

function normalizeCategory(raw: string): MedicineCategory {
  const cleaned = raw.trim().toLowerCase();
  const matched = MEDICINE_CATEGORIES.find(
    (cat) => cat.toLowerCase() === cleaned
  );
  if (matched) return matched;
  if (cleaned.includes('tab')) return 'Tablets';
  if (cleaned.includes('syrup') || cleaned.includes('susp')) return 'Syrups';
  if (cleaned.includes('inj')) return 'Injections';
  if (cleaned.includes('drop')) return 'Drops';
  if (cleaned.includes('inhal')) return 'Inhalers';
  if (cleaned.includes('surg')) return 'Surgical';
  if (cleaned.includes('cap')) return 'Capsules';
  if (cleaned.includes('cream') || cleaned.includes('oint')) return 'Creams';
  return 'Other';
}

export function validateMedicineCsv(
  csvText: string,
  existingSkus: Set<string>,
  defaultLowStockThreshold: number = 10
): CsvValidationResult {
  const parsed = parseRFC4180Csv(csvText);
  if (parsed.length === 0) {
    return {
      validRows: [],
      rows: [],
      headerErrors: ['CSV file is empty.'],
    };
  }

  const headerCells = parsed[0];
  if (!headerCells) {
    return {
      validRows: [],
      rows: [],
      headerErrors: ['CSV file is empty.'],
    };
  }

  const rawHeaders = headerCells.map((h) => h.toLowerCase().replace(/\s+/g, '_'));
  const missingHeaders = REQUIRED_CSV_HEADERS.filter(
    (req) => !rawHeaders.includes(req)
  );

  if (missingHeaders.length > 0) {
    return {
      validRows: [],
      rows: [],
      headerErrors: [
        `Missing required headers: ${missingHeaders.join(', ')}. Required: ${REQUIRED_CSV_HEADERS.join(', ')}`,
      ],
    };
  }

  if (parsed.length === 1) {
    return {
      validRows: [],
      rows: [],
      headerErrors: ['CSV contains headers only and no medicine rows.'],
    };
  }

  const seenSkusInFile = new Set<string>();
  const rows: CsvImportRow[] = [];
  const validRows: MedicineFormInput[] = [];

  for (let i = 1; i < parsed.length; i++) {
    const cells = parsed[i];
    if (!cells) continue;
    const raw: Record<string, string> = {};
    rawHeaders.forEach((header, idx) => {
      raw[header] = cells[idx] ?? '';
    });

    const errors: string[] = [];
    const name = (raw.name || '').trim();
    const genericName = (raw.generic_name || '').trim();
    const categoryRaw = (raw.category || '').trim();
    const sku = (raw.sku || '').trim();
    const batchNumber = (raw.batch_number || '').trim();
    const expiryDate = (raw.expiry_date || '').trim();
    const priceNum = Number(raw.price);
    const stockNum = Number(raw.stock);
    const thresholdRaw = raw.low_stock_threshold;
    const lowStockThreshold =
      thresholdRaw !== undefined && thresholdRaw !== ''
        ? Number(thresholdRaw)
        : defaultLowStockThreshold;

    if (!name || name.length > 150) {
      errors.push('Brand name is required (max 150 chars).');
    }
    if (!genericName || genericName.length > 150) {
      errors.push('Generic formula is required (max 150 chars).');
    }
    if (!categoryRaw) {
      errors.push('Category is required.');
    }
    if (!sku || sku.length > 64) {
      errors.push('SKU / Barcode is required (max 64 chars).');
    } else {
      const normalizedSku = sku.toLowerCase();
      if (existingSkus.has(normalizedSku)) {
        errors.push(`SKU "${sku}" already exists in inventory.`);
      } else if (seenSkusInFile.has(normalizedSku)) {
        errors.push(`Duplicate SKU "${sku}" inside CSV.`);
      }
      seenSkusInFile.add(normalizedSku);
    }

    if (!Number.isFinite(priceNum) || priceNum < 0) {
      errors.push('Price must be a valid non-negative number.');
    }
    if (!Number.isInteger(stockNum) || stockNum < 0) {
      errors.push('Stock must be a non-negative whole integer.');
    }
    if (!Number.isInteger(lowStockThreshold) || lowStockThreshold < 0) {
      errors.push('Low stock threshold must be a non-negative integer.');
    }
    if (!isValidIsoDate(expiryDate)) {
      errors.push('Expiry date must be valid YYYY-MM-DD format.');
    }

    if (errors.length === 0) {
      const validItem: MedicineFormInput = {
        name,
        genericName,
        category: normalizeCategory(categoryRaw),
        sku,
        batchNumber,
        expiryDate,
        price: Math.round(priceNum * 100) / 100,
        stock: stockNum,
        lowStockThreshold,
      };
      validRows.push(validItem);
      rows.push({
        rowNumber: i + 1,
        data: validItem,
        errors: [],
        raw,
      });
    } else {
      rows.push({
        rowNumber: i + 1,
        data: null,
        errors,
        raw,
      });
    }
  }

  return { validRows, rows, headerErrors: [] };
}

export function generateSampleCsv(): string {
  const futureYear = new Date().getFullYear() + 1;
  return [
    'name,generic_name,category,sku,batch_number,price,stock,expiry_date,low_stock_threshold',
    `"Panadol Extra 500mg","Paracetamol + Caffeine",Tablets,PK-PAN-502,BT-2026-A,45,120,${futureYear}-09-30,15`,
    `"Amoxil 500mg Caps","Amoxicillin",Capsules,PK-AMX-500,BT-2026-B,320,48,${futureYear}-05-15,10`,
    `"Rigix 10mg","Cetirizine Dihydrochloride",Tablets,PK-RGX-010,BT-2026-C,185,60,${futureYear}-11-20,10`,
    `"Hydryllin Syrup 120ml","Aminophylline + Diphenhydramine",Syrups,PK-HYD-120,BT-2026-D,190,22,${futureYear}-03-10,8`,
  ].join('\n');
}
