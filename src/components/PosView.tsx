import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Banknote,
  CalendarClock,
  CreditCard,
  Minus,
  PackagePlus,
  Plus,
  Printer,
  Receipt,
  Search,
  ShoppingCart,
  Smartphone,
  Stethoscope,
  Trash2,
  TrendingUp,
  User,
} from 'lucide-react';
import {
  calculateCartTotals,
  formatPKR,
  getExpiryInfo,
  getTodayISODate,
  normalizeCustomerName,
} from '../lib/utils';
import {
  MEDICINE_CATEGORIES,
  type CartItem,
  type DiscountType,
  type Medicine,
  type PaymentMethod,
  type Sale,
  type SaleWithItems,
  type StoreSettings,
} from '../types/pharmacy';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';

interface PosViewProps {
  medicines: Medicine[];
  sales: Sale[];
  loading: boolean;
  store: StoreSettings;
  onExecuteCheckout: (params: {
    customerName: string;
    customerPhone: string;
    cartItems: CartItem[];
    discountType: DiscountType;
    discountValue: number;
    paymentMethod: PaymentMethod;
  }) => Promise<SaleWithItems>;
  onCheckoutSuccess: (sale: SaleWithItems) => void;
  onGoToInventory: () => void;
  onLoadSamples: () => Promise<void>;
  onDiagnoseError?: (issueText: string) => void;
}

const PAYMENT_METHODS: Array<{
  value: PaymentMethod;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: 'Cash', label: 'Cash', icon: Banknote },
  { value: 'Debit/Credit Card', label: 'Card', icon: CreditCard },
  { value: 'EasyPaisa / JazzCash', label: 'Mobile Wallet', icon: Smartphone },
];

export function PosView({
  medicines,
  sales,
  loading,
  store,
  onExecuteCheckout,
  onCheckoutSuccess,
  onGoToInventory,
  onLoadSamples,
  onDiagnoseError,
}: PosViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [customerName, setCustomerName] = useState('Walk-in Customer');
  const [customerPhone, setCustomerPhone] = useState('');
  const [discountType, setDiscountType] = useState<DiscountType>('fixed');
  const [discountValue, setDiscountValue] = useState<string>('0');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [checkingOut, setCheckingOut] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const metrics = useMemo(() => {
    const todayIso = getTodayISODate();
    let todaysSalesCount = 0;
    let todaysRevenue = 0;
    for (const s of sales) {
      if (s.createdAt && getTodayISODate(s.createdAt) === todayIso) {
        todaysSalesCount++;
        todaysRevenue += s.totalAmount;
      }
    }

    const lowStockCount = medicines.filter(
      (m) => m.stock <= m.lowStockThreshold
    ).length;

    const nearExpiryCount = medicines.filter(
      (m) => getExpiryInfo(m.expiryDate).status === 'near_expiry'
    ).length;

    return {
      todaysSalesCount,
      todaysRevenue,
      lowStockCount,
      nearExpiryCount,
    };
  }, [sales, medicines]);

  const filteredMedicines = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return medicines.filter((med) => {
      const matchesCategory =
        selectedCategory === 'All' || med.category === selectedCategory;
      if (!matchesCategory) return false;
      if (!q) return true;
      return (
        med.name.toLowerCase().includes(q) ||
        med.genericName.toLowerCase().includes(q) ||
        med.sku.toLowerCase().includes(q)
      );
    });
  }, [medicines, searchQuery, selectedCategory]);

  const numericDiscount = Math.max(0, Number(discountValue) || 0);
  const { subtotal, discountAmount, totalAmount, itemCount } = useMemo(
    () => calculateCartTotals(cart, discountType, numericDiscount),
    [cart, discountType, numericDiscount]
  );

  const addToCart = (med: Medicine) => {
    setFeedbackError(null);
    const expiryInfo = getExpiryInfo(med.expiryDate);

    if (store.blockExpiredSales && expiryInfo.status === 'expired') {
      setFeedbackError(
        `Blocked: "${med.name}" expired on ${med.expiryDate}. Remove expired batch or adjust Store Settings.`
      );
      return;
    }
    if (med.stock <= 0) {
      setFeedbackError(`"${med.name}" is currently out of stock.`);
      return;
    }

    const existing = cart.find((item) => item.medicine.id === med.id);
    if (existing) {
      if (existing.quantity >= med.stock) {
        setFeedbackError(
          `Maximum available stock reached for "${med.name}" (${med.stock} units).`
        );
        return;
      }
      setCart((prev) =>
        prev.map((item) =>
          item.medicine.id === med.id
            ? { ...item, medicine: med, quantity: item.quantity + 1 }
            : item
        )
      );
      return;
    }

    setCart((prev) => [...prev, { medicine: med, quantity: 1 }]);
  };

  const updateCartQty = (medicineId: string, nextQty: number) => {
    setFeedbackError(null);
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((item) => item.medicine.id !== medicineId));
      return;
    }

    const currentItem = cart.find((item) => item.medicine.id === medicineId);
    if (!currentItem) return;

    const liveMed =
      medicines.find((m) => m.id === medicineId) || currentItem.medicine;
    let clampedQty = nextQty;
    if (nextQty > liveMed.stock) {
      setFeedbackError(
        `Cannot exceed available stock for "${liveMed.name}" (${liveMed.stock} units).`
      );
      clampedQty = liveMed.stock;
    }

    setCart((prev) =>
      prev.map((item) =>
        item.medicine.id === medicineId
          ? { ...item, medicine: liveMed, quantity: clampedQty }
          : item
      )
    );
  };

  const handleBarcodeEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return;
    const exactSkuMatch = medicines.find((m) => m.sku.toLowerCase() === q);
    if (exactSkuMatch) {
      e.preventDefault();
      addToCart(exactSkuMatch);
      setSearchQuery('');
    } else if (filteredMedicines.length === 1) {
      const onlyMatch = filteredMedicines[0];
      if (onlyMatch) {
        e.preventDefault();
        addToCart(onlyMatch);
        setSearchQuery('');
      }
    }
  };

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    setFeedbackError(null);
    setCheckingOut(true);
    try {
      const completedSale = await onExecuteCheckout({
        customerName: normalizeCustomerName(customerName),
        customerPhone: customerPhone.trim(),
        cartItems: cart,
        discountType,
        discountValue: numericDiscount,
        paymentMethod,
      });
      setCart([]);
      setCustomerName('Walk-in Customer');
      setCustomerPhone('');
      setDiscountValue('0');
      onCheckoutSuccess(completedSale);
    } catch (err) {
      setFeedbackError(
        err instanceof Error ? err.message : 'Checkout failed. Please try again.'
      );
    } finally {
      setCheckingOut(false);
    }
  };

  const handleLoadSamplesClick = async () => {
    setSeeding(true);
    setFeedbackError(null);
    try {
      await onLoadSamples();
    } catch (err) {
      setFeedbackError(
        err instanceof Error ? err.message : 'Could not load sample stock.'
      );
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 4 Neat Clinical Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs flex items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[13px] font-medium text-slate-500">
              Today&apos;s Sales
            </p>
            <p className="text-2xl font-bold text-slate-900 tabular-nums">
              {metrics.todaysSalesCount}
            </p>
          </div>
          <div className="h-11 w-11 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
            <Receipt className="h-5 w-5" />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs flex items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[13px] font-medium text-slate-500">
              Today&apos;s Revenue
            </p>
            <p className="text-2xl font-bold text-slate-900 tabular-nums">
              {formatPKR(metrics.todaysRevenue)}
            </p>
          </div>
          <div className="h-11 w-11 rounded-xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center shrink-0">
            <TrendingUp className="h-5 w-5" />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs flex items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[13px] font-medium text-slate-500">
              Low Stock Alerts
            </p>
            <p className="text-2xl font-bold text-slate-900 tabular-nums">
              {metrics.lowStockCount}
            </p>
          </div>
          <div
            className={`h-11 w-11 rounded-xl border flex items-center justify-center shrink-0 ${
              metrics.lowStockCount > 0
                ? 'bg-amber-50 border-amber-200 text-amber-700'
                : 'bg-emerald-50 border-emerald-200 text-emerald-700'
            }`}
          >
            <AlertTriangle className="h-5 w-5" />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs flex items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[13px] font-medium text-slate-500">
              Near Expiry (≤ 90d)
            </p>
            <p className="text-2xl font-bold text-slate-900 tabular-nums">
              {metrics.nearExpiryCount}
            </p>
          </div>
          <div
            className={`h-11 w-11 rounded-xl border flex items-center justify-center shrink-0 ${
              metrics.nearExpiryCount > 0
                ? 'bg-amber-50 border-amber-200 text-amber-700'
                : 'bg-emerald-50 border-emerald-200 text-emerald-700'
            }`}
          >
            <CalendarClock className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* Main Counter Split Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left 7 Columns: Search Bar, Category Filter & Medicine Grid */}
        <div className="xl:col-span-7 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3.5">
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handleBarcodeEnter}
                placeholder="Search Medicine Name, Formula, or Scan Barcode / SKU (Enter to add)..."
                className="pl-10 pr-4 text-sm"
                aria-label="Search medicines by name, generic formula, or SKU"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {['All', ...MEDICINE_CATEGORIES].map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3 py-1.5 rounded-lg text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#059669] text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-36 rounded-xl border border-slate-200 bg-white animate-pulse"
                />
              ))}
            </div>
          ) : medicines.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white shadow-xs p-8 text-center space-y-4">
              <div className="mx-auto h-12 w-12 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
                <PackagePlus className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-bold text-slate-900">
                  Your Counter Inventory Is Empty
                </h3>
                <p className="text-sm text-slate-500 max-w-md mx-auto">
                  Add medicines in Inventory, upload a wholesale CSV sheet, or load
                  starter Pakistani pharmacy stock to begin billing.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-3">
                <Button
                  type="button"
                  onClick={handleLoadSamplesClick}
                  disabled={seeding}
                >
                  {seeding ? 'Loading Stock...' : 'Load Sample Pakistani Stock'}
                </Button>
                <Button type="button" variant="secondary" onClick={onGoToInventory}>
                  Open Inventory &amp; Stock
                </Button>
              </div>
            </div>
          ) : filteredMedicines.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center space-y-1.5">
              <p className="text-[15px] font-semibold text-slate-900">
                No matching medicines found
              </p>
              <p className="text-[13px] text-slate-500">
                Try searching by generic formula or switching category back to All.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {filteredMedicines.map((med) => {
                const expiry = getExpiryInfo(med.expiryDate);
                const inCart = cart.find((c) => c.medicine.id === med.id);
                const isExpiredBlocked =
                  store.blockExpiredSales && expiry.status === 'expired';
                const isOutOfStock = med.stock <= 0;
                const isLowStock =
                  med.stock > 0 && med.stock <= med.lowStockThreshold;
                const disabled = isExpiredBlocked || isOutOfStock;

                return (
                  <button
                    key={med.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => addToCart(med)}
                    className={`text-left rounded-xl border p-4 transition-all flex flex-col justify-between gap-3 ${
                      disabled
                        ? 'border-slate-200 bg-slate-50 opacity-65 cursor-not-allowed'
                        : inCart
                          ? 'border-emerald-500 bg-emerald-50/25 shadow-sm cursor-pointer'
                          : 'border-slate-200 bg-white shadow-xs hover:border-emerald-500 hover:shadow-md cursor-pointer'
                    }`}
                  >
                    <div className="space-y-1.5 w-full">
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="text-[15px] font-semibold text-slate-900 leading-snug">
                          {med.name}
                        </h3>
                        <span className="text-[18px] font-bold text-slate-900 tabular-nums whitespace-nowrap shrink-0">
                          {formatPKR(med.price)}
                        </span>
                      </div>

                      <div className="text-[13px] font-medium text-slate-600">
                        {med.genericName}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        <span>{med.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{med.sku}</span>
                        {med.batchNumber && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Batch {med.batchNumber}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 w-full pt-2.5 border-t border-slate-100 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 font-medium tabular-nums ${
                            isOutOfStock
                              ? 'border-red-200 bg-red-50 text-red-700'
                              : isLowStock
                                ? 'border-amber-200 bg-amber-50 text-amber-800'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {isOutOfStock ? 'Out of stock' : `${med.stock} in stock`}
                        </span>

                        {expiry.status === 'expired' && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-0.5 font-medium text-red-700">
                            <AlertTriangle className="h-3 w-3" />
                            Expired
                          </span>
                        )}
                        {expiry.status === 'near_expiry' && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 font-medium text-amber-800">
                            <AlertTriangle className="h-3 w-3" />
                            Exp in {expiry.daysRemaining}d
                          </span>
                        )}
                      </div>

                      {inCart ? (
                        <span className="rounded-md bg-emerald-600 px-2.5 py-0.5 font-semibold text-white tabular-nums">
                          {inCart.quantity} in cart
                        </span>
                      ) : !disabled ? (
                        <span className="font-semibold text-emerald-700 inline-flex items-center gap-1">
                          <Plus className="h-3.5 w-3.5" /> Add
                        </span>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right 5 Columns: Spacious Clinical Checkout Counter */}
        <div className="xl:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-5 xl:sticky xl:top-6">
          <div className="flex items-center justify-between border-b border-slate-200 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
                <ShoppingCart className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Checkout Counter
                </h2>
                <p className="text-xs text-slate-500">
                  {itemCount} {itemCount === 1 ? 'unit' : 'units'} in current bill
                </p>
              </div>
            </div>

            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setCart([]);
                  setFeedbackError(null);
                }}
                className="text-xs font-semibold text-red-600 hover:text-red-700 cursor-pointer"
              >
                Clear Cart
              </button>
            )}
          </div>

          {/* Customer Billing */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="pos-customer-name">Customer Name</Label>
              <div className="relative">
                <User className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  id="pos-customer-name"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Walk-in Customer"
                  className="pl-9 text-sm"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pos-customer-phone">
                WhatsApp / Phone (Optional)
              </Label>
              <Input
                id="pos-customer-phone"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="03001234567"
                className="font-mono text-sm"
              />
            </div>
          </div>

          {feedbackError && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700 flex items-start justify-between gap-2">
              <div className="flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{feedbackError}</span>
              </div>
              {onDiagnoseError && (
                <button
                  type="button"
                  onClick={() => onDiagnoseError(feedbackError)}
                  className="shrink-0 inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                >
                  <Stethoscope className="h-3 w-3" />
                  Diagnose
                </button>
              )}
            </div>
          )}

          {/* Cart Items */}
          {cart.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 py-10 px-4 text-center space-y-1">
              <p className="text-sm font-semibold text-slate-700">
                No medicines added yet
              </p>
              <p className="text-xs text-slate-500">
                Click any medicine on the left or scan a barcode to start billing.
              </p>
            </div>
          ) : (
            <div className="max-h-64 overflow-y-auto divide-y divide-slate-200 border border-slate-200 rounded-xl bg-white">
              {cart.map((item) => {
                const expiry = getExpiryInfo(item.medicine.expiryDate);
                return (
                  <div
                    key={item.medicine.id}
                    className="p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="text-[15px] font-semibold text-slate-900 truncate">
                        {item.medicine.name}
                      </div>
                      <div className="text-xs text-slate-500 flex items-center gap-1.5 tabular-nums">
                        <span>{formatPKR(item.medicine.price)} each</span>
                        <span aria-hidden="true">·</span>
                        <span>Max {item.medicine.stock}</span>
                        {expiry.status === 'near_expiry' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-700 font-medium">
                              Exp {expiry.daysRemaining}d
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        aria-label={`Decrease quantity of ${item.medicine.name}`}
                        onClick={() =>
                          updateCartQty(item.medicine.id, item.quantity - 1)
                        }
                        className="h-9 w-9 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={item.medicine.stock}
                        value={item.quantity}
                        aria-label={`Quantity for ${item.medicine.name}`}
                        onChange={(e) => {
                          if (e.target.value.trim() === '') return;
                          const parsed = Math.floor(Number(e.target.value));
                          if (!Number.isFinite(parsed)) return;
                          updateCartQty(item.medicine.id, parsed);
                        }}
                        className="w-12 h-9 text-center text-sm font-semibold border border-slate-200 rounded-lg tabular-nums bg-white text-slate-900"
                      />
                      <button
                        type="button"
                        aria-label={`Increase quantity of ${item.medicine.name}`}
                        onClick={() =>
                          updateCartQty(item.medicine.id, item.quantity + 1)
                        }
                        disabled={item.quantity >= item.medicine.stock}
                        className="h-9 w-9 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="w-24 text-right shrink-0 space-y-0.5">
                      <div className="text-base font-bold text-slate-900 tabular-nums">
                        {formatPKR(item.medicine.price * item.quantity)}
                      </div>
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.medicine.id, 0)}
                        aria-label={`Remove ${item.medicine.name}`}
                        className="text-xs font-medium text-red-600 hover:text-red-700 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                        Remove
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Discount */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Discount Type</Label>
              <div className="grid grid-cols-2 rounded-lg border border-slate-200 bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setDiscountType('fixed')}
                  className={`py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                    discountType === 'fixed'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  PKR (₨)
                </button>
                <button
                  type="button"
                  onClick={() => setDiscountType('percent')}
                  className={`py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                    discountType === 'percent'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Percent (%)
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pos-discount-val">
                Discount {discountType === 'percent' ? '(%)' : '(₨ PKR)'}
              </Label>
              <Input
                id="pos-discount-val"
                type="number"
                min="0"
                max={discountType === 'percent' ? 100 : undefined}
                step="1"
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                className="font-semibold tabular-nums"
              />
            </div>
          </div>

          {/* Payment Methods */}
          <div className="space-y-1.5">
            <Label>Payment Method</Label>
            <div className="grid grid-cols-3 gap-2">
              {PAYMENT_METHODS.map((pm) => {
                const Icon = pm.icon;
                const active = paymentMethod === pm.value;
                return (
                  <button
                    key={pm.value}
                    type="button"
                    onClick={() => setPaymentMethod(pm.value)}
                    className={`px-2.5 py-2.5 rounded-xl border flex flex-col items-center justify-center gap-1 text-center cursor-pointer transition-colors ${
                      active
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800 font-semibold'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 font-medium'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="text-xs leading-tight">{pm.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Summary Box */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
            <div className="flex justify-between text-sm text-slate-600">
              <span>Subtotal ({itemCount} units)</span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {formatPKR(subtotal)}
              </span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-sm text-emerald-700 font-medium">
                <span>Discount</span>
                <span className="tabular-nums">-{formatPKR(discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between items-baseline border-t border-slate-200 pt-2.5">
              <span className="text-base font-bold text-slate-900">
                Grand Total
              </span>
              <span className="text-2xl font-bold text-slate-900 tabular-nums">
                {formatPKR(totalAmount)}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <Button
              type="button"
              size="lg"
              className="w-full"
              disabled={cart.length === 0 || checkingOut}
              onClick={handleCheckout}
            >
              <Printer className="h-4 w-4" />
              {checkingOut
                ? 'Processing Sale...'
                : `Complete Sale & Print Receipt · ${formatPKR(totalAmount)}`}
            </Button>
            <p className="text-center text-xs text-slate-500">
              Thermal receipt &amp; one-tap WhatsApp bill open immediately after sale.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
