export interface FaqEntry {
  question: string;
  answer: string;
}

export const PHARMACY_FAQS: FaqEntry[] = [
  {
    question:
      'Does ShifaPOS work with 80mm and 58mm thermal receipt printers in Pakistan?',
    answer:
      'Yes. ShifaPOS includes dedicated 80mm and 58mm thermal print layouts using clean print CSS, so any USB or Bluetooth thermal printer installed on Windows, macOS, or Android prints crisp pharmacy receipts without extra drivers.',
  },
  {
    question: 'How does WhatsApp billing work for pharmacy customers?',
    answer:
      "Enter the customer's 03XX mobile number at checkout and click Send WhatsApp Bill. ShifaPOS formats an itemized PKR invoice with your medical store name, batch details, discount, and net total into an instant wa.me link.",
  },
  {
    question: 'How does expiry date tracking prevent expired medicine sales?',
    answer:
      'Every batch is color-coded automatically: Red for expired batches, Amber for medicines expiring within 90 days, and Green for safe stock. When enabled in Store Settings, expired items are blocked from checkout at the counter.',
  },
  {
    question: 'Can I import my existing stock and download Excel CSV backups?',
    answer:
      'Yes. You can bulk-import medicines from a CSV spreadsheet with live validation before saving, and export your full inventory or sales history anytime as Excel-compatible UTF-8 CSV files with one click.',
  },
  {
    question:
      'How much does ShifaPOS cost compared to legacy software like Candela or Storex?',
    answer:
      'ShifaPOS runs on a 0 PKR monthly cloud stack with multi-tenant data isolation and zero annual renewal fees, saving typical single-branch Pakistani pharmacies over ₨ 60,000 in the first year compared to legacy desktop POS licenses.',
  },
];
