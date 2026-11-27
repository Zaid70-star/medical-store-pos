export type MedicineCategory =
  | 'Tablets'
  | 'Syrups'
  | 'Injections'
  | 'Drops'
  | 'Inhalers'
  | 'Surgical'
  | 'Capsules'
  | 'Creams'
  | 'Other';

export const MEDICINE_CATEGORIES: MedicineCategory[] = [
  'Tablets',
  'Syrups',
  'Injections',
  'Drops',
  'Inhalers',
  'Surgical',
  'Capsules',
  'Creams',
  'Other',
];

export type ExpiryStatus = 'expired' | 'near_expiry' | 'safe';

export interface ExpiryInfo {
  status: ExpiryStatus;
  daysRemaining: number;
  label: string;
}

export interface Medicine {
  id: string;
  ownerId: string;
  name: string;
  genericName: string;
  category: MedicineCategory;
  sku: string;
  batchNumber: string;
  expiryDate: string; // YYYY-MM-DD
  price: number;
  stock: number;
  lowStockThreshold: number;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export interface MedicineFormInput {
  name: string;
  genericName: string;
  category: MedicineCategory;
  sku: string;
  batchNumber: string;
  expiryDate: string;
  price: number;
  stock: number;
  lowStockThreshold: number;
}

export type PaymentMethod = 'Cash' | 'Debit/Credit Card' | 'EasyPaisa / JazzCash';
export type DiscountType = 'percent' | 'fixed';

export interface CartItem {
  medicine: Medicine;
  quantity: number;
}

export interface SaleItem {
  id: string;
  ownerId: string;
  saleId: string;
  medicineId: string;
  medicineName: string;
  genericName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface Sale {
  id: string;
  ownerId: string;
  invoiceNumber: string;
  customerName: string;
  customerPhone: string;
  subtotal: number;
  discountType: DiscountType;
  discountValue: number;
  discountAmount: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  itemCount: number;
  createdAt: Date | null;
}

export interface SaleWithItems extends Sale {
  items: SaleItem[];
}

export interface StoreSettings {
  ownerId: string;
  pharmacyName: string;
  tagline: string;
  licenseNumber: string;
  phone: string;
  address: string;
  receiptFooter: string;
  receiptWidth: '80mm' | '58mm';
  defaultLowStockThreshold: number;
  blockExpiredSales: boolean;
  updatedAt?: Date | null;
}

export interface CsvImportRow {
  rowNumber: number;
  data: MedicineFormInput | null;
  errors: string[];
  raw: Record<string, string>;
}

export interface CsvValidationResult {
  validRows: MedicineFormInput[];
  rows: CsvImportRow[];
  headerErrors: string[];
}

export type AppTab = 'pos' | 'inventory' | 'sales' | 'settings';
