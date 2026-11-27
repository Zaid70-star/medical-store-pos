import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  Package,
  Plus,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import { exportInventoryCsv } from '../lib/exportCsv';
import { formatPKR, getExpiryInfo } from '../lib/utils';
import type { Medicine, MedicineFormInput } from '../types/pharmacy';
import { CsvImportModal } from './CsvImportModal';
import { MedicineFormModal } from './MedicineFormModal';
import { Button } from './ui/button';
import { Input } from './ui/input';

type InventoryFilter = 'all' | 'low_stock' | 'near_expiry' | 'expired';

interface InventoryViewProps {
  medicines: Medicine[];
  loading: boolean;
  defaultLowStockThreshold: number;
  onCreateMedicine: (input: MedicineFormInput) => Promise<void>;
  onUpdateMedicine: (id: string, input: MedicineFormInput) => Promise<void>;
  onDeleteMedicine: (id: string) => Promise<void>;
  onBulkImport: (rows: MedicineFormInput[]) => Promise<number>;
  onLoadSamples: () => Promise<void>;
}

export function InventoryView({
  medicines,
  loading,
  defaultLowStockThreshold,
  onCreateMedicine,
  onUpdateMedicine,
  onDeleteMedicine,
  onBulkImport,
  onLoadSamples,
}: InventoryViewProps) {
  const [filter, setFilter] = useState<InventoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [editingMedicine, setEditingMedicine] = useState<Medicine | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const existingSkus = useMemo(
    () => new Set(medicines.map((m) => m.sku.toLowerCase())),
    [medicines]
  );

  const counts = useMemo(() => {
    let lowStock = 0;
    let nearExpiry = 0;
    let expired = 0;
    for (const m of medicines) {
      if (m.stock <= m.lowStockThreshold) lowStock++;
      const exp = getExpiryInfo(m.expiryDate);
      if (exp.status === 'expired') expired++;
      else if (exp.status === 'near_expiry') nearExpiry++;
    }
    return {
      all: medicines.length,
      lowStock,
      nearExpiry,
      expired,
    };
  }, [medicines]);

  const filteredMedicines = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return medicines.filter((m) => {
      const exp = getExpiryInfo(m.expiryDate);
      if (filter === 'low_stock' && m.stock > m.lowStockThreshold) return false;
      if (filter === 'near_expiry' && exp.status !== 'near_expiry') return false;
      if (filter === 'expired' && exp.status !== 'expired') return false;

      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.genericName.toLowerCase().includes(q) ||
        m.sku.toLowerCase().includes(q) ||
        m.batchNumber.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
      );
    });
  }, [medicines, filter, searchQuery]);

  const handleSaveForm = async (
    input: MedicineFormInput,
    editingId?: string
  ) => {
    if (editingId) {
      await onUpdateMedicine(editingId, input);
      setBannerMsg(`Updated "${input.name}" in inventory.`);
    } else {
      await onCreateMedicine(input);
      setBannerMsg(`Added "${input.name}" to inventory.`);
    }
  };

  const handleDelete = async (med: Medicine) => {
    setDeletingId(med.id);
    setErrorMsg(null);
    try {
      await onDeleteMedicine(med.id);
      setBannerMsg(`Deleted "${med.name}" from inventory.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : `Failed to delete "${med.name}".`
      );
    } finally {
      setDeletingId(null);
    }
  };

  const handleCommitCsv = async (rows: MedicineFormInput[]) => {
    setErrorMsg(null);
    const count = await onBulkImport(rows);
    setBannerMsg(`Imported ${count} medicines from CSV.`);
    return count;
  };

  const handleSeedSamples = async () => {
    setSeeding(true);
    setErrorMsg(null);
    try {
      await onLoadSamples();
      setBannerMsg('Loaded starter Pakistani pharmacy stock.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to load sample stock.'
      );
    } finally {
      setSeeding(false);
    }
  };

  const handleExportInventory = () => {
    if (medicines.length === 0) return;
    const filename = exportInventoryCsv(medicines);
    setBannerMsg(
      `Exported ${medicines.length} medicine${medicines.length === 1 ? '' : 's'} to ${filename}.`
    );
  };

  const filterButtons: Array<{
    key: InventoryFilter;
    label: string;
    count: number;
  }> = [
    { key: 'all', label: 'All Items', count: counts.all },
    { key: 'low_stock', label: 'Low Stock', count: counts.lowStock },
    {
      key: 'near_expiry',
      label: 'Expiring Soon (≤ 90 Days)',
      count: counts.nearExpiry,
    },
    { key: 'expired', label: 'Expired', count: counts.expired },
  ];

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[260px] max-w-md">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by brand, formula, SKU, or batch..."
              className="pl-10"
              aria-label="Filter inventory"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="secondary"
              disabled={medicines.length === 0 || loading}
              onClick={handleExportInventory}
            >
              <Download className="h-4 w-4 text-emerald-600" />
              Export Inventory (CSV)
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setCsvOpen(true)}
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
              Bulk CSV Import
            </Button>
            <Button
              type="button"
              onClick={() => {
                setEditingMedicine(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Add Medicine
            </Button>
          </div>
        </div>

        {/* Segmented Filter Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {filterButtons.map((btn) => {
            const active = filter === btn.key;
            return (
              <button
                key={btn.key}
                type="button"
                onClick={() => setFilter(btn.key)}
                className={`px-3.5 py-1.5 rounded-lg text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer inline-flex items-center gap-2 ${
                  active
                    ? 'bg-[#059669] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                }`}
              >
                <span>{btn.label}</span>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-xs font-semibold tabular-nums ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-white text-slate-700 border border-slate-200'
                  }`}
                >
                  {btn.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-[13px] font-medium text-red-700 flex items-center justify-between gap-2">
          <span className="break-words">{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="font-semibold underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {bannerMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[13px] font-medium text-emerald-800 flex items-center justify-between gap-2">
          <span>{bannerMsg}</span>
          <button
            type="button"
            onClick={() => setBannerMsg(null)}
            className="font-semibold underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Inventory Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="h-12 rounded-lg bg-slate-100 animate-pulse"
              />
            ))}
          </div>
        ) : medicines.length === 0 ? (
          <div className="p-10 text-center space-y-4">
            <div className="mx-auto h-12 w-12 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
              <Package className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-lg font-bold text-slate-900">
                No Medicines in Inventory
              </h3>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                Add items individually, upload a wholesale CSV sheet, or load starter
                Pakistani pharmacy medicines.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-3">
              <Button type="button" onClick={handleSeedSamples} disabled={seeding}>
                {seeding ? 'Loading...' : 'Load Sample Pakistani Stock'}
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setCsvOpen(true)}
              >
                Import CSV
              </Button>
            </div>
          </div>
        ) : filteredMedicines.length === 0 ? (
          <div className="p-10 text-center space-y-1.5">
            <p className="text-[15px] font-semibold text-slate-900">
              No items match this filter
            </p>
            <p className="text-[13px] text-slate-500">
              Clear search text or select &ldquo;All Items&rdquo; to view full stock.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 text-[13px]">
                  <th className="px-4 py-3 font-semibold">Medicine &amp; Formula</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 font-semibold">SKU / Batch</th>
                  <th className="px-4 py-3 font-semibold text-right">Price (PKR)</th>
                  <th className="px-4 py-3 font-semibold text-right">Stock</th>
                  <th className="px-4 py-3 font-semibold">Expiry Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredMedicines.map((med) => {
                  const expiry = getExpiryInfo(med.expiryDate);
                  const isLow = med.stock <= med.lowStockThreshold;
                  return (
                    <tr
                      key={med.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="px-4 py-3.5">
                        <div className="text-[15px] font-semibold text-slate-900">
                          {med.name}
                        </div>
                        <div className="text-[13px] text-slate-500">
                          {med.genericName}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-[13px] font-medium text-slate-600 whitespace-nowrap">
                        {med.category}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-slate-600">
                        <div className="font-medium text-slate-800">{med.sku}</div>
                        {med.batchNumber && (
                          <div className="text-slate-500">
                            Batch: {med.batchNumber}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right text-base font-bold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatPKR(med.price)}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-semibold ${
                            med.stock === 0
                              ? 'border-red-200 bg-red-50 text-red-700'
                              : isLow
                                ? 'border-amber-200 bg-amber-50 text-amber-800'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {med.stock} units
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="space-y-1">
                          <div className="font-mono text-xs text-slate-600 tabular-nums">
                            {med.expiryDate}
                          </div>
                          {expiry.status === 'expired' && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">
                              <XCircle className="h-3.5 w-3.5" />
                              {expiry.label}
                            </span>
                          )}
                          {expiry.status === 'near_expiry' && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
                              <AlertTriangle className="h-3.5 w-3.5" />
                              {expiry.label}
                            </span>
                          )}
                          {expiry.status === 'safe' && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Safe
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            aria-label={`Edit ${med.name}`}
                            onClick={() => {
                              setEditingMedicine(med);
                              setFormOpen(true);
                            }}
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Edit
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            aria-label={`Delete ${med.name}`}
                            disabled={deletingId === med.id}
                            onClick={() => handleDelete(med)}
                            className="text-red-600 hover:bg-red-50 hover:text-red-700 hover:border-red-200"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <MedicineFormModal
        open={formOpen}
        onOpenChange={setFormOpen}
        editingMedicine={editingMedicine}
        defaultLowStockThreshold={defaultLowStockThreshold}
        existingSkus={existingSkus}
        onSave={handleSaveForm}
      />

      <CsvImportModal
        open={csvOpen}
        onOpenChange={setCsvOpen}
        existingSkus={existingSkus}
        defaultLowStockThreshold={defaultLowStockThreshold}
        onCommitImport={handleCommitCsv}
      />
    </div>
  );
}
