import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  Download,
  MessageCircle,
  Minus,
  Plus,
  Printer,
  Search,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  XCircle,
} from 'lucide-react';
import { getSamplePakistaniMedicines } from '../data/sampleMedicines';
import { PHARMACY_FAQS } from '../data/seoFaq';
import {
  buildWhatsAppInvoiceMessage,
  buildWhatsAppInvoiceUrl,
  calculateCartTotals,
  formatPKR,
  getExpiryInfo,
  normalizeCustomerName,
} from '../lib/utils';
import type {
  CartItem,
  Medicine,
  PaymentMethod,
  SaleWithItems,
  StoreSettings,
} from '../types/pharmacy';
import { ThermalReceiptModal } from './ThermalReceiptModal';
import { Button } from './ui/button';
import { Input } from './ui/input';

interface LandingPageProps {
  isAuthenticated: boolean;
  initialSection?: 'pricing' | null;
  onNavigateToApp: () => void;
}

const DEMO_STORE: StoreSettings = {
  ownerId: 'demo',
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
};

export function LandingPage({
  isAuthenticated,
  initialSection,
  onNavigateToApp,
}: LandingPageProps) {
  const demoSearchRef = useRef<HTMLInputElement | null>(null);
  const pricingSectionRef = useRef<HTMLElement | null>(null);

  const demoMedicines: Medicine[] = useMemo(
    () =>
      getSamplePakistaniMedicines()
        .slice(0, 8)
        .concat(getSamplePakistaniMedicines().slice(-1))
        .map((m, idx) => ({
          ...m,
          id: `demo_med_${idx + 1}`,
          ownerId: 'demo',
        })),
    []
  );

  // Interactive Live Demo POS state
  const [demoQuery, setDemoQuery] = useState('');
  const [demoCart, setDemoCart] = useState<CartItem[]>(() => {
    const initial: CartItem[] = [];
    const firstMed = demoMedicines[0];
    const secondMed = demoMedicines[1];
    if (firstMed) initial.push({ medicine: firstMed, quantity: 2 });
    if (secondMed) initial.push({ medicine: secondMed, quantity: 1 });
    return initial;
  });
  const [demoCustomer, setDemoCustomer] = useState('Muhammad Ali');
  const [demoPhone, setDemoPhone] = useState('03001234567');
  const [demoPayment, setDemoPayment] = useState<PaymentMethod>('Cash');
  const [demoError, setDemoError] = useState<string | null>(null);
  const [demoReceipt, setDemoReceipt] = useState<SaleWithItems | null>(null);
  const [demoReceiptOpen, setDemoReceiptOpen] = useState(false);

  // Interactive PKR Savings Calculator state
  const [branches, setBranches] = useState(1);
  const [legacyTier, setLegacyTier] = useState<'standard' | 'enterprise'>('standard');

  // FAQ accordion state
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  React.useEffect(() => {
    if (initialSection === 'pricing' && pricingSectionRef.current) {
      pricingSectionRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [initialSection]);

  const filteredDemoMeds = useMemo(() => {
    const q = demoQuery.trim().toLowerCase();
    if (!q) return demoMedicines.slice(0, 6);
    return demoMedicines.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.genericName.toLowerCase().includes(q) ||
        m.sku.toLowerCase().includes(q)
    );
  }, [demoMedicines, demoQuery]);

  const demoTotals = useMemo(
    () => calculateCartTotals(demoCart, 'fixed', 0),
    [demoCart]
  );

  const handleDemoAdd = (med: Medicine) => {
    setDemoError(null);
    const exp = getExpiryInfo(med.expiryDate);
    if (exp.status === 'expired') {
      setDemoError(
        `Blocked: "${med.name}" expired on ${med.expiryDate}. Expired batches cannot be sold.`
      );
      return;
    }
    setDemoCart((prev) => {
      const existing = prev.find((c) => c.medicine.id === med.id);
      if (existing) {
        return prev.map((c) =>
          c.medicine.id === med.id
            ? { ...c, quantity: Math.min(c.quantity + 1, med.stock) }
            : c
        );
      }
      return [...prev, { medicine: med, quantity: 1 }];
    });
  };

  const handleDemoQty = (medId: string, nextQty: number) => {
    setDemoError(null);
    if (nextQty <= 0) {
      setDemoCart((prev) => prev.filter((c) => c.medicine.id !== medId));
      return;
    }
    setDemoCart((prev) =>
      prev.map((c) =>
        c.medicine.id === medId
          ? { ...c, quantity: Math.min(nextQty, c.medicine.stock) }
          : c
      )
    );
  };

  const handleOpenDemoReceipt = () => {
    if (demoCart.length === 0) return;
    const now = new Date();
    const sale: SaleWithItems = {
      id: 'demo_sale_1',
      ownerId: 'demo',
      invoiceNumber: 'INV-DEMO-1048',
      customerName: normalizeCustomerName(demoCustomer),
      customerPhone: demoPhone.trim(),
      subtotal: demoTotals.subtotal,
      discountType: 'fixed',
      discountValue: 0,
      discountAmount: 0,
      totalAmount: demoTotals.totalAmount,
      paymentMethod: demoPayment,
      itemCount: demoTotals.itemCount,
      createdAt: now,
      items: demoCart.map((c, idx) => ({
        id: `demo_item_${idx}`,
        ownerId: 'demo',
        saleId: 'demo_sale_1',
        medicineId: c.medicine.id,
        medicineName: c.medicine.name,
        genericName: c.medicine.genericName,
        sku: c.medicine.sku,
        quantity: c.quantity,
        unitPrice: c.medicine.price,
        lineTotal: c.medicine.price * c.quantity,
      })),
    };
    setDemoReceipt(sale);
    setDemoReceiptOpen(true);
  };

  const demoWhatsAppUrl = useMemo(() => {
    if (demoCart.length === 0) return null;
    const msg = buildWhatsAppInvoiceMessage({
      store: DEMO_STORE,
      invoiceNumber: 'INV-DEMO-1048',
      customerName: normalizeCustomerName(demoCustomer),
      dateText: new Date().toLocaleDateString('en-PK'),
      items: demoCart.map((c) => ({
        medicineName: c.medicine.name,
        quantity: c.quantity,
        unitPrice: c.medicine.price,
        lineTotal: c.medicine.price * c.quantity,
      })),
      subtotal: demoTotals.subtotal,
      discountAmount: 0,
      totalAmount: demoTotals.totalAmount,
      paymentMethod: demoPayment,
    });
    return buildWhatsAppInvoiceUrl(demoPhone, msg);
  }, [demoCart, demoCustomer, demoPhone, demoPayment, demoTotals]);

  const scrollToDemo = () => {
    const el = document.getElementById('live-demo');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
      window.setTimeout(() => demoSearchRef.current?.focus(), 350);
    }
  };

  // Savings calculation
  const legacyUpfrontPerBranch = legacyTier === 'standard' ? 45000 : 75000;
  const legacyAnnualAmcPerBranch = legacyTier === 'standard' ? 18000 : 30000;
  const yearOneSavings =
    branches * (legacyUpfrontPerBranch + legacyAnnualAmcPerBranch);
  const threeYearSavings =
    branches * (legacyUpfrontPerBranch + legacyAnnualAmcPerBranch * 3);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="no-print sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="/"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            ShifaPOS
          </a>

          <nav
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
            aria-label="Landing Navigation"
          >
            <a
              href="#live-demo"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Live Demo
            </a>
            <a
              href="#features"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Features
            </a>
            <a
              href="#pricing"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              PKR Savings
            </a>
            <a
              href="#faq"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <Button
              type="button"
              size="sm"
              onClick={onNavigateToApp}
              className="whitespace-nowrap shrink-0"
            >
              {isAuthenticated ? 'Open POS Terminal' : 'Sign In'}
            </Button>
          </div>
        </div>
      </header>

      <main className="no-print">
        {/* Hero Section */}
        <section className="max-w-[1200px] mx-auto px-4 sm:px-6 pt-12 pb-14 lg:pt-16 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-7 space-y-6">
              <h1 className="text-[clamp(2.25rem,4vw,3.5rem)] font-bold tracking-tight text-slate-900 leading-[1.1] text-balance">
                Cloud POS &amp; Billing for Pakistani Medical Stores
              </h1>

              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
                Bill walk-in customers in seconds with barcode search, send
                itemized WhatsApp invoices, print 80mm or 58mm thermal receipts,
                and block expired medicine batches automatically — for ₨ 0 per
                month.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <Button
                  type="button"
                  size="lg"
                  onClick={scrollToDemo}
                  className="whitespace-nowrap shrink-0"
                >
                  Try Free Demo
                  <ArrowRight className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  size="lg"
                  variant="secondary"
                  onClick={onNavigateToApp}
                  className="whitespace-nowrap shrink-0"
                >
                  {isAuthenticated ? 'Go to POS Dashboard' : 'Sign In / Register Store'}
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] font-medium text-slate-500 pt-2">
                <span>PKR Currency (₨)</span>
                <span aria-hidden="true">·</span>
                <span>80mm &amp; 58mm Thermal Ready</span>
                <span aria-hidden="true">·</span>
                <span>WhatsApp 03XX Billing</span>
                <span aria-hidden="true">·</span>
                <span>90-Day Expiry Guard</span>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
                <div className="overflow-hidden rounded-xl border border-slate-100 bg-slate-50 aspect-video">
                  <img
                    src="/src/assets/images/shifapos_share_card_1795714827843.jpg"
                    alt="ShifaPOS Pharmacy POS Counter, Stock Expiry Status, and Thermal Receipt Preview"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="pt-3 px-1 flex items-center justify-between gap-4 text-[13px] text-slate-600">
                  <span className="font-semibold text-slate-900">
                    Clinical Pharmacy Workspace
                  </span>
                  <span className="tabular-nums text-emerald-700 font-semibold">
                    ₨ 0 / month
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Interactive Live Counter Demo Sandbox */}
        <section
          id="live-demo"
          className="border-y border-slate-200 bg-white py-14 lg:py-18"
        >
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                  Interactive Pharmacy Counter Demo
                </h2>
                <p className="text-[15px] text-slate-600">
                  Click any medicine below to test live stock limits, expired
                  batch blocking, thermal slip printing, and WhatsApp billing
                  before signing in.
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                onClick={onNavigateToApp}
                className="self-start whitespace-nowrap shrink-0"
              >
                {isAuthenticated ? 'Open Full POS' : 'Create Free Store Account'}
              </Button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left 7 Cols: Search & Medicine Cards */}
              <div className="lg:col-span-7 space-y-4">
                <div className="relative">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    ref={demoSearchRef}
                    value={demoQuery}
                    onChange={(e) => setDemoQuery(e.target.value)}
                    placeholder="Search Panadol, Augmentin, Omeprazole, or SKU..."
                    className="pl-10"
                    aria-label="Search demo medicines"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {filteredDemoMeds.map((med) => {
                    const exp = getExpiryInfo(med.expiryDate);
                    const inCart = demoCart.find((c) => c.medicine.id === med.id);
                    const isExpired = exp.status === 'expired';
                    const isNear = exp.status === 'near_expiry';
                    return (
                      <button
                        key={med.id}
                        type="button"
                        onClick={() => handleDemoAdd(med)}
                        className={`text-left rounded-xl border p-4 transition-colors cursor-pointer flex flex-col justify-between gap-3 ${
                          isExpired
                            ? 'border-red-200 bg-red-50/40 hover:border-red-300'
                            : inCart
                              ? 'border-emerald-500 bg-emerald-50/30'
                              : 'border-slate-200 bg-[#F8FAFC] hover:border-emerald-500 hover:bg-white'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-[15px] font-semibold text-slate-900 leading-snug">
                              {med.name}
                            </span>
                            <span className="text-base font-bold text-slate-900 tabular-nums shrink-0">
                              {formatPKR(med.price)}
                            </span>
                          </div>
                          <p className="text-[13px] text-slate-600">
                            {med.genericName}
                          </p>
                          <p className="text-xs text-slate-500 font-mono">
                            {med.category} · {med.sku}
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 text-xs">
                          {isExpired ? (
                            <span className="inline-flex items-center gap-1 font-medium text-red-700">
                              <XCircle className="h-3.5 w-3.5" />
                              Expired · Blocked
                            </span>
                          ) : isNear ? (
                            <span className="inline-flex items-center gap-1 font-medium text-amber-800">
                              <AlertTriangle className="h-3.5 w-3.5" />
                              Exp in {exp.daysRemaining}d · {med.stock} left
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {med.stock} in stock
                            </span>
                          )}

                          {inCart ? (
                            <span className="font-semibold text-emerald-700 tabular-nums">
                              {inCart.quantity} in cart
                            </span>
                          ) : (
                            <span className="font-semibold text-slate-700">
                              + Add
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right 5 Cols: Counter Cart Preview */}
              <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                  <div className="flex items-center gap-2">
                    <ShoppingCart className="h-4 w-4 text-emerald-700" />
                    <h3 className="text-base font-bold text-slate-900">
                      Counter Bill Preview
                    </h3>
                  </div>
                  <span className="text-xs font-medium text-slate-500 tabular-nums">
                    {demoTotals.itemCount} units
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <Input
                    value={demoCustomer}
                    onChange={(e) => setDemoCustomer(e.target.value)}
                    placeholder="Customer Name"
                    aria-label="Demo customer name"
                    className="bg-white text-sm"
                  />
                  <Input
                    value={demoPhone}
                    onChange={(e) => setDemoPhone(e.target.value)}
                    placeholder="03001234567"
                    aria-label="Demo WhatsApp number"
                    className="bg-white font-mono text-sm"
                  />
                </div>

                {demoError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
                    {demoError}
                  </div>
                )}

                {demoCart.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-white py-8 text-center text-sm text-slate-500">
                    Select any medicine on the left to test checkout.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
                    {demoCart.map((item) => (
                      <div
                        key={item.medicine.id}
                        className="p-3 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-slate-900 truncate">
                            {item.medicine.name}
                          </div>
                          <div className="text-xs text-slate-500 tabular-nums">
                            {formatPKR(item.medicine.price)} each
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            aria-label={`Decrease ${item.medicine.name}`}
                            onClick={() =>
                              handleDemoQty(item.medicine.id, item.quantity - 1)
                            }
                            className="h-8 w-8 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-7 text-center text-sm font-semibold tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label={`Increase ${item.medicine.name}`}
                            onClick={() =>
                              handleDemoQty(item.medicine.id, item.quantity + 1)
                            }
                            className="h-8 w-8 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="w-20 text-right text-sm font-bold text-slate-900 tabular-nums shrink-0">
                          {formatPKR(item.medicine.price * item.quantity)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { val: 'Cash', label: 'Cash', Icon: Banknote },
                      { val: 'Debit/Credit Card', label: 'Card', Icon: CreditCard },
                      {
                        val: 'EasyPaisa / JazzCash',
                        label: 'Wallet',
                        Icon: Smartphone,
                      },
                    ] as const
                  ).map(({ val, label, Icon }) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setDemoPayment(val)}
                      className={`py-2 px-2 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        demoPayment === val
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-800 font-semibold'
                          : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex items-baseline justify-between rounded-xl border border-slate-200 bg-white px-4 py-3">
                  <span className="text-sm font-semibold text-slate-700">
                    Grand Total
                  </span>
                  <span className="text-2xl font-bold text-slate-900 tabular-nums">
                    {formatPKR(demoTotals.totalAmount)}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <Button
                    type="button"
                    disabled={demoCart.length === 0}
                    onClick={handleOpenDemoReceipt}
                    className="w-full whitespace-nowrap"
                  >
                    <Printer className="h-4 w-4" />
                    Print Thermal Receipt
                  </Button>

                  {demoWhatsAppUrl ? (
                    <a
                      href={demoWhatsAppUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
                    >
                      <MessageCircle className="h-4 w-4 text-emerald-600" />
                      Send WhatsApp Bill
                    </a>
                  ) : (
                    <Button
                      type="button"
                      variant="secondary"
                      disabled
                      className="w-full whitespace-nowrap"
                    >
                      <MessageCircle className="h-4 w-4" />
                      Send WhatsApp Bill
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Asymmetric Bento Features Grid */}
        <section
          id="features"
          className="max-w-[1200px] mx-auto px-4 sm:px-6 py-16 lg:py-20 space-y-10"
        >
          <div className="space-y-2 max-w-2xl">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Built Specifically for Pakistani Pharmacies
            </h2>
            <p className="text-[15px] text-slate-600">
              Every counter workflow, expiry guard, and receipt layout is
              engineered for busy medical stores from Lahore and Karachi to
              district tehsils.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* 01 Wide Bento */}
            <div className="md:col-span-2 rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <h3 className="text-lg font-bold text-slate-900">
                  01. One-Tap WhatsApp Digital Invoicing
                </h3>
                <MessageCircle className="h-5 w-5 text-emerald-600 shrink-0" />
              </div>
              <p className="text-[15px] text-slate-600 leading-relaxed max-w-xl">
                Automatically normalizes Pakistani numbers (03XX or +92) and
                opens a ready-to-send WhatsApp bill containing your pharmacy
                name, invoice ID, itemized medicines, discount, and net PKR
                total.
              </p>
              <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 font-mono text-xs text-slate-700 space-y-1">
                <div>*Al-Shifa Medical Store* · INV-261126-1048</div>
                <div>• Panadol 500mg x2 @ ₨ 38 = ₨ 76</div>
                <div>• Augmentin 625mg x1 @ ₨ 495 = ₨ 495</div>
                <div className="font-bold text-slate-900 pt-1">
                  Net Total: ₨ 571 (Cash)
                </div>
              </div>
            </div>

            {/* 02 Single Bento */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <h3 className="text-lg font-bold text-slate-900">
                  02. 80mm &amp; 58mm Thermal Print
                </h3>
                <Printer className="h-5 w-5 text-emerald-600 shrink-0" />
              </div>
              <p className="text-[15px] text-slate-600 leading-relaxed">
                Clean print CSS isolates the receipt slip for standard 80mm or
                compact 58mm thermal printers with DRAP drug license number and
                custom return policy footer.
              </p>
            </div>

            {/* 03 Single Bento */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <h3 className="text-lg font-bold text-slate-900">
                  03. Color-Coded Expiry Guard
                </h3>
                <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0" />
              </div>
              <p className="text-[15px] text-slate-600 leading-relaxed">
                Spot expiring batches early and block expired medicine sales at
                the billing counter automatically.
              </p>
              <div className="space-y-1.5 pt-1 text-xs font-medium">
                <div className="flex items-center gap-2 text-red-700">
                  <XCircle className="h-3.5 w-3.5" />
                  <span>Red: Expired batch (checkout blocked)</span>
                </div>
                <div className="flex items-center gap-2 text-amber-800">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  <span>Amber: Expiring within 90 days</span>
                </div>
                <div className="flex items-center gap-2 text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Green: Safe stock (&gt; 90 days)</span>
                </div>
              </div>
            </div>

            {/* 04 Single Bento */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <h3 className="text-lg font-bold text-slate-900">
                  04. RFC-4180 Excel CSV Backup
                </h3>
                <Download className="h-5 w-5 text-emerald-600 shrink-0" />
              </div>
              <p className="text-[15px] text-slate-600 leading-relaxed">
                Import wholesale sheets with live row validation and export full
                inventory or itemized sales backups into Excel-ready UTF-8 CSV
                files with one click.
              </p>
            </div>

            {/* 05 Single Bento */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <h3 className="text-lg font-bold text-slate-900">
                  05. Isolated Cloud Security
                </h3>
                <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0" />
              </div>
              <p className="text-[15px] text-slate-600 leading-relaxed">
                Every medical store account is strictly isolated by owner ID
                with atomic checkout transactions that prevent overselling and
                preserve stock accuracy.
              </p>
            </div>
          </div>
        </section>

        {/* Live PKR Savings Calculator */}
        <section
          id="pricing"
          ref={pricingSectionRef}
          className="border-y border-slate-200 bg-white py-16 lg:py-20"
        >
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-6 space-y-5">
                <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
                  <Calculator className="h-4 w-4" />
                  <span>PKR Cost Comparison</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                  Stop Paying Heavy Annual Licenses for Legacy POS Software
                </h2>
                <p className="text-[15px] text-slate-600 leading-relaxed">
                  Traditional desktop medical store systems (such as Candela or
                  Storex setups) require upfront software licenses, local server
                  PCs, and yearly support fees. ShifaPOS runs free in any modern
                  browser across Windows, macOS, and tablets.
                </p>

                <div className="space-y-4 pt-2">
                  <div className="space-y-2">
                    <span className="text-sm font-semibold text-slate-800 block">
                      Pharmacy Branches: {branches}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {[1, 2, 3, 5].map((count) => (
                        <button
                          key={count}
                          type="button"
                          onClick={() => setBranches(count)}
                          className={`px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer transition-colors ${
                            branches === count
                              ? 'bg-[#059669] text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {count} {count === 1 ? 'Branch' : 'Branches'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="text-sm font-semibold text-slate-800 block">
                      Legacy Desktop POS Comparison Tier
                    </span>
                    <div className="grid grid-cols-2 gap-2 max-w-md">
                      <button
                        type="button"
                        onClick={() => setLegacyTier('standard')}
                        className={`px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                          legacyTier === 'standard'
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                            : 'border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        Single Counter (₨ 45k + 18k/yr)
                      </button>
                      <button
                        type="button"
                        onClick={() => setLegacyTier('enterprise')}
                        className={`px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                          legacyTier === 'enterprise'
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                            : 'border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        Multi-Terminal (₨ 75k + 30k/yr)
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-[#0F172A] text-white p-6 sm:p-8 space-y-6">
                <div className="space-y-1">
                  <div className="text-xs font-medium text-emerald-400">
                    Estimated 3-Year Savings with ShifaPOS
                  </div>
                  <div className="text-3xl sm:text-4xl font-bold tabular-nums">
                    {formatPKR(threeYearSavings)}
                  </div>
                </div>

                <div className="divide-y divide-slate-800 border-y border-slate-800 text-sm">
                  <div className="py-3 flex justify-between gap-4">
                    <span className="text-slate-300">
                      Legacy Desktop POS (Year 1)
                    </span>
                    <span className="font-semibold tabular-nums text-slate-200">
                      {formatPKR(yearOneSavings)}
                    </span>
                  </div>
                  <div className="py-3 flex justify-between gap-4">
                    <span className="text-slate-300">
                      ShifaPOS Cloud (Monthly &amp; Annual Fee)
                    </span>
                    <span className="font-bold tabular-nums text-emerald-400">
                      ₨ 0 / forever
                    </span>
                  </div>
                </div>

                <ul className="space-y-2 text-[13px] text-slate-300">
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-emerald-400 shrink-0" />
                    <span>Unlimited medicines, batches, and POS invoices</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-emerald-400 shrink-0" />
                    <span>No local SQL server hardware or yearly AMC fees</span>
                  </li>
                </ul>

                <Button
                  type="button"
                  size="lg"
                  onClick={onNavigateToApp}
                  className="w-full"
                >
                  {isAuthenticated
                    ? 'Open Your POS Terminal'
                    : 'Start Free Pharmacy POS Now'}
                </Button>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ Section */}
        <section
          id="faq"
          className="max-w-[900px] mx-auto px-4 sm:px-6 py-16 lg:py-20 space-y-8"
        >
          <div className="space-y-2 text-center">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Frequently Asked Questions
            </h2>
            <p className="text-[15px] text-slate-600">
              Common questions from Pakistani pharmacy and medical store owners.
            </p>
          </div>

          <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white overflow-hidden">
            {PHARMACY_FAQS.map((faq, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div key={faq.question}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <span className="text-[15px] font-semibold text-slate-900">
                      {faq.question}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 text-slate-500 shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-6 pb-5 text-sm text-slate-600 leading-relaxed">
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="no-print border-t border-slate-200 bg-white py-8">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-[13px] text-slate-500">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-slate-900">ShifaPOS</span>
            <span aria-hidden="true">·</span>
            <span>Medical Store POS &amp; Pharmacy Billing Software Pakistan</span>
          </div>
          <div className="flex items-center gap-5">
            <a href="#features" className="hover:text-slate-900">
              Features
            </a>
            <a href="#pricing" className="hover:text-slate-900">
              PKR Savings
            </a>
            <a href="#faq" className="hover:text-slate-900">
              FAQ
            </a>
            <button
              type="button"
              onClick={onNavigateToApp}
              className="font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
            >
              POS Terminal
            </button>
          </div>
        </div>
      </footer>

      <ThermalReceiptModal
        sale={demoReceipt}
        store={DEMO_STORE}
        open={demoReceiptOpen}
        onOpenChange={setDemoReceiptOpen}
      />
    </div>
  );
}
