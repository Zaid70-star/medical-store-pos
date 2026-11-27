import React, { useEffect, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { getTodayISODate } from '../lib/utils';
import {
  MEDICINE_CATEGORIES,
  type Medicine,
  type MedicineCategory,
  type MedicineFormInput,
} from '../types/pharmacy';
import { Button } from './ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import { Input } from './ui/input';
import { Label } from './ui/label';

interface MedicineFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingMedicine: Medicine | null;
  defaultLowStockThreshold: number;
  existingSkus: Set<string>;
  onSave: (input: MedicineFormInput, editingId?: string) => Promise<void>;
}

export function MedicineFormModal({
  open,
  onOpenChange,
  editingMedicine,
  defaultLowStockThreshold,
  existingSkus,
  onSave,
}: MedicineFormModalProps) {
  const [name, setName] = useState('');
  const [genericName, setGenericName] = useState('');
  const [category, setCategory] = useState<MedicineCategory>('Tablets');
  const [sku, setSku] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('');
  const [lowStockThreshold, setLowStockThreshold] = useState(
    String(defaultLowStockThreshold)
  );
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setErrorMsg(null);
      if (editingMedicine) {
        setName(editingMedicine.name);
        setGenericName(editingMedicine.genericName);
        setCategory(editingMedicine.category);
        setSku(editingMedicine.sku);
        setBatchNumber(editingMedicine.batchNumber);
        setExpiryDate(editingMedicine.expiryDate);
        setPrice(String(editingMedicine.price));
        setStock(String(editingMedicine.stock));
        setLowStockThreshold(String(editingMedicine.lowStockThreshold));
      } else {
        setName('');
        setGenericName('');
        setCategory('Tablets');
        setSku('');
        setBatchNumber('');
        const nextYear = new Date();
        nextYear.setFullYear(nextYear.getFullYear() + 1);
        setExpiryDate(getTodayISODate(nextYear));
        setPrice('');
        setStock('');
        setLowStockThreshold(String(defaultLowStockThreshold));
      }
    }
  }, [open, editingMedicine, defaultLowStockThreshold]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedName = name.trim();
    const trimmedGeneric = genericName.trim();
    const trimmedSku = sku.trim();

    if (!trimmedName || trimmedName.length > 150) {
      setErrorMsg('Brand name is required (1 to 150 characters).');
      return;
    }
    if (!trimmedGeneric || trimmedGeneric.length > 150) {
      setErrorMsg('Generic formula is required (1 to 150 characters).');
      return;
    }
    if (!trimmedSku || trimmedSku.length > 64) {
      setErrorMsg('SKU / Barcode is required (1 to 64 characters).');
      return;
    }
    if (
      existingSkus.has(trimmedSku.toLowerCase()) &&
      editingMedicine?.sku.toLowerCase() !== trimmedSku.toLowerCase()
    ) {
      setErrorMsg(`SKU "${trimmedSku}" already exists in your inventory.`);
      return;
    }

    const parsedPrice = Number(price);
    const parsedStock = Number(stock);
    const parsedThreshold = Number(lowStockThreshold);

    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setErrorMsg('Retail price must be a non-negative number.');
      return;
    }
    if (!Number.isInteger(parsedStock) || parsedStock < 0) {
      setErrorMsg('Stock units must be a whole number (0 or higher).');
      return;
    }
    if (!Number.isInteger(parsedThreshold) || parsedThreshold < 0) {
      setErrorMsg('Low stock threshold must be a non-negative whole number.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expiryDate)) {
      setErrorMsg('Expiry date must be in YYYY-MM-DD format.');
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          name: trimmedName,
          genericName: trimmedGeneric,
          category,
          sku: trimmedSku,
          batchNumber: batchNumber.trim(),
          expiryDate,
          price: Math.round(parsedPrice * 100) / 100,
          stock: parsedStock,
          lowStockThreshold: parsedThreshold,
        },
        editingMedicine?.id
      );
      onOpenChange(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to save medicine.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {editingMedicine ? 'Edit Medicine Stock' : 'Add New Medicine'}
          </DialogTitle>
          <DialogDescription>
            Enter brand details, generic formula, batch expiry, and retail price in PKR.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="med-name">Brand Name *</Label>
              <Input
                id="med-name"
                required
                maxLength={150}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Panadol 500mg"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="med-generic">Generic Formula *</Label>
              <Input
                id="med-generic"
                required
                maxLength={150}
                value={genericName}
                onChange={(e) => setGenericName(e.target.value)}
                placeholder="e.g., Paracetamol"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="med-category">Category *</Label>
              <select
                id="med-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as MedicineCategory)}
                className="flex min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:border-emerald-600 focus-visible:ring-2 focus-visible:ring-emerald-600/20"
              >
                {MEDICINE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="med-sku">SKU / Barcode *</Label>
              <Input
                id="med-sku"
                required
                maxLength={64}
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="e.g., 8964000101"
                className="font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="med-batch">Batch Number</Label>
              <Input
                id="med-batch"
                maxLength={64}
                value={batchNumber}
                onChange={(e) => setBatchNumber(e.target.value)}
                placeholder="e.g., GSK-2601A"
                className="font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="med-expiry">Expiry Date *</Label>
              <Input
                id="med-expiry"
                type="date"
                required
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="med-price">Retail Price (₨ PKR) *</Label>
              <Input
                id="med-price"
                type="number"
                step="0.01"
                min="0"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="0"
                className="font-mono tabular-nums"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="med-stock">Stock Units *</Label>
                <Input
                  id="med-stock"
                  type="number"
                  step="1"
                  min="0"
                  required
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  placeholder="0"
                  className="font-mono tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="med-threshold">Low Alert</Label>
                <Input
                  id="med-threshold"
                  type="number"
                  step="1"
                  min="0"
                  required
                  value={lowStockThreshold}
                  onChange={(e) => setLowStockThreshold(e.target.value)}
                  className="font-mono tabular-nums"
                />
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving
                ? 'Saving...'
                : editingMedicine
                  ? 'Save Changes'
                  : 'Add Medicine'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
