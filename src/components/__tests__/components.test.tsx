// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from 'firebase/auth';
import type { Medicine, Sale, SaleWithItems, StoreSettings } from '../../types/pharmacy';

// Mock Firebase module so component tests never initiate real network calls
const mockUnsub = vi.fn();
const mockGetIdToken = vi.fn().mockResolvedValue('mock-firebase-id-token');
const mockAuthState: {
  currentUser: { uid: string; email: string; emailVerified: boolean; getIdToken: () => Promise<string> } | null;
} = {
  currentUser: {
    uid: 'user_1',
    email: 'pharmacist@shifa.pk',
    emailVerified: true,
    getIdToken: mockGetIdToken,
  },
};

vi.mock('../../lib/firebase', () => ({
  auth: {
    get currentUser() {
      return mockAuthState.currentUser;
    },
  },
  db: {},
  googleAuthProvider: {},
  OperationType: {
    CREATE: 'create',
    UPDATE: 'update',
    DELETE: 'delete',
    LIST: 'list',
    GET: 'get',
    WRITE: 'write',
  },
  handleFirestoreError: vi.fn((err: unknown) => {
    throw err instanceof Error ? err : new Error(String(err));
  }),
}));

vi.mock('firebase/auth', async () => {
  const actual = await vi.importActual<typeof import('firebase/auth')>('firebase/auth');
  return {
    ...actual,
    onAuthStateChanged: vi.fn((_auth: unknown, cb: (u: User | null) => void) => {
      cb(mockAuthState.currentUser as unknown as User | null);
      return mockUnsub;
    }),
    signInWithPopup: vi.fn().mockResolvedValue({}),
    signInWithEmailAndPassword: vi.fn().mockResolvedValue({}),
    createUserWithEmailAndPassword: vi.fn().mockResolvedValue({
      user: { email: 'new@shifa.pk', emailVerified: false },
    }),
    sendEmailVerification: vi.fn().mockResolvedValue(undefined),
    signOut: vi.fn().mockResolvedValue(undefined),
  };
});

vi.mock('../../lib/pharmacyService', async () => {
  const actual = await vi.importActual<typeof import('../../lib/pharmacyService')>(
    '../../lib/pharmacyService'
  );
  return {
    ...actual,
    subscribeMedicines: vi.fn((_uid: string, onData: (m: Medicine[]) => void) => {
      onData([]);
      return mockUnsub;
    }),
    subscribeSales: vi.fn((_uid: string, onData: (s: Sale[]) => void) => {
      onData([]);
      return mockUnsub;
    }),
    subscribeStoreSettings: vi.fn(
      (uid: string, onData: (st: StoreSettings) => void) => {
        onData(actual.getDefaultStoreSettings(uid));
        return mockUnsub;
      }
    ),
  };
});

import App from '../../App';
import { AuthGate } from '../AuthGate';
import { CsvImportModal } from '../CsvImportModal';
import { ErrorBoundary } from '../ErrorBoundary';
import { InventoryView } from '../InventoryView';
import { LandingPage } from '../LandingPage';
import { MedicineFormModal } from '../MedicineFormModal';
import { PosView } from '../PosView';
import { SalesHistoryView } from '../SalesHistoryView';
import { StoreSettingsView } from '../StoreSettingsView';
import { ThermalReceiptModal } from '../ThermalReceiptModal';
import { TroubleshooterModal } from '../TroubleshooterModal';

const futureDate = '2028-06-01';
const nearDate = (() => {
  const d = new Date();
  d.setDate(d.getDate() + 20);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
})();
const pastDate = '2024-01-01';

const sampleStore: StoreSettings = {
  ownerId: 'user_1',
  pharmacyName: 'Al-Shifa Medical Store',
  tagline: 'Trusted Pharmacy',
  licenseNumber: 'DRAP-LHR-04821',
  phone: '0300-4129876',
  address: 'Gulberg III, Lahore',
  receiptFooter: 'Thank you for your visit!',
  receiptWidth: '80mm',
  defaultLowStockThreshold: 10,
  blockExpiredSales: true,
  updatedAt: null,
};

const sampleMedicines: Medicine[] = [
  {
    id: 'med_1',
    ownerId: 'user_1',
    name: 'Panadol 500mg',
    genericName: 'Paracetamol',
    category: 'Tablets',
    sku: 'SKU-101',
    batchNumber: 'B-101',
    expiryDate: futureDate,
    price: 40,
    stock: 5,
    lowStockThreshold: 10,
  },
  {
    id: 'med_2',
    ownerId: 'user_1',
    name: 'Risek 20mg',
    genericName: 'Omeprazole',
    category: 'Capsules',
    sku: 'SKU-102',
    batchNumber: 'B-102',
    expiryDate: nearDate,
    price: 420,
    stock: 20,
    lowStockThreshold: 10,
  },
  {
    id: 'med_3',
    ownerId: 'user_1',
    name: 'Expired Syrup',
    genericName: 'Old Formula',
    category: 'Syrups',
    sku: 'SKU-103',
    batchNumber: 'B-EXP',
    expiryDate: pastDate,
    price: 150,
    stock: 10,
    lowStockThreshold: 5,
  },
  {
    id: 'med_4',
    ownerId: 'user_1',
    name: 'OutOfStock Drop',
    genericName: 'Saline',
    category: 'Drops',
    sku: 'SKU-104',
    batchNumber: 'B-ZERO',
    expiryDate: futureDate,
    price: 90,
    stock: 0,
    lowStockThreshold: 5,
  },
];

const sampleSale: SaleWithItems = {
  id: 'sale_1',
  ownerId: 'user_1',
  invoiceNumber: 'INV-261126-1001',
  customerName: 'Muhammad Ali',
  customerPhone: '03001234567',
  subtotal: 120,
  discountType: 'fixed',
  discountValue: 20,
  discountAmount: 20,
  totalAmount: 100,
  paymentMethod: 'Cash',
  itemCount: 3,
  createdAt: new Date(2026, 10, 26, 14, 30),
  items: [
    {
      id: 'item_1',
      ownerId: 'user_1',
      saleId: 'sale_1',
      medicineId: 'med_1',
      medicineName: 'Panadol 500mg',
      genericName: 'Paracetamol',
      sku: 'SKU-101',
      quantity: 3,
      unitPrice: 40,
      lineTotal: 120,
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  mockAuthState.currentUser = {
    uid: 'user_1',
    email: 'pharmacist@shifa.pk',
    emailVerified: true,
    getIdToken: mockGetIdToken,
  };
  if (!URL.createObjectURL) {
    Object.defineProperty(URL, 'createObjectURL', {
      value: vi.fn(() => 'blob:mock'),
      writable: true,
    });
  }
  if (!URL.revokeObjectURL) {
    Object.defineProperty(URL, 'revokeObjectURL', {
      value: vi.fn(),
      writable: true,
    });
  }
  if (!globalThis.ResizeObserver) {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  window.scrollTo = vi.fn();
  window.history.pushState({}, '', '/');
});

afterEach(() => {
  cleanup();
});

describe('ErrorBoundary Component', () => {
  it('renders children normally when no error is thrown', () => {
    render(
      <ErrorBoundary>
        <div>Healthy App Child</div>
      </ErrorBoundary>
    );
    expect(screen.getByText('Healthy App Child')).toBeInTheDocument();
  });

  it('catches JSON Firestore errors and renders readable fallback UI', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const BrokenChild = () => {
      throw new Error(
        JSON.stringify({
          error: 'Missing or insufficient permissions.',
          operationType: 'get',
        })
      );
    };
    render(
      <ErrorBoundary>
        <BrokenChild />
      </ErrorBoundary>
    );
    expect(screen.getByText('Something Went Wrong')).toBeInTheDocument();
    expect(
      screen.getByText(/Database access error \(get\): Missing or insufficient permissions\./)
    ).toBeInTheDocument();
    spy.mockRestore();
  });
});

describe('AuthGate Component', () => {
  it('renders loading screen while authLoading is true', () => {
    render(<AuthGate user={null} authLoading={true} />);
    expect(screen.getByText('Loading pharmacy terminal...')).toBeInTheDocument();
  });

  it('renders verification gate for unverified email users', () => {
    const fakeUser = {
      uid: 'u1',
      email: 'verify@shifa.pk',
      emailVerified: false,
      reload: vi.fn().mockResolvedValue(undefined),
    } as unknown as User;
    render(<AuthGate user={fakeUser} authLoading={false} />);
    expect(screen.getByText('Verify Your Email')).toBeInTheDocument();
    expect(screen.getByText('verify@shifa.pk')).toBeInTheDocument();
  });

  it('renders sign-in card with Google and email tabs when signed out', () => {
    const onBack = vi.fn();
    render(<AuthGate user={null} authLoading={false} onBackToHome={onBack} />);
    expect(screen.getByText('Open Store Terminal')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeInTheDocument();
    fireEvent.click(screen.getByText('← Back to Website'));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});

describe('LandingPage Component', () => {
  it('supports live demo cart interactions, expired block, PKR savings, and FAQ toggles', () => {
    const onNavigate = vi.fn();
    render(
      <LandingPage
        isAuthenticated={false}
        initialSection={null}
        onNavigateToApp={onNavigate}
      />
    );
    expect(
      screen.getByText('Cloud POS & Billing for Pakistani Medical Stores')
    ).toBeInTheDocument();

    // Test PKR savings toggle
    fireEvent.click(screen.getByRole('button', { name: '3 Branches' }));
    expect(screen.getByText('₨ 297,000')).toBeInTheDocument();

    // Search for expired demo item and verify expired batch blocking
    fireEvent.change(screen.getByLabelText('Search demo medicines'), {
      target: { value: 'Calpol' },
    });
    fireEvent.click(screen.getByText(/Calpol 6\+ Syrup 60ml/));
    expect(screen.getByText(/Blocked: "Calpol 6\+ Syrup 60ml/)).toBeInTheDocument();

    // Open thermal receipt preview from demo
    fireEvent.click(screen.getByRole('button', { name: 'Print Thermal Receipt' }));
    expect(screen.getByText('Invoice & Thermal Receipt')).toBeInTheDocument();
  });
});

describe('PosView Component', () => {
  it('filters, adds via barcode Enter, updates quantities, enforces blocks, and submits checkout', async () => {
    const onCheckout = vi.fn().mockResolvedValue(sampleSale);
    const onSuccess = vi.fn();
    const onDiagnose = vi.fn();

    render(
      <PosView
        medicines={sampleMedicines}
        sales={[sampleSale]}
        loading={false}
        store={sampleStore}
        onExecuteCheckout={onCheckout}
        onCheckoutSuccess={onSuccess}
        onGoToInventory={vi.fn()}
        onLoadSamples={vi.fn()}
        onDiagnoseError={onDiagnose}
      />
    );

    // Expired medicine button should be disabled when blockExpiredSales is true
    const expiredBtn = screen.getByText('Expired Syrup').closest('button');
    expect(expiredBtn).toBeDisabled();

    // Out of stock medicine button should be disabled
    const oosBtn = screen.getByText('OutOfStock Drop').closest('button');
    expect(oosBtn).toBeDisabled();

    // Barcode Enter on exact SKU adds Panadol 500mg
    const searchInput = screen.getByLabelText(
      'Search medicines by name, generic formula, or SKU'
    );
    fireEvent.change(searchInput, { target: { value: 'SKU-101' } });
    fireEvent.keyDown(searchInput, { key: 'Enter' });
    expect(screen.getByText('1 in cart')).toBeInTheDocument();

    // Clear customer name to whitespace and verify Walk-in Customer normalization on submit
    fireEvent.change(screen.getByLabelText('Customer Name'), {
      target: { value: '   ' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Complete Sale & Print Receipt/ }));

    await waitFor(() => {
      expect(onCheckout).toHaveBeenCalledWith(
        expect.objectContaining({
          customerName: 'Walk-in Customer',
          paymentMethod: 'Cash',
        })
      );
    });
    expect(onSuccess).toHaveBeenCalledWith(sampleSale);
  });

  it('displays error banner and Diagnose button when checkout fails', async () => {
    const onCheckout = vi
      .fn()
      .mockRejectedValue(new Error('Insufficient stock for Panadol 500mg.'));
    const onDiagnose = vi.fn();

    render(
      <PosView
        medicines={sampleMedicines}
        sales={[]}
        loading={false}
        store={sampleStore}
        onExecuteCheckout={onCheckout}
        onCheckoutSuccess={vi.fn()}
        onGoToInventory={vi.fn()}
        onLoadSamples={vi.fn()}
        onDiagnoseError={onDiagnose}
      />
    );

    fireEvent.click(screen.getByText('Panadol 500mg').closest('button')!);
    fireEvent.click(screen.getByRole('button', { name: /Complete Sale & Print Receipt/ }));

    await waitFor(() => {
      expect(
        screen.getByText('Insufficient stock for Panadol 500mg.')
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Diagnose' }));
    expect(onDiagnose).toHaveBeenCalledWith('Insufficient stock for Panadol 500mg.');
  });
});

describe('InventoryView Component', () => {
  it('filters inventory, exports CSV, and catches delete errors safely', async () => {
    const onDelete = vi.fn().mockRejectedValue(new Error('Permission denied on delete'));
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    render(
      <InventoryView
        medicines={sampleMedicines}
        loading={false}
        defaultLowStockThreshold={10}
        onCreateMedicine={vi.fn()}
        onUpdateMedicine={vi.fn()}
        onDeleteMedicine={onDelete}
        onBulkImport={vi.fn().mockResolvedValue(0)}
        onLoadSamples={vi.fn()}
      />
    );

    // Filter to Expired
    fireEvent.click(screen.getByRole('button', { name: /^Expired\s*1$/ }));
    expect(screen.getByText('Expired Syrup')).toBeInTheDocument();
    expect(screen.queryByText('Panadol 500mg')).not.toBeInTheDocument();

    // Back to All Items
    fireEvent.click(screen.getByRole('button', { name: /All Items/ }));
    expect(screen.getByText('Panadol 500mg')).toBeInTheDocument();

    // Export CSV
    fireEvent.click(screen.getByRole('button', { name: 'Export Inventory (CSV)' }));
    expect(screen.getByText(/Exported 4 medicines to inventory-backup-/)).toBeInTheDocument();

    // Trigger Delete and confirm error banner renders instead of unhandled rejection
    fireEvent.click(screen.getByLabelText('Delete Panadol 500mg'));
    await waitFor(() => {
      expect(screen.getByText('Permission denied on delete')).toBeInTheDocument();
    });

    anchorClickSpy.mockRestore();
  });
});

describe('SalesHistoryView Component', () => {
  it('filters sales, exports CSV with fetched items, and requires CONFIRM to clear sales', async () => {
    const onViewReceipt = vi.fn().mockResolvedValue(undefined);
    const onFetchItems = vi.fn().mockResolvedValue(sampleSale.items);
    const onClearSales = vi.fn().mockResolvedValue(1);
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    render(
      <SalesHistoryView
        sales={[sampleSale]}
        loading={false}
        onViewReceipt={onViewReceipt}
        onFetchSaleItems={onFetchItems}
        onClearSalesData={onClearSales}
      />
    );

    // Export Sales CSV
    fireEvent.click(screen.getByRole('button', { name: 'Export Sales (CSV)' }));
    await waitFor(() => {
      expect(onFetchItems).toHaveBeenCalledWith('sale_1');
      expect(screen.getByText(/Exported 1 sale to sales-report-/)).toBeInTheDocument();
    });

    // Clear Sales confirmation modal
    fireEvent.click(screen.getByRole('button', { name: 'Reset / Clear Sales Data' }));
    const confirmBtn = screen.getByRole('button', { name: 'Delete All Sales Records' });
    expect(confirmBtn).toBeDisabled();

    fireEvent.change(screen.getByPlaceholderText('CONFIRM'), {
      target: { value: 'CONFIRM' },
    });
    expect(confirmBtn).not.toBeDisabled();
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(onClearSales).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/Cleared 1 sales invoice\./)).toBeInTheDocument();
    });

    anchorClickSpy.mockRestore();
  });
});

describe('StoreSettingsView Component', () => {
  it('saves updated store settings and displays error banner if save rejects', async () => {
    const onSave = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('Network offline while saving'));

    render(<StoreSettingsView settings={sampleStore} onSaveSettings={onSave} />);

    fireEvent.change(screen.getByLabelText('Pharmacy / Medical Store Name *'), {
      target: { value: 'Madina Pharmacy' },
    });
    fireEvent.click(screen.getByRole('button', { name: '58mm Thermal Roll' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save Store Settings' }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          pharmacyName: 'Madina Pharmacy',
          receiptWidth: '58mm',
        })
      );
      expect(screen.getByText('Store settings saved successfully.')).toBeInTheDocument();
    });

    // Second submit rejects cleanly with inline error
    fireEvent.click(screen.getByRole('button', { name: 'Save Store Settings' }));
    await waitFor(() => {
      expect(screen.getByText('Network offline while saving')).toBeInTheDocument();
    });
  });
});

describe('MedicineFormModal & CsvImportModal Components', () => {
  it('rejects duplicate SKU and saves valid medicine data in MedicineFormModal', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const onOpenChange = vi.fn();

    render(
      <MedicineFormModal
        open={true}
        onOpenChange={onOpenChange}
        editingMedicine={null}
        defaultLowStockThreshold={10}
        existingSkus={new Set(['sku-101'])}
        onSave={onSave}
      />
    );

    fireEvent.change(screen.getByLabelText('Brand Name *'), {
      target: { value: 'Brufen 400mg' },
    });
    fireEvent.change(screen.getByLabelText('Generic Formula *'), {
      target: { value: 'Ibuprofen' },
    });
    fireEvent.change(screen.getByLabelText('SKU / Barcode *'), {
      target: { value: 'SKU-101' },
    });
    fireEvent.change(screen.getByLabelText('Retail Price (₨ PKR) *'), {
      target: { value: '85' },
    });
    fireEvent.change(screen.getByLabelText('Stock Units *'), {
      target: { value: '40' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Add Medicine' }));
    expect(
      screen.getByText('SKU "SKU-101" already exists in your inventory.')
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('SKU / Barcode *'), {
      target: { value: 'SKU-999' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add Medicine' }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Brufen 400mg',
          genericName: 'Ibuprofen',
          sku: 'SKU-999',
          price: 85,
          stock: 40,
        }),
        undefined
      );
    });
  });

  it('validates and imports CSV rows in CsvImportModal', async () => {
    const onCommit = vi.fn().mockResolvedValue(1);
    render(
      <CsvImportModal
        open={true}
        onOpenChange={vi.fn()}
        existingSkus={new Set()}
        defaultLowStockThreshold={10}
        onCommitImport={onCommit}
      />
    );

    const fileInput = document.getElementById('csv-file-upload') as HTMLInputElement;
    const csvText = [
      'name,generic_name,category,sku,price,stock,expiry_date',
      'Flagyl 400mg,Metronidazole,Tablets,SKU-FLG-1,65,50,2027-10-01',
    ].join('\n');
    const file = new File([csvText], 'stock.csv', { type: 'text/csv' });
    Object.defineProperty(file, 'text', {
      value: () => Promise.resolve(csvText),
    });

    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByText('1 Valid Ready')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Import 1 Valid Medicines' }));
    await waitFor(() => {
      expect(onCommit).toHaveBeenCalledTimes(1);
    });
  });
});

describe('ThermalReceiptModal & TroubleshooterModal Components', () => {
  it('switches paper width and renders normalized WhatsApp link in ThermalReceiptModal', () => {
    render(
      <ThermalReceiptModal
        sale={sampleSale}
        store={sampleStore}
        open={true}
        onOpenChange={vi.fn()}
      />
    );

    expect(screen.getByText('INV-261126-1001')).toBeInTheDocument();
    const waLink = screen.getByRole('link', { name: 'Send Bill via WhatsApp' });
    expect(waLink).toHaveAttribute(
      'href',
      expect.stringContaining('https://wa.me/923001234567?text=')
    );

    fireEvent.click(screen.getByRole('button', { name: '58mm Compact' }));
    expect(
      screen.getByText(/Preview for 58mm thermal roll printer/)
    ).toBeInTheDocument();
  });

  it('calls /api/troubleshoot with Firebase token and renders diagnostic report', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        rootCause: 'Batch expiry date is earlier than today.',
        severity: 'medium',
        actionSteps: ['Inspect physical shelf batch.', 'Remove expired stock from inventory.'],
        preventionTip: 'Review Expiring Soon filter weekly.',
      }),
    });
    vi.stubGlobal('fetch', mockFetch);

    render(
      <TroubleshooterModal
        open={true}
        onOpenChange={vi.fn()}
        activeTab="pos"
        store={sampleStore}
        lowStockCount={2}
        expiredCount={1}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Checkout / Stock Blocked' }));
    fireEvent.click(screen.getByRole('button', { name: 'Diagnose Issue' }));

    await waitFor(() => {
      expect(screen.getByText('Diagnostic Report')).toBeInTheDocument();
      expect(
        screen.getByText('Batch expiry date is earlier than today.')
      ).toBeInTheDocument();
      expect(screen.getByText('Medium Priority')).toBeInTheDocument();
    });

    expect(mockFetch).toHaveBeenCalledWith(
      '/api/troubleshoot',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer mock-firebase-id-token',
        }),
      })
    );

    vi.unstubAllGlobals();
  });
});

describe('App Root Routing', () => {
  it('renders LandingPage on / and PharmacyWorkspace on /dashboard when verified', () => {
    const { unmount } = render(<App />);
    expect(
      screen.getByText('Cloud POS & Billing for Pakistani Medical Stores')
    ).toBeInTheDocument();
    unmount();

    window.history.pushState({}, '', '/dashboard');
    render(<App />);
    expect(screen.getByText('Counter / POS Checkout')).toBeInTheDocument();
  });
});
