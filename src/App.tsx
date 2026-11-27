import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  ChevronLeft,
  ChevronRight,
  Globe,
  LogOut,
  Menu,
  Package,
  Pill,
  ReceiptText,
  Settings,
  ShoppingCart,
  Stethoscope,
  X,
} from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InventoryView } from './components/InventoryView';
import { LandingPage } from './components/LandingPage';
import { PosView } from './components/PosView';
import { SalesHistoryView } from './components/SalesHistoryView';
import { StoreSettingsView } from './components/StoreSettingsView';
import { ThermalReceiptModal } from './components/ThermalReceiptModal';
import { TroubleshooterModal } from './components/TroubleshooterModal';
import { Button } from './components/ui/button';
import { auth } from './lib/firebase';
import { getTodayISODate } from './lib/utils';
import {
  batchImportMedicines,
  clearAllSalesData,
  createMedicine,
  deleteMedicine,
  executeAtomicCheckout,
  fetchSaleItems,
  getDefaultStoreSettings,
  saveStoreSettings,
  seedSamplePakistaniMedicines,
  subscribeMedicines,
  subscribeSales,
  subscribeStoreSettings,
  updateMedicine,
} from './lib/pharmacyService';
import type {
  AppTab,
  CartItem,
  DiscountType,
  Medicine,
  MedicineFormInput,
  PaymentMethod,
  Sale,
  SaleWithItems,
  StoreSettings,
} from './types/pharmacy';

const NAV_ITEMS: Array<{
  id: AppTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'pos',
    label: 'Counter / POS Checkout',
    shortLabel: 'Live Counter',
    icon: ShoppingCart,
  },
  {
    id: 'inventory',
    label: 'Inventory & Stock',
    shortLabel: 'Inventory & Stock',
    icon: Package,
  },
  {
    id: 'sales',
    label: 'Sales History & Invoices',
    shortLabel: 'Sales History',
    icon: ReceiptText,
  },
  {
    id: 'settings',
    label: 'Store Settings',
    shortLabel: 'Store Settings',
    icon: Settings,
  },
];

function PharmacyWorkspace({
  user,
  onNavigateHome,
}: {
  user: User;
  onNavigateHome: () => void;
}) {
  const [activeTab, setActiveTab] = useState<AppTab>('pos');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [medicinesLoading, setMedicinesLoading] = useState(true);

  const [sales, setSales] = useState<Sale[]>([]);
  const [salesLoading, setSalesLoading] = useState(true);

  const [storeSettings, setStoreSettings] = useState<StoreSettings>(() =>
    getDefaultStoreSettings(user.uid)
  );

  const [activeReceipt, setActiveReceipt] = useState<SaleWithItems | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [troubleshooterOpen, setTroubleshooterOpen] = useState(false);
  const [troubleshooterIssue, setTroubleshooterIssue] = useState('');
  const [dataError, setDataError] = useState<string | null>(null);

  useEffect(() => {
    setMedicinesLoading(true);
    setSalesLoading(true);
    setDataError(null);

    const unsubMeds = subscribeMedicines(
      user.uid,
      (list) => {
        setMedicines(list);
        setMedicinesLoading(false);
      },
      (err) => {
        setDataError(err.message);
        setMedicinesLoading(false);
      }
    );

    const unsubSales = subscribeSales(
      user.uid,
      (list) => {
        setSales(list);
        setSalesLoading(false);
      },
      (err) => {
        setDataError(err.message);
        setSalesLoading(false);
      }
    );

    const unsubSettings = subscribeStoreSettings(
      user.uid,
      (settings) => {
        setStoreSettings(settings);
      },
      (err) => {
        setDataError(err.message);
      }
    );

    return () => {
      unsubMeds();
      unsubSales();
      unsubSettings();
    };
  }, [user.uid]);

  const existingSkus = useMemo(
    () => new Set(medicines.map((m) => m.sku.toLowerCase())),
    [medicines]
  );

  const diagnosticsCounts = useMemo(() => {
    const todayStr = getTodayISODate();
    let lowStockCount = 0;
    let expiredCount = 0;
    for (const m of medicines) {
      if (m.stock <= m.lowStockThreshold) lowStockCount++;
      if (m.expiryDate && m.expiryDate < todayStr) expiredCount++;
    }
    return { lowStockCount, expiredCount };
  }, [medicines]);

  const openTroubleshooter = (prefillIssue: string = '') => {
    setTroubleshooterIssue(prefillIssue);
    setTroubleshooterOpen(true);
  };

  const handleCheckout = async (params: {
    customerName: string;
    customerPhone: string;
    cartItems: CartItem[];
    discountType: DiscountType;
    discountValue: number;
    paymentMethod: PaymentMethod;
  }) => {
    return executeAtomicCheckout(user.uid, {
      ...params,
      blockExpiredSales: storeSettings.blockExpiredSales,
    });
  };

  const handleViewReceiptFromHistory = async (sale: Sale) => {
    const items = await fetchSaleItems(user.uid, sale.id);
    setActiveReceipt({ ...sale, items });
    setReceiptOpen(true);
  };

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];
  const handleSignOut = () => {
    void signOut(auth).catch((err) => {
      setDataError(err instanceof Error ? err.message : 'Sign out failed.');
    });
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col lg:flex-row">
      {/* Clean Deep Slate Left Sidebar */}
      <aside
        className={`no-print hidden lg:flex flex-col border-r border-slate-800 bg-[#0F172A] text-slate-100 shrink-0 transition-[width] duration-150 ${
          sidebarCollapsed ? 'w-[76px]' : 'w-[252px]'
        }`}
      >
        <div className="h-16 border-b border-slate-800 px-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 shrink-0 rounded-lg bg-[#059669] text-white flex items-center justify-center">
              <Pill className="h-5 w-5" />
            </div>
            {!sidebarCollapsed && (
              <span
                className="text-base font-bold tracking-tight text-white truncate"
                title={storeSettings.pharmacyName}
              >
                {storeSettings.pharmacyName || 'My Pharmacy'}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="h-8 w-8 shrink-0 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
          >
            {sidebarCollapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1" aria-label="Primary Navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                title={sidebarCollapsed ? item.label : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#059669] text-white shadow-xs'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!sidebarCollapsed && <span>{item.shortLabel}</span>}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800 space-y-2">
          {!sidebarCollapsed && (
            <div className="px-2 py-1 text-xs text-slate-400 truncate">
              {user.email}
            </div>
          )}
          <button
            type="button"
            onClick={handleSignOut}
            title="Sign Out"
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-700 bg-slate-800/60 text-xs font-medium text-slate-200 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            {!sidebarCollapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-64 bg-[#0F172A] text-white flex flex-col justify-between p-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-8 rounded-lg bg-[#059669] flex items-center justify-center">
                    <Pill className="h-4 w-4 text-white" />
                  </div>
                  <span className="font-bold text-base text-white truncate">
                    {storeSettings.pharmacyName || 'My Pharmacy'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="h-8 w-8 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white flex items-center justify-center"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav className="space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                        active
                          ? 'bg-[#059669] text-white'
                          : 'text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{item.shortLabel}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
            <Button
              type="button"
              variant="secondary"
              onClick={handleSignOut}
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </Button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean White Top Bar */}
        <header className="no-print h-16 border-b border-slate-200 bg-white px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden h-9 w-9 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 flex items-center justify-center"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 truncate">
              {activeNavMeta?.label ?? 'Counter / POS Checkout'}
            </h1>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden md:inline text-[13px] font-medium text-slate-500 truncate max-w-[220px]">
              {storeSettings.pharmacyName}
              {storeSettings.phone ? ` · ${storeSettings.phone}` : ''}
            </span>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => openTroubleshooter()}
              className="whitespace-nowrap"
            >
              <Stethoscope className="h-3.5 w-3.5 text-emerald-600" />
              <span className="hidden sm:inline">Troubleshooter</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={onNavigateHome}
            >
              <Globe className="h-3.5 w-3.5 text-slate-500" />
              <span className="hidden sm:inline">Public Site</span>
            </Button>
            {activeTab !== 'pos' && (
              <Button
                type="button"
                size="sm"
                onClick={() => setActiveTab('pos')}
              >
                <ShoppingCart className="h-3.5 w-3.5" />
                Live Counter
              </Button>
            )}
          </div>
        </header>

        <main className="no-print flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {dataError && (
            <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700 flex items-center justify-between gap-3">
              <span className="break-words">{dataError}</span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openTroubleshooter(dataError)}
                  className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1 font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                >
                  <Stethoscope className="h-3.5 w-3.5" />
                  Diagnose with AI
                </button>
                <button
                  type="button"
                  onClick={() => setDataError(null)}
                  className="font-semibold underline cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {activeTab === 'pos' && (
            <PosView
              medicines={medicines}
              sales={sales}
              loading={medicinesLoading}
              store={storeSettings}
              onExecuteCheckout={handleCheckout}
              onCheckoutSuccess={(completedSale) => {
                setActiveReceipt(completedSale);
                setReceiptOpen(true);
              }}
              onGoToInventory={() => setActiveTab('inventory')}
              onLoadSamples={async () => {
                await seedSamplePakistaniMedicines(user.uid, existingSkus);
              }}
              onDiagnoseError={(issue) => openTroubleshooter(issue)}
            />
          )}

          {activeTab === 'inventory' && (
            <InventoryView
              medicines={medicines}
              loading={medicinesLoading}
              defaultLowStockThreshold={storeSettings.defaultLowStockThreshold}
              onCreateMedicine={async (input: MedicineFormInput) => {
                await createMedicine(user.uid, input);
              }}
              onUpdateMedicine={async (id: string, input: MedicineFormInput) => {
                await updateMedicine(id, input);
              }}
              onDeleteMedicine={async (id: string) => {
                await deleteMedicine(id);
              }}
              onBulkImport={async (rows: MedicineFormInput[]) => {
                return batchImportMedicines(user.uid, rows);
              }}
              onLoadSamples={async () => {
                await seedSamplePakistaniMedicines(user.uid, existingSkus);
              }}
            />
          )}

          {activeTab === 'sales' && (
            <SalesHistoryView
              sales={sales}
              loading={salesLoading}
              onViewReceipt={handleViewReceiptFromHistory}
              onFetchSaleItems={(saleId) => fetchSaleItems(user.uid, saleId)}
              onClearSalesData={async () => clearAllSalesData(user.uid)}
            />
          )}

          {activeTab === 'settings' && (
            <StoreSettingsView
              settings={storeSettings}
              onSaveSettings={async (next) => {
                await saveStoreSettings(user.uid, next);
              }}
            />
          )}
        </main>
      </div>

      <ThermalReceiptModal
        sale={activeReceipt}
        store={storeSettings}
        open={receiptOpen}
        onOpenChange={setReceiptOpen}
      />

      <TroubleshooterModal
        open={troubleshooterOpen}
        onOpenChange={setTroubleshooterOpen}
        initialIssue={troubleshooterIssue}
        activeTab={activeTab}
        store={storeSettings}
        lowStockCount={diagnosticsCounts.lowStockCount}
        expiredCount={diagnosticsCounts.expiredCount}
      />
    </div>
  );
}

function isPrivateAppRoute(pathname: string): boolean {
  const normalized = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  return normalized === '/app' || normalized === '/dashboard';
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthLoading(false);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setPathname(window.location.pathname);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = (nextPath: string) => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
      setPathname(nextPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isAuthenticated = Boolean(!authLoading && user && user.emailVerified);
  const inAppRoute = isPrivateAppRoute(pathname);
  const normalizedPath = pathname.toLowerCase().replace(/\/+$/, '') || '/';

  return (
    <ErrorBoundary>
      {!inAppRoute ? (
        <LandingPage
          isAuthenticated={isAuthenticated}
          initialSection={normalizedPath === '/pricing' ? 'pricing' : null}
          onNavigateToApp={() => navigate('/dashboard')}
        />
      ) : authLoading || !user || !user.emailVerified ? (
        <AuthGate
          user={user}
          authLoading={authLoading}
          onBackToHome={() => navigate('/')}
        />
      ) : (
        <PharmacyWorkspace
          user={user}
          onNavigateHome={() => navigate('/')}
        />
      )}
    </ErrorBoundary>
  );
}
