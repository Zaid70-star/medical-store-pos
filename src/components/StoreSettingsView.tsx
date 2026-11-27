import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Save } from 'lucide-react';
import type { StoreSettings } from '../types/pharmacy';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Switch } from './ui/switch';

interface StoreSettingsViewProps {
  settings: StoreSettings;
  onSaveSettings: (
    next: Omit<StoreSettings, 'ownerId' | 'updatedAt'>
  ) => Promise<void>;
}

export function StoreSettingsView({
  settings,
  onSaveSettings,
}: StoreSettingsViewProps) {
  const [pharmacyName, setPharmacyName] = useState(settings.pharmacyName);
  const [tagline, setTagline] = useState(settings.tagline);
  const [licenseNumber, setLicenseNumber] = useState(settings.licenseNumber);
  const [phone, setPhone] = useState(settings.phone);
  const [address, setAddress] = useState(settings.address);
  const [receiptFooter, setReceiptFooter] = useState(settings.receiptFooter);
  const [receiptWidth, setReceiptWidth] = useState<'80mm' | '58mm'>(
    settings.receiptWidth
  );
  const [defaultLowStockThreshold, setDefaultLowStockThreshold] = useState(
    String(settings.defaultLowStockThreshold)
  );
  const [blockExpiredSales, setBlockExpiredSales] = useState(
    settings.blockExpiredSales
  );
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setPharmacyName(settings.pharmacyName);
    setTagline(settings.tagline);
    setLicenseNumber(settings.licenseNumber);
    setPhone(settings.phone);
    setAddress(settings.address);
    setReceiptFooter(settings.receiptFooter);
    setReceiptWidth(settings.receiptWidth);
    setDefaultLowStockThreshold(String(settings.defaultLowStockThreshold));
    setBlockExpiredSales(settings.blockExpiredSales);
  }, [settings]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedBanner(false);
    setErrorMsg(null);
    try {
      await onSaveSettings({
        pharmacyName: pharmacyName.trim() || 'Al-Shifa Medical Store',
        tagline: tagline.trim(),
        licenseNumber: licenseNumber.trim(),
        phone: phone.trim(),
        address: address.trim(),
        receiptFooter: receiptFooter.trim(),
        receiptWidth,
        defaultLowStockThreshold: Math.max(
          1,
          Math.floor(Number(defaultLowStockThreshold) || 10)
        ),
        blockExpiredSales,
      });
      setSavedBanner(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to save store settings.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-xs p-6 space-y-6"
    >
      <div className="border-b border-slate-200 pb-4">
        <h2 className="text-lg font-bold text-slate-900">
          Store Profile &amp; White-Label Settings
        </h2>
        <p className="text-sm text-slate-500 mt-1">
          Changes update your sidebar, header, 80mm/58mm thermal receipts, and
          WhatsApp invoices immediately across your account.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="set-name">Pharmacy / Medical Store Name *</Label>
          <Input
            id="set-name"
            required
            maxLength={120}
            value={pharmacyName}
            onChange={(e) => setPharmacyName(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="set-tagline">Store Tagline</Label>
          <Input
            id="set-tagline"
            maxLength={160}
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="set-license">Drug License / Registration #</Label>
          <Input
            id="set-license"
            maxLength={80}
            value={licenseNumber}
            onChange={(e) => setLicenseNumber(e.target.value)}
            className="font-mono"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="set-phone">Store Phone / WhatsApp</Label>
          <Input
            id="set-phone"
            maxLength={40}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="font-mono"
          />
        </div>

        <div className="sm:col-span-2 space-y-1.5">
          <Label htmlFor="set-address">Store Address</Label>
          <Input
            id="set-address"
            maxLength={240}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
        </div>

        <div className="sm:col-span-2 space-y-1.5">
          <Label htmlFor="set-footer">Receipt Return Policy Footer</Label>
          <Input
            id="set-footer"
            maxLength={280}
            value={receiptFooter}
            onChange={(e) => setReceiptFooter(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <Label>Default Thermal Paper Width</Label>
          <div className="grid grid-cols-2 rounded-lg border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setReceiptWidth('80mm')}
              className={`py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                receiptWidth === '80mm'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              80mm Thermal Roll
            </button>
            <button
              type="button"
              onClick={() => setReceiptWidth('58mm')}
              className={`py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                receiptWidth === '58mm'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              58mm Thermal Roll
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="set-threshold">Default Low Stock Threshold</Label>
          <Input
            id="set-threshold"
            type="number"
            min={1}
            max={1000}
            value={defaultLowStockThreshold}
            onChange={(e) => setDefaultLowStockThreshold(e.target.value)}
            className="font-semibold tabular-nums"
          />
        </div>
      </div>

      <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div className="space-y-0.5">
          <Label
            htmlFor="set-block-expired"
            className="text-sm font-semibold text-slate-900"
          >
            Block Expired Medicine Checkout
          </Label>
          <p className="text-xs text-slate-500">
            Strictly prevent adding or selling expired batches at the Live Counter.
          </p>
        </div>
        <Switch
          id="set-block-expired"
          checked={blockExpiredSales}
          onCheckedChange={setBlockExpiredSales}
        />
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-[13px] font-medium text-red-700 flex items-start gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span className="break-words">{errorMsg}</span>
        </div>
      )}

      {savedBanner && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[13px] font-medium text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" />
          Store settings saved successfully.
        </div>
      )}

      <div className="flex justify-end">
        <Button type="submit" disabled={saving}>
          <Save className="h-4 w-4" />
          {saving ? 'Saving Settings...' : 'Save Store Settings'}
        </Button>
      </div>
    </form>
  );
}
