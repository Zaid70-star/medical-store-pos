import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { getSamplePakistaniMedicines } from '../data/sampleMedicines';
import {
  MEDICINE_CATEGORIES,
  type CartItem,
  type DiscountType,
  type Medicine,
  type MedicineCategory,
  type MedicineFormInput,
  type PaymentMethod,
  type Sale,
  type SaleItem,
  type SaleWithItems,
  type StoreSettings,
} from '../types/pharmacy';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  calculateCartTotals,
  generateDocId,
  generateInvoiceNumber,
  normalizeCustomerName,
  validateCheckoutStockAndExpiry,
} from './utils';

function clampNumber(value: unknown, min: number, max: number, integer = false): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  const bounded = Math.min(max, Math.max(min, n));
  return integer ? Math.floor(bounded) : Math.round(bounded * 100) / 100;
}

function normalizeCategoryValue(raw: unknown): MedicineCategory {
  return MEDICINE_CATEGORIES.includes(raw as MedicineCategory)
    ? (raw as MedicineCategory)
    : 'Other';
}

function normalizePaymentMethod(raw: unknown): PaymentMethod {
  if (raw === 'Debit/Credit Card' || raw === 'EasyPaisa / JazzCash') {
    return raw;
  }
  return 'Cash';
}

export function getDefaultStoreSettings(ownerId: string): StoreSettings {
  return {
    ownerId,
    pharmacyName: 'Al-Shifa Medical Store',
    tagline: 'Trusted Pharmacy & Surgical Supplies',
    licenseNumber: 'DRAP-LHR-04821',
    phone: '0300-4129876',
    address: 'Main Boulevard, Gulberg III, Lahore',
    receiptFooter:
      'Thank you for your visit! Medicines once sold cannot be returned without receipt.',
    receiptWidth: '80mm',
    defaultLowStockThreshold: 10,
    blockExpiredSales: true,
    updatedAt: null,
  };
}

function toDateOrNull(value: unknown): Date | null {
  if (value instanceof Timestamp) {
    return value.toDate();
  }
  if (value && typeof (value as { toDate?: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate();
  }
  return null;
}

export function subscribeMedicines(
  ownerId: string,
  onData: (medicines: Medicine[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = 'medicines';
  const q = query(collection(db, path), where('ownerId', '==', ownerId));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: Medicine[] = snapshot.docs.map((snap) => {
        const d = snap.data();
        return {
          id: snap.id,
          ownerId: String(d.ownerId ?? ''),
          name: String(d.name ?? ''),
          genericName: String(d.genericName ?? ''),
          category: normalizeCategoryValue(d.category),
          sku: String(d.sku ?? ''),
          batchNumber: String(d.batchNumber ?? ''),
          expiryDate: String(d.expiryDate ?? ''),
          price: clampNumber(d.price, 0, 10000000),
          stock: clampNumber(d.stock, 0, 10000000, true),
          lowStockThreshold: clampNumber(d.lowStockThreshold ?? 10, 0, 100000, true),
          createdAt: toDateOrNull(d.createdAt),
          updatedAt: toDateOrNull(d.updatedAt),
        };
      });
      list.sort((a, b) => a.name.localeCompare(b.name));
      onData(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createMedicine(
  ownerId: string,
  input: MedicineFormInput
): Promise<string> {
  const id = generateDocId('med');
  const path = `medicines/${id}`;
  try {
    await setDoc(doc(db, 'medicines', id), {
      ownerId,
      name: input.name.trim().slice(0, 150),
      genericName: input.genericName.trim().slice(0, 150),
      category: normalizeCategoryValue(input.category),
      sku: input.sku.trim().slice(0, 64),
      batchNumber: input.batchNumber.trim().slice(0, 64),
      expiryDate: input.expiryDate.trim(),
      price: clampNumber(input.price, 0, 10000000),
      stock: clampNumber(input.stock, 0, 10000000, true),
      lowStockThreshold: clampNumber(input.lowStockThreshold, 0, 100000, true),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateMedicine(
  medicineId: string,
  input: MedicineFormInput
): Promise<void> {
  const path = `medicines/${medicineId}`;
  try {
    await updateDoc(doc(db, 'medicines', medicineId), {
      name: input.name.trim().slice(0, 150),
      genericName: input.genericName.trim().slice(0, 150),
      category: normalizeCategoryValue(input.category),
      sku: input.sku.trim().slice(0, 64),
      batchNumber: input.batchNumber.trim().slice(0, 64),
      expiryDate: input.expiryDate.trim(),
      price: clampNumber(input.price, 0, 10000000),
      stock: clampNumber(input.stock, 0, 10000000, true),
      lowStockThreshold: clampNumber(input.lowStockThreshold, 0, 100000, true),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteMedicine(medicineId: string): Promise<void> {
  const path = `medicines/${medicineId}`;
  try {
    await deleteDoc(doc(db, 'medicines', medicineId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function batchImportMedicines(
  ownerId: string,
  rows: MedicineFormInput[]
): Promise<number> {
  const chunkSize = 400;
  let imported = 0;
  try {
    for (let i = 0; i < rows.length; i += chunkSize) {
      const slice = rows.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const item of slice) {
        const id = generateDocId('med');
        batch.set(doc(db, 'medicines', id), {
          ownerId,
          name: item.name.trim().slice(0, 150),
          genericName: item.genericName.trim().slice(0, 150),
          category: normalizeCategoryValue(item.category),
          sku: item.sku.trim().slice(0, 64),
          batchNumber: item.batchNumber.trim().slice(0, 64),
          expiryDate: item.expiryDate.trim(),
          price: clampNumber(item.price, 0, 10000000),
          stock: clampNumber(item.stock, 0, 10000000, true),
          lowStockThreshold: clampNumber(item.lowStockThreshold, 0, 100000, true),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        imported++;
      }
      await batch.commit();
    }
    return imported;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'medicines');
  }
}

export async function seedSamplePakistaniMedicines(
  ownerId: string,
  existingSkus: Set<string>
): Promise<number> {
  const samples = getSamplePakistaniMedicines().filter(
    (s) => !existingSkus.has(s.sku.toLowerCase())
  );
  if (samples.length === 0) return 0;
  return batchImportMedicines(ownerId, samples);
}

export interface CheckoutPayload {
  customerName: string;
  customerPhone: string;
  cartItems: CartItem[];
  discountType: DiscountType;
  discountValue: number;
  paymentMethod: PaymentMethod;
  blockExpiredSales: boolean;
}

/**
 * Executes an atomic Firestore transaction:
 * 1. Reads and locks all referenced medicine documents.
 * 2. Validates ownership, expiry rules, and live stock availability.
 * 3. Decrements stock, creates the sale header, and creates all sale item subdocuments atomically.
 */
export async function executeAtomicCheckout(
  ownerId: string,
  payload: CheckoutPayload
): Promise<SaleWithItems> {
  if (payload.cartItems.length === 0) {
    throw new Error('Cart is empty. Add at least one medicine before checkout.');
  }

  const saleId = generateDocId('sale');
  const invoiceNumber = generateInvoiceNumber();
  const safeCustomerName = normalizeCustomerName(payload.customerName);
  const safeCustomerPhone = payload.customerPhone.trim().slice(0, 32);

  try {
    const result = await runTransaction(db, async (tx) => {
      // Phase 1: Perform ALL reads first (Firestore transaction requirement)
      const verifiedLines: Array<{
        medicineRef: ReturnType<typeof doc>;
        currentStock: number;
        nextStock: number;
        unitPrice: number;
        name: string;
        genericName: string;
        sku: string;
        quantity: number;
      }> = [];

      for (const cartItem of payload.cartItems) {
        if (cartItem.quantity <= 0 || !Number.isInteger(cartItem.quantity)) {
          throw new Error(`Invalid quantity for ${cartItem.medicine.name}.`);
        }
        const medRef = doc(db, 'medicines', cartItem.medicine.id);
        const medSnap = await tx.get(medRef);
        if (!medSnap.exists()) {
          throw new Error(
            `Medicine "${cartItem.medicine.name}" no longer exists in inventory.`
          );
        }
        const medData = medSnap.data();
        if (medData.ownerId !== ownerId) {
          throw new Error('Unauthorized inventory access.');
        }

        const expiryDate = String(medData.expiryDate ?? '');
        const currentStock = Number(medData.stock ?? 0);
        const medicineName = (
          String(medData.name ?? cartItem.medicine.name).trim() || 'Medicine'
        ).slice(0, 150);
        const nextStock = validateCheckoutStockAndExpiry({
          medicineName,
          currentStock,
          requestedQty: cartItem.quantity,
          expiryDate,
          blockExpiredSales: payload.blockExpiredSales,
        });

        verifiedLines.push({
          medicineRef: medRef,
          currentStock,
          nextStock,
          unitPrice: clampNumber(medData.price ?? cartItem.medicine.price, 0, 10000000),
          name: medicineName,
          genericName: (String(medData.genericName ?? '').trim() || 'General').slice(0, 150),
          sku: (String(medData.sku ?? '').trim() || medRef.id).slice(0, 64),
          quantity: cartItem.quantity,
        });
      }

      // Compute exact totals from live DB prices
      const liveCartForTotals: CartItem[] = verifiedLines.map((l) => ({
        medicine: {
          id: l.medicineRef.id,
          ownerId,
          name: l.name,
          genericName: l.genericName,
          category: 'Other',
          sku: l.sku,
          batchNumber: '',
          expiryDate: '',
          price: l.unitPrice,
          stock: l.currentStock,
          lowStockThreshold: 10,
        },
        quantity: l.quantity,
      }));

      const { subtotal, discountAmount, totalAmount, itemCount } =
        calculateCartTotals(
          liveCartForTotals,
          payload.discountType,
          payload.discountValue
        );

      // Phase 2: Perform ALL writes atomically
      for (const line of verifiedLines) {
        tx.update(line.medicineRef, {
          stock: line.nextStock,
          updatedAt: serverTimestamp(),
        });
      }

      const saleRef = doc(db, 'sales', saleId);
      tx.set(saleRef, {
        ownerId,
        invoiceNumber,
        customerName: safeCustomerName,
        customerPhone: safeCustomerPhone,
        subtotal,
        discountType: payload.discountType,
        discountValue: Math.max(0, Number(payload.discountValue) || 0),
        discountAmount,
        totalAmount,
        paymentMethod: payload.paymentMethod,
        itemCount,
        createdAt: serverTimestamp(),
      });

      const createdItems: SaleItem[] = [];
      for (const [i, line] of verifiedLines.entries()) {
        const itemId = generateDocId(`item${i}`);
        const lineTotal = Math.round(line.unitPrice * line.quantity * 100) / 100;
        const itemRef = doc(db, 'sales', saleId, 'items', itemId);
        const itemDoc: SaleItem = {
          id: itemId,
          ownerId,
          saleId,
          medicineId: line.medicineRef.id,
          medicineName: line.name,
          genericName: line.genericName,
          sku: line.sku,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          lineTotal,
        };
        tx.set(itemRef, {
          ownerId: itemDoc.ownerId,
          saleId: itemDoc.saleId,
          medicineId: itemDoc.medicineId,
          medicineName: itemDoc.medicineName,
          genericName: itemDoc.genericName,
          sku: itemDoc.sku,
          quantity: itemDoc.quantity,
          unitPrice: itemDoc.unitPrice,
          lineTotal: itemDoc.lineTotal,
        });
        createdItems.push(itemDoc);
      }

      return {
        id: saleId,
        ownerId,
        invoiceNumber,
        customerName: safeCustomerName,
        customerPhone: safeCustomerPhone,
        subtotal,
        discountType: payload.discountType,
        discountValue: Math.max(0, Number(payload.discountValue) || 0),
        discountAmount,
        totalAmount,
        paymentMethod: payload.paymentMethod,
        itemCount,
        createdAt: new Date(),
        items: createdItems,
      } satisfies SaleWithItems;
    });

    return result;
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.startsWith('Insufficient stock') ||
        err.message.startsWith('Blocked:') ||
        err.message.startsWith('Medicine') ||
        err.message.startsWith('Invalid quantity') ||
        err.message.startsWith('Unauthorized'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `sales/${saleId}`);
  }
}

export function subscribeSales(
  ownerId: string,
  onData: (sales: Sale[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = 'sales';
  const q = query(collection(db, path), where('ownerId', '==', ownerId));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: Sale[] = snapshot.docs.map((snap) => {
        const d = snap.data();
        return {
          id: snap.id,
          ownerId: String(d.ownerId ?? ''),
          invoiceNumber: String(d.invoiceNumber ?? ''),
          customerName: String(d.customerName ?? 'Walk-in Customer'),
          customerPhone: String(d.customerPhone ?? ''),
          subtotal: Number(d.subtotal ?? 0),
          discountType: d.discountType === 'percent' ? 'percent' : 'fixed',
          discountValue: Number(d.discountValue ?? 0),
          discountAmount: Number(d.discountAmount ?? 0),
          totalAmount: Number(d.totalAmount ?? 0),
          paymentMethod: normalizePaymentMethod(d.paymentMethod),
          itemCount: Number(d.itemCount ?? 0),
          createdAt: toDateOrNull(d.createdAt),
        };
      });
      list.sort((a, b) => {
        const ta = a.createdAt ? a.createdAt.getTime() : 0;
        const tb = b.createdAt ? b.createdAt.getTime() : 0;
        return tb - ta;
      });
      onData(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function fetchSaleItems(
  ownerId: string,
  saleId: string
): Promise<SaleItem[]> {
  const path = `sales/${saleId}/items`;
  try {
    const q = query(
      collection(db, 'sales', saleId, 'items'),
      where('ownerId', '==', ownerId)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: String(d.ownerId ?? ''),
        saleId: String(d.saleId ?? saleId),
        medicineId: String(d.medicineId ?? ''),
        medicineName: String(d.medicineName ?? ''),
        genericName: String(d.genericName ?? ''),
        sku: String(d.sku ?? ''),
        quantity: Number(d.quantity ?? 0),
        unitPrice: Number(d.unitPrice ?? 0),
        lineTotal: Number(d.lineTotal ?? 0),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

/**
 * Deletes all sales and sale_items for the current owner without touching medicines inventory.
 */
export async function clearAllSalesData(ownerId: string): Promise<number> {
  try {
    const salesQuery = query(
      collection(db, 'sales'),
      where('ownerId', '==', ownerId)
    );
    const salesSnap = await getDocs(salesQuery);
    if (salesSnap.empty) return 0;

    const refsToDelete: ReturnType<typeof doc>[] = [];

    for (const saleDoc of salesSnap.docs) {
      const itemsQuery = query(
        collection(db, 'sales', saleDoc.id, 'items'),
        where('ownerId', '==', ownerId)
      );
      const itemsSnap = await getDocs(itemsQuery);
      for (const itemDoc of itemsSnap.docs) {
        refsToDelete.push(itemDoc.ref);
      }
      refsToDelete.push(saleDoc.ref);
    }

    const chunkSize = 400;
    for (let i = 0; i < refsToDelete.length; i += chunkSize) {
      const batch = writeBatch(db);
      for (const ref of refsToDelete.slice(i, i + chunkSize)) {
        batch.delete(ref);
      }
      await batch.commit();
    }

    return salesSnap.size;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'sales');
  }
}

export function subscribeStoreSettings(
  ownerId: string,
  onData: (settings: StoreSettings) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `storeSettings/${ownerId}`;
  return onSnapshot(
    doc(db, 'storeSettings', ownerId),
    (snap) => {
      if (!snap.exists()) {
        onData(getDefaultStoreSettings(ownerId));
        return;
      }
      const d = snap.data();
      onData({
        ownerId: String(d.ownerId ?? ownerId),
        pharmacyName: String(d.pharmacyName ?? 'Al-Shifa Medical Store'),
        tagline: String(d.tagline ?? ''),
        licenseNumber: String(d.licenseNumber ?? ''),
        phone: String(d.phone ?? ''),
        address: String(d.address ?? ''),
        receiptFooter: String(d.receiptFooter ?? ''),
        receiptWidth: d.receiptWidth === '58mm' ? '58mm' : '80mm',
        defaultLowStockThreshold: Number(d.defaultLowStockThreshold ?? 10),
        blockExpiredSales: Boolean(d.blockExpiredSales ?? true),
        updatedAt: toDateOrNull(d.updatedAt),
      });
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function saveStoreSettings(
  ownerId: string,
  settings: Omit<StoreSettings, 'ownerId' | 'updatedAt'>
): Promise<void> {
  const path = `storeSettings/${ownerId}`;
  try {
    await setDoc(doc(db, 'storeSettings', ownerId), {
      ownerId,
      pharmacyName: settings.pharmacyName.trim().slice(0, 120) || 'Al-Shifa Medical Store',
      tagline: settings.tagline.trim().slice(0, 160),
      licenseNumber: settings.licenseNumber.trim().slice(0, 80),
      phone: settings.phone.trim().slice(0, 40),
      address: settings.address.trim().slice(0, 240),
      receiptFooter: settings.receiptFooter.trim().slice(0, 280),
      receiptWidth: settings.receiptWidth === '58mm' ? '58mm' : '80mm',
      defaultLowStockThreshold: Math.max(
        1,
        Math.min(1000, Math.floor(Number(settings.defaultLowStockThreshold) || 10))
      ),
      blockExpiredSales: Boolean(settings.blockExpiredSales),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}
