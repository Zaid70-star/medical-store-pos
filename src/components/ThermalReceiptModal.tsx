import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, MessageCircle, Printer } from 'lucide-react';
import {
  buildWhatsAppInvoiceMessage,
  buildWhatsAppInvoiceUrl,
  formatPKR,
} from '../lib/utils';
import type { SaleWithItems, StoreSettings } from '../types/pharmacy';
import { Button } from './ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import { Input } from './ui/input';
import { Label } from './ui/label';

interface ThermalReceiptModalProps {
  sale: SaleWithItems | null;
  store: StoreSettings;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ThermalReceiptModal({
  sale,
  store,
  open,
  onOpenChange,
}: ThermalReceiptModalProps) {
  const [paperWidth, setPaperWidth] = useState<'80mm' | '58mm'>(
    store.receiptWidth || '80mm'
  );
  const [phoneInput, setPhoneInput] = useState('');
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setPaperWidth(store.receiptWidth || '80mm');
  }, [store.receiptWidth]);

  useEffect(() => {
    if (sale) {
      setPhoneInput(sale.customerPhone || '');
      setCopied(false);
    }
  }, [sale]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  if (!sale) return null;

  const dateText = sale.createdAt
    ? sale.createdAt.toLocaleString('en-PK', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
    : new Date().toLocaleString('en-PK');

  const waMessage = buildWhatsAppInvoiceMessage({
    store,
    invoiceNumber: sale.invoiceNumber,
    customerName: sale.customerName,
    dateText,
    items: sale.items,
    subtotal: sale.subtotal,
    discountAmount: sale.discountAmount,
    totalAmount: sale.totalAmount,
    paymentMethod: sale.paymentMethod,
  });

  const waUrl = buildWhatsAppInvoiceUrl(phoneInput, waMessage);

  const handleCopyText = async () => {
    try {
      if (!navigator.clipboard?.writeText) return;
      await navigator.clipboard.writeText(waMessage);
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader className="no-print">
          <DialogTitle>Invoice &amp; Thermal Receipt</DialogTitle>
          <DialogDescription>
            Preview for {paperWidth} thermal roll printer or send directly via WhatsApp.
          </DialogDescription>
        </DialogHeader>

        <div className="no-print flex flex-wrap items-end justify-between gap-3 pt-2 pb-3 border-b border-slate-200">
          <div className="space-y-1.5">
            <Label>Thermal Roll Width</Label>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setPaperWidth('80mm')}
                className={`px-3 py-1 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                  paperWidth === '80mm'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                80mm Standard
              </button>
              <button
                type="button"
                onClick={() => setPaperWidth('58mm')}
                className={`px-3 py-1 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                  paperWidth === '58mm'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                58mm Compact
              </button>
            </div>
          </div>

          <div className="flex-1 min-w-[200px] space-y-1.5">
            <Label htmlFor="receipt-wa-phone">WhatsApp Number (PK)</Label>
            <Input
              id="receipt-wa-phone"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="e.g. 03001234567"
              className="h-9 min-h-[36px] font-mono text-xs"
            />
          </div>
        </div>

        {/* Printable Thermal Receipt Surface */}
        <div className="flex justify-center py-4 bg-slate-50 rounded-xl border border-slate-200">
          <div
            className={`thermal-receipt-print-area ${
              paperWidth === '58mm'
                ? 'receipt-58mm w-[235px]'
                : 'receipt-80mm w-[315px]'
            } bg-white text-slate-950 font-mono text-[11px] leading-snug p-4 border border-dashed border-slate-400 shadow-xs`}
          >
            <div className="text-center border-b border-dashed border-slate-400 pb-2.5 mb-2.5 space-y-0.5">
              <div className="text-sm font-bold uppercase tracking-tight">
                {store.pharmacyName}
              </div>
              {store.tagline && <div className="text-[10px]">{store.tagline}</div>}
              {store.address && <div className="text-[10px]">{store.address}</div>}
              {(store.phone || store.licenseNumber) && (
                <div className="text-[10px]">
                  {store.phone ? `Tel: ${store.phone}` : ''}
                  {store.phone && store.licenseNumber ? ' | ' : ''}
                  {store.licenseNumber ? `Lic: ${store.licenseNumber}` : ''}
                </div>
              )}
            </div>

            <div className="border-b border-dashed border-slate-400 pb-2 mb-2 space-y-0.5 text-[10px]">
              <div className="flex justify-between gap-2">
                <span>INV #:</span>
                <span className="font-bold">{sale.invoiceNumber}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>DATE:</span>
                <span>{dateText}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>CUSTOMER:</span>
                <span className="font-semibold text-right truncate max-w-[160px]">
                  {sale.customerName}
                </span>
              </div>
              {phoneInput && (
                <div className="flex justify-between gap-2">
                  <span>PHONE:</span>
                  <span>{phoneInput}</span>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <span>PAYMENT:</span>
                <span className="font-semibold">{sale.paymentMethod}</span>
              </div>
            </div>

            <table className="w-full text-[10px] border-collapse mb-2">
              <thead>
                <tr className="border-b border-slate-900 text-left">
                  <th className="py-1 font-bold">ITEM</th>
                  <th className="py-1 text-right font-bold">QTY</th>
                  <th className="py-1 text-right font-bold">RATE</th>
                  <th className="py-1 text-right font-bold">TOTAL</th>
                </tr>
              </thead>
              <tbody>
                {sale.items.map((item) => (
                  <tr
                    key={item.id}
                    className="border-b border-dotted border-slate-300 align-top"
                  >
                    <td className="py-1 pr-1 break-words max-w-[120px]">
                      <div className="font-semibold">{item.medicineName}</div>
                    </td>
                    <td className="py-1 text-right tabular-nums whitespace-nowrap">
                      {item.quantity}
                    </td>
                    <td className="py-1 text-right tabular-nums whitespace-nowrap">
                      {item.unitPrice.toLocaleString('en-US')}
                    </td>
                    <td className="py-1 text-right font-semibold tabular-nums whitespace-nowrap">
                      {item.lineTotal.toLocaleString('en-US')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="border-t border-dashed border-slate-400 pt-2 space-y-1 text-[11px]">
              <div className="flex justify-between">
                <span>SUBTOTAL ({sale.itemCount} items)</span>
                <span className="tabular-nums">{formatPKR(sale.subtotal)}</span>
              </div>
              {sale.discountAmount > 0 && (
                <div className="flex justify-between">
                  <span>
                    DISCOUNT
                    {sale.discountType === 'percent'
                      ? ` (${sale.discountValue}%)`
                      : ''}
                  </span>
                  <span className="tabular-nums">
                    -{formatPKR(sale.discountAmount)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-xs font-bold border-t border-slate-900 pt-1.5 mt-1">
                <span>NET TOTAL</span>
                <span className="tabular-nums">{formatPKR(sale.totalAmount)}</span>
              </div>
            </div>

            <div className="border-t border-dashed border-slate-400 mt-3 pt-2.5 text-center text-[10px] leading-tight">
              {store.receiptFooter ||
                'Thank you for your visit! Medicines once sold cannot be returned without receipt.'}
            </div>
          </div>
        </div>

        <div className="no-print flex flex-wrap items-center justify-between gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={handleCopyText}>
            {copied ? (
              <Check className="h-4 w-4 text-emerald-600" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
            {copied ? 'Copied Bill' : 'Copy Text'}
          </Button>

          <div className="flex flex-wrap items-center gap-2">
            {waUrl ? (
              <Button asChild variant="secondary">
                <a href={waUrl} target="_blank" rel="noopener noreferrer">
                  <MessageCircle className="h-4 w-4 text-emerald-600" />
                  Send Bill via WhatsApp
                </a>
              </Button>
            ) : (
              <Button
                type="button"
                variant="secondary"
                disabled
                title="Enter a valid Pakistani mobile number above (e.g. 03001234567)"
              >
                <MessageCircle className="h-4 w-4 text-slate-400" />
                Enter Phone for WhatsApp
              </Button>
            )}

            <Button type="button" onClick={() => window.print()}>
              <Printer className="h-4 w-4" />
              Print Thermal Receipt
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
