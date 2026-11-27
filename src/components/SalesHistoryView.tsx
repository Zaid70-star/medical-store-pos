import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Printer,
  ReceiptText,
  Search,
  Trash2,
} from 'lucide-react';
import { exportSalesCsv } from '../lib/exportCsv';
import { formatPKR } from '../lib/utils';
import type { PaymentMethod, Sale, SaleItem } from '../types/pharmacy';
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

interface SalesHistoryViewProps {
  sales: Sale[];
  loading: boolean;
  onViewReceipt: (sale: Sale) => Promise<void>;
  onFetchSaleItems?: (saleId: string) => Promise<SaleItem[]>;
  onClearSalesData: () => Promise<number>;
}

export function SalesHistoryView({
  sales,
  loading,
  onViewReceipt,
  onFetchSaleItems,
  onClearSalesData,
}: SalesHistoryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<'All' | PaymentMethod>(
    'All'
  );
  const [openingSaleId, setOpeningSaleId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [clearing, setClearing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const itemsCacheRef = useRef<Record<string, SaleItem[]>>({});

  const filteredSales = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sales.filter((s) => {
      if (paymentFilter !== 'All' && s.paymentMethod !== paymentFilter) {
        return false;
      }
      if (!q) return true;
      return (
        s.invoiceNumber.toLowerCase().includes(q) ||
        s.customerName.toLowerCase().includes(q) ||
        s.customerPhone.toLowerCase().includes(q)
      );
    });
  }, [sales, searchQuery, paymentFilter]);

  const totalRevenue = useMemo(
    () => filteredSales.reduce((acc, s) => acc + s.totalAmount, 0),
    [filteredSales]
  );

  const handleOpenReceipt = async (sale: Sale) => {
    setOpeningSaleId(sale.id);
    setErrorMsg(null);
    try {
      await onViewReceipt(sale);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to load receipt items.'
      );
    } finally {
      setOpeningSaleId(null);
    }
  };

  const handleExportSales = async () => {
    if (sales.length === 0 || exporting) return;
    setExporting(true);
    setErrorMsg(null);
    try {
      const itemsBySaleId: Record<string, SaleItem[]> = {
        ...itemsCacheRef.current,
      };

      if (onFetchSaleItems) {
        const missingIds = sales
          .map((s) => s.id)
          .filter((id) => !itemsBySaleId[id]);
        const chunkSize = 8;
        for (let i = 0; i < missingIds.length; i += chunkSize) {
          const batchIds = missingIds.slice(i, i + chunkSize);
          const results = await Promise.allSettled(
            batchIds.map(async (saleId) => ({
              saleId,
              items: await onFetchSaleItems(saleId),
            }))
          );
          for (const res of results) {
            if (res.status === 'fulfilled' && res.value.items.length > 0) {
              itemsBySaleId[res.value.saleId] = res.value.items;
              itemsCacheRef.current[res.value.saleId] = res.value.items;
            }
          }
        }
      }

      const filename = exportSalesCsv(sales, itemsBySaleId);
      setStatusMsg(
        `Exported ${sales.length} sale${sales.length === 1 ? '' : 's'} to ${filename}.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to export sales CSV.'
      );
    } finally {
      setExporting(false);
    }
  };

  const handleConfirmClear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (confirmText.trim() !== 'CONFIRM') return;
    setClearing(true);
    setErrorMsg(null);
    try {
      const deletedCount = await onClearSalesData();
      itemsCacheRef.current = {};
      setClearModalOpen(false);
      setConfirmText('');
      setStatusMsg(
        `Cleared ${deletedCount} sales invoice${deletedCount === 1 ? '' : 's'}. Medicine inventory was not modified.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to clear sales history.'
      );
      setClearModalOpen(false);
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Invoice #, Customer Name, or Phone..."
              className="pl-10"
              aria-label="Search sales history"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-[13px]">
              <span className="text-slate-500">Filtered Total: </span>
              <span className="font-bold text-slate-900 tabular-nums">
                {formatPKR(totalRevenue)}
              </span>
            </div>

            <Button
              type="button"
              variant="secondary"
              disabled={sales.length === 0 || loading || exporting}
              onClick={handleExportSales}
            >
              <Download className="h-4 w-4 text-emerald-600" />
              {exporting ? 'Exporting...' : 'Export Sales (CSV)'}
            </Button>

            <Button
              type="button"
              variant="outline"
              disabled={sales.length === 0}
              onClick={() => {
                setConfirmText('');
                setClearModalOpen(true);
              }}
              className="text-red-600 hover:bg-red-50 hover:text-red-700 hover:border-red-200"
            >
              <Trash2 className="h-4 w-4" />
              Reset / Clear Sales Data
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            ['All', 'Cash', 'Debit/Credit Card', 'EasyPaisa / JazzCash'] as const
          ).map((method) => {
            const active = paymentFilter === method;
            return (
              <button
                key={method}
                type="button"
                onClick={() => setPaymentFilter(method)}
                className={`px-3.5 py-1.5 rounded-lg text-[13px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#059669] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                }`}
              >
                {method === 'EasyPaisa / JazzCash' ? 'Mobile Wallet' : method}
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

      {statusMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[13px] font-medium text-emerald-800 flex items-center justify-between gap-2">
          <span>{statusMsg}</span>
          <button
            type="button"
            onClick={() => setStatusMsg(null)}
            className="font-semibold underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Sales Table */}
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
        ) : sales.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <div className="mx-auto h-12 w-12 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
              <ReceiptText className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-bold text-slate-900">
              No Sales Recorded Yet
            </h3>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              Completed invoices from the Live Counter will appear here for thermal
              re-printing and WhatsApp sharing.
            </p>
          </div>
        ) : filteredSales.length === 0 ? (
          <div className="p-10 text-center space-y-1.5">
            <p className="text-[15px] font-semibold text-slate-900">
              No matching invoices
            </p>
            <p className="text-[13px] text-slate-500">
              Adjust your search query or payment method filter.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 text-[13px]">
                  <th className="px-4 py-3 font-semibold">Date &amp; Time</th>
                  <th className="px-4 py-3 font-semibold">Invoice ID</th>
                  <th className="px-4 py-3 font-semibold">Customer</th>
                  <th className="px-4 py-3 font-semibold text-right">Items</th>
                  <th className="px-4 py-3 font-semibold">Payment</th>
                  <th className="px-4 py-3 font-semibold text-right">Total (PKR)</th>
                  <th className="px-4 py-3 font-semibold text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSales.map((sale) => (
                  <tr key={sale.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3.5 text-[13px] text-slate-600 whitespace-nowrap tabular-nums">
                      {sale.createdAt
                        ? sale.createdAt.toLocaleString('en-PK', {
                            year: 'numeric',
                            month: 'short',
                            day: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : 'Pending...'}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                      {sale.invoiceNumber}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="text-[15px] font-semibold text-slate-900">
                        {sale.customerName}
                      </div>
                      {sale.customerPhone && (
                        <div className="font-mono text-xs text-slate-500">
                          {sale.customerPhone}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-slate-800">
                      {sale.itemCount}
                    </td>
                    <td className="px-4 py-3.5 text-[13px] font-medium text-slate-700 whitespace-nowrap">
                      {sale.paymentMethod === 'EasyPaisa / JazzCash'
                        ? 'Mobile Wallet'
                        : sale.paymentMethod}
                    </td>
                    <td className="px-4 py-3.5 text-right text-base font-bold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatPKR(sale.totalAmount)}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={openingSaleId === sale.id}
                        onClick={() => handleOpenReceipt(sale)}
                      >
                        <Printer className="h-3.5 w-3.5 text-emerald-600" />
                        {openingSaleId === sale.id ? 'Loading...' : 'View / Print'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Secure Clear Sales Data Modal */}
      <Dialog open={clearModalOpen} onOpenChange={setClearModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <AlertTriangle className="h-5 w-5" />
              Clear All Sales History
            </DialogTitle>
            <DialogDescription>
              This permanently deletes all {sales.length} past sales invoices and line
              items. Your medicine inventory and stock counts will remain untouched.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleConfirmClear} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label htmlFor="clear-confirm-input">
                Type <span className="font-mono font-bold text-red-600">CONFIRM</span>{' '}
                to proceed
              </Label>
              <Input
                id="clear-confirm-input"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                placeholder="CONFIRM"
                className="font-mono"
                autoComplete="off"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setClearModalOpen(false)}
                disabled={clearing}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={confirmText.trim() !== 'CONFIRM' || clearing}
              >
                {clearing ? 'Clearing Sales...' : 'Delete All Sales Records'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
