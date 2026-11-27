import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  ShieldAlert,
  Stethoscope,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import type { AppTab, StoreSettings } from '../types/pharmacy';
import { Button } from './ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import { Label } from './ui/label';

export interface TroubleshootDiagnosis {
  rootCause: string;
  severity: 'low' | 'medium' | 'high';
  actionSteps: string[];
  preventionTip: string;
}

interface TroubleshooterModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialIssue?: string;
  activeTab: AppTab;
  store: StoreSettings;
  lowStockCount: number;
  expiredCount: number;
}

const QUICK_SYMPTOMS: Array<{ label: string; category: string; text: string }> = [
  {
    label: 'Checkout / Stock Blocked',
    category: 'POS Checkout',
    text: 'Checkout fails with an insufficient stock or expired medicine error even though the item is on the shelf.',
  },
  {
    label: 'Thermal 80mm/58mm Print',
    category: 'Thermal Printing',
    text: 'Thermal receipt print preview is misaligned or cutting off columns on my 58mm/80mm paper roll.',
  },
  {
    label: 'WhatsApp Bill Not Sending',
    category: 'WhatsApp Invoicing',
    text: 'The Send Bill via WhatsApp button is disabled or opens an invalid phone number format for a Pakistani mobile number.',
  },
  {
    label: 'CSV Import Rejected',
    category: 'CSV Bulk Import',
    text: 'Bulk CSV import is rejecting rows with SKU or expiry date validation errors.',
  },
  {
    label: 'Permission / Sync Error',
    category: 'Cloud Sync & Permissions',
    text: 'Getting a missing permissions or sync error when saving store settings or loading inventory.',
  },
];

export function TroubleshooterModal({
  open,
  onOpenChange,
  initialIssue,
  activeTab,
  store,
  lowStockCount,
  expiredCount,
}: TroubleshooterModalProps) {
  const [category, setCategory] = useState('POS Checkout');
  const [issueDescription, setIssueDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [diagnosis, setDiagnosis] = useState<TroubleshootDiagnosis | null>(null);

  useEffect(() => {
    if (open) {
      if (initialIssue && initialIssue.trim()) {
        setIssueDescription(initialIssue.trim());
      }
      setErrorMsg(null);
    }
  }, [open, initialIssue]);

  const handleDiagnose = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = issueDescription.trim();
    if (trimmed.length < 5) {
      setErrorMsg('Please describe the error or workflow issue (at least 5 characters).');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setDiagnosis(null);

    try {
      const currentUser = auth.currentUser;
      if (!currentUser) {
        throw new Error('You must be signed in to run AI diagnostics.');
      }
      const idToken = await currentUser.getIdToken();

      const res = await fetch('/api/troubleshoot', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          issueDescription: trimmed,
          category,
          context: {
            activeTab,
            storeName: store.pharmacyName,
            receiptWidth: store.receiptWidth,
            blockExpiredSales: store.blockExpiredSales,
            lowStockCount,
            expiredCount,
            lastError: initialIssue || '',
          },
        }),
      });

      const data = (await res.json()) as Partial<TroubleshootDiagnosis> & {
        error?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || `Diagnostic request failed (${res.status}).`);
      }

      setDiagnosis({
        rootCause: data.rootCause || 'Diagnosis unavailable.',
        severity:
          data.severity === 'high' || data.severity === 'low'
            ? data.severity
            : 'medium',
        actionSteps: Array.isArray(data.actionSteps) ? data.actionSteps : [],
        preventionTip: data.preventionTip || '',
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to reach AI diagnostic service.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2.5">
            <span className="h-8 w-8 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
              <Stethoscope className="h-4 w-4" />
            </span>
            <span>POS Workflow &amp; Checkout Troubleshooter</span>
          </DialogTitle>
          <DialogDescription>
            Describe an error message, thermal print layout issue, or checkout
            blocker for an instant root-cause diagnosis and safe resolution steps.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleDiagnose} className="space-y-4 pt-2">
          <div className="space-y-2">
            <Label>Common Pharmacy Issues (Quick Fill)</Label>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_SYMPTOMS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    setCategory(item.category);
                    setIssueDescription(item.text);
                    setErrorMsg(null);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-800 text-xs font-medium text-slate-700 transition-colors cursor-pointer"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="troubleshoot-issue">
              Describe the Error or Workflow Problem
            </Label>
            <textarea
              id="troubleshoot-issue"
              rows={4}
              maxLength={2000}
              value={issueDescription}
              onChange={(e) => setIssueDescription(e.target.value)}
              placeholder="Paste the exact error message or explain what happened at the counter (e.g., Panadol batch blocked at checkout, 58mm receipt wrapping, CSV SKU error)..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:border-emerald-600 focus-visible:ring-2 focus-visible:ring-emerald-600/20"
            />
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>
                Context attached: {store.pharmacyName} · {store.receiptWidth} ·{' '}
                {store.blockExpiredSales ? 'Expired Lock On' : 'Expired Lock Off'}
              </span>
              <span className="tabular-nums">{issueDescription.length}/2000</span>
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => onOpenChange(false)}
              disabled={loading}
            >
              Close
            </Button>
            <Button type="submit" disabled={loading || issueDescription.trim().length < 5}>
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Diagnosing...
                </>
              ) : (
                <>
                  <Stethoscope className="h-4 w-4" />
                  Diagnose Issue
                </>
              )}
            </Button>
          </div>
        </form>

        {diagnosis && (
          <div className="mt-4 rounded-xl border border-slate-200 bg-[#F8FAFC] p-5 space-y-4">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <div className="text-sm font-bold text-slate-900">
                Diagnostic Report
              </div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-xs font-semibold ${
                  diagnosis.severity === 'high'
                    ? 'border-red-200 bg-red-50 text-red-700'
                    : diagnosis.severity === 'medium'
                      ? 'border-amber-200 bg-amber-50 text-amber-800'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                }`}
              >
                {diagnosis.severity === 'high' ? (
                  <ShieldAlert className="h-3.5 w-3.5" />
                ) : diagnosis.severity === 'medium' ? (
                  <AlertTriangle className="h-3.5 w-3.5" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                {diagnosis.severity === 'high'
                  ? 'High Priority'
                  : diagnosis.severity === 'medium'
                    ? 'Medium Priority'
                    : 'Low Priority'}
              </span>
            </div>

            <div className="space-y-1">
              <div className="text-xs font-semibold text-slate-500">
                Root Cause
              </div>
              <p className="text-sm text-slate-900 leading-relaxed">
                {diagnosis.rootCause}
              </p>
            </div>

            {diagnosis.actionSteps.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-500">
                  Safe Resolution Steps
                </div>
                <ol className="space-y-2">
                  {diagnosis.actionSteps.map((step, index) => (
                    <li
                      key={index}
                      className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-800"
                    >
                      <span className="h-5 w-5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold text-xs flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        {index + 1}
                      </span>
                      <span className="leading-relaxed">{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {diagnosis.preventionTip && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900 leading-relaxed">
                <span className="font-semibold">Prevention Tip: </span>
                {diagnosis.preventionTip}
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
