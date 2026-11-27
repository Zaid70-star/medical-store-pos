import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
} from 'lucide-react';
import {
  generateSampleCsv,
  REQUIRED_CSV_HEADERS,
  validateMedicineCsv,
} from '../lib/csv';
import { formatPKR } from '../lib/utils';
import type { CsvValidationResult, MedicineFormInput } from '../types/pharmacy';
import { Button } from './ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';

interface CsvImportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingSkus: Set<string>;
  defaultLowStockThreshold: number;
  onCommitImport: (rows: MedicineFormInput[]) => Promise<number>;
}

export function CsvImportModal({
  open,
  onOpenChange,
  existingSkus,
  defaultLowStockThreshold,
  onCommitImport,
}: CsvImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [validation, setValidation] = useState<CsvValidationResult | null>(null);
  const [importing, setImporting] = useState(false);
  const [commitError, setCommitError] = useState<string | null>(null);

  const resetState = () => {
    setFileName('');
    setValidation(null);
    setCommitError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      resetState();
    }
    onOpenChange(nextOpen);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setCommitError(null);
    try {
      const text = await file.text();
      const result = validateMedicineCsv(
        text,
        existingSkus,
        defaultLowStockThreshold
      );
      setValidation(result);
    } catch (err) {
      setValidation(null);
      setCommitError(
        err instanceof Error ? err.message : 'Unable to read selected CSV file.'
      );
    }
  };

  const handleDownloadSample = () => {
    const csv = generateSampleCsv();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'shifapos_sample_medicines.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImport = async () => {
    if (!validation || validation.validRows.length === 0) return;
    setImporting(true);
    setCommitError(null);
    try {
      await onCommitImport(validation.validRows);
      handleOpenChange(false);
    } catch (err) {
      setCommitError(
        err instanceof Error ? err.message : 'Failed to commit CSV import.'
      );
    } finally {
      setImporting(false);
    }
  };

  const invalidCount = validation
    ? validation.rows.filter((r) => r.errors.length > 0).length
    : 0;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Bulk CSV Medicine Import</DialogTitle>
          <DialogDescription>
            Upload an RFC 4180 <code className="font-mono">.csv</code> file to preview and
            validate items before saving to inventory.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-slate-900">
                Required CSV Headers
              </span>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={handleDownloadSample}
              >
                <Download className="h-3.5 w-3.5" />
                Download Sample CSV
              </Button>
            </div>
            <div className="font-mono text-xs text-slate-700 bg-white border border-slate-200 rounded-lg px-3 py-2 overflow-x-auto">
              {REQUIRED_CSV_HEADERS.join(', ')} (optional: batch_number, low_stock_threshold)
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileChange}
              className="hidden"
              id="csv-file-upload"
            />
            <Button
              type="button"
              variant="secondary"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="h-4 w-4 text-emerald-600" />
              {fileName ? 'Choose Different CSV' : 'Select .CSV File'}
            </Button>
            {fileName && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
                <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                {fileName}
              </span>
            )}
          </div>

          {validation && validation.headerErrors.length > 0 && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>{validation.headerErrors.join(' ')}</div>
            </div>
          )}

          {validation && validation.rows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3 text-xs font-medium">
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {validation.validRows.length} Valid Ready
                </span>
                {invalidCount > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-red-700">
                    <AlertCircle className="h-3.5 w-3.5" />
                    {invalidCount} Rows with Errors (skipped)
                  </span>
                )}
              </div>

              <div className="max-h-72 overflow-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold">Row</th>
                      <th className="px-3 py-2.5 font-semibold">Medicine</th>
                      <th className="px-3 py-2.5 font-semibold">SKU</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Price</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Stock</th>
                      <th className="px-3 py-2.5 font-semibold">Expiry</th>
                      <th className="px-3 py-2.5 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {validation.rows.map((row) => {
                      const hasErr = row.errors.length > 0;
                      return (
                        <tr
                          key={row.rowNumber}
                          className={hasErr ? 'bg-red-50/50' : 'hover:bg-slate-50'}
                        >
                          <td className="px-3 py-2 font-mono tabular-nums text-slate-500">
                            {row.rowNumber}
                          </td>
                          <td className="px-3 py-2">
                            <div className="font-semibold text-slate-900">
                              {row.data?.name || row.raw.name || '—'}
                            </div>
                            <div className="text-xs text-slate-500">
                              {row.data?.genericName || row.raw.generic_name || '—'}
                            </div>
                          </td>
                          <td className="px-3 py-2 font-mono text-slate-700">
                            {row.data?.sku || row.raw.sku || '—'}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold tabular-nums text-slate-900">
                            {row.data ? formatPKR(row.data.price) : row.raw.price || '—'}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">
                            {row.data ? row.data.stock : row.raw.stock || '—'}
                          </td>
                          <td className="px-3 py-2 font-mono tabular-nums text-slate-600">
                            {row.data?.expiryDate || row.raw.expiry_date || '—'}
                          </td>
                          <td className="px-3 py-2">
                            {hasErr ? (
                              <span className="text-red-700 font-medium">
                                {row.errors.join(' ')}
                              </span>
                            ) : (
                              <span className="text-emerald-700 font-semibold">
                                Valid
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {commitError && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{commitError}</span>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="secondary"
            onClick={() => handleOpenChange(false)}
            disabled={importing}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!validation || validation.validRows.length === 0 || importing}
            onClick={handleImport}
          >
            {importing
              ? 'Importing...'
              : `Import ${validation?.validRows.length || 0} Valid Medicines`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
