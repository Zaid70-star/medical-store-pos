import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response } from 'express';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

interface FirebaseAppletConfig {
  apiKey?: string;
  projectId?: string;
}

interface TroubleshootContext {
  activeTab?: string;
  storeName?: string;
  receiptWidth?: string;
  blockExpiredSales?: boolean;
  lowStockCount?: number;
  expiredCount?: number;
  lastError?: string;
}

interface VerifiedCaller {
  uid: string;
  email: string;
}

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = import.meta.dirname;

function loadFirebaseApiKey(): string {
  const configPath = path.resolve(ROOT_DIR, 'firebase-applet-config.json');
  if (!fs.existsSync(configPath)) return '';
  try {
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as FirebaseAppletConfig;
    return typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '';
  } catch {
    return '';
  }
}

const FIREBASE_API_KEY = loadFirebaseApiKey();

async function verifyFirebaseAuth(req: Request): Promise<VerifiedCaller> {
  const authHeader = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(authHeader);
  if (!match || !match[1]) {
    throw new HttpError(401, 'Authentication required. Please sign in again.');
  }

  const idToken = match[1].trim();
  if (!idToken || idToken.length > 8192) {
    throw new HttpError(401, 'Invalid authentication token.');
  }

  if (!FIREBASE_API_KEY) {
    throw new HttpError(500, 'Firebase configuration is unavailable on the server.');
  }

  const lookupRes = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_API_KEY)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
      signal: AbortSignal.timeout(10000),
    }
  );

  if (!lookupRes.ok) {
    throw new HttpError(401, 'Session expired or invalid. Please sign in again.');
  }

  const data = (await lookupRes.json()) as {
    users?: Array<{
      localId?: string;
      email?: string;
      emailVerified?: boolean;
      disabled?: boolean;
    }>;
  };

  const user = data.users?.[0];
  if (!user || !user.localId || user.disabled) {
    throw new HttpError(401, 'Account unavailable or unauthorized.');
  }
  if (!user.emailVerified) {
    throw new HttpError(403, 'Please verify your email address before using AI diagnostics.');
  }

  return {
    uid: user.localId,
    email: user.email || '',
  };
}

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function sanitizeText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function getGenAiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new HttpError(
      503,
      'Gemini API key is not configured. Add GEMINI_API_KEY in Settings > Secrets to enable AI diagnostics.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));
  app.use((err: unknown, _req: Request, res: Response, next: express.NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      return res.status(400).json({ error: 'Invalid JSON request body.' });
    }
    return next(err);
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });

  app.post('/api/troubleshoot', async (req: Request, res: Response) => {
    try {
      await verifyFirebaseAuth(req);

      const body = (req.body || {}) as {
        issueDescription?: unknown;
        category?: unknown;
        context?: TroubleshootContext;
      };

      const issueDescription = sanitizeText(body.issueDescription, 2000);
      if (issueDescription.length < 5) {
        return res.status(400).json({
          error: 'Please describe the issue or paste the error message (at least 5 characters).',
        });
      }

      const category = sanitizeText(body.category, 80) || 'General POS Workflow';
      const ctx = body.context || {};
      const safeContextSummary = [
        `Active Screen: ${sanitizeText(ctx.activeTab, 40) || 'unknown'}`,
        `Store Name: ${sanitizeText(ctx.storeName, 120) || 'Not set'}`,
        `Receipt Width: ${ctx.receiptWidth === '58mm' ? '58mm' : '80mm'}`,
        `Block Expired Sales: ${Boolean(ctx.blockExpiredSales)}`,
        `Low Stock Items: ${Number.isFinite(ctx.lowStockCount) ? Number(ctx.lowStockCount) : 0}`,
        `Expired Batches: ${Number.isFinite(ctx.expiredCount) ? Number(ctx.expiredCount) : 0}`,
        ctx.lastError ? `Observed Error: ${sanitizeText(ctx.lastError, 400)}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const ai = getGenAiClient();

      const prompt = [
        `Category: ${category}`,
        `Pharmacy Context:\n${safeContextSummary}`,
        `Staff Issue Report:\n${issueDescription}`,
      ].join('\n\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction: [
            'You are a senior Technical Support Engineer for ShifaPOS, a Pakistani Medical Store & Pharmacy POS application.',
            'Key application behaviors:',
            '- Currency is Pakistani Rupee (PKR / ₨).',
            '- Checkout runs an atomic transaction that checks live stock and blocks expired batches when blockExpiredSales is enabled in Store Settings.',
            '- Thermal receipts use @media print CSS for 80mm or 58mm roll widths via browser window.print().',
            '- WhatsApp billing normalizes Pakistani mobile numbers (03XXXXXXXXX -> 923XXXXXXXXX) into wa.me links.',
            '- Bulk CSV import requires headers: name, generic_name, category, sku, price, stock, expiry_date (YYYY-MM-DD) with unique SKUs.',
            '- Inventory & Sales CSV export generates Excel-compatible UTF-8 BOM RFC-4180 CSV files in the browser.',
            '- Data is isolated per verified ownerId account in Firestore.',
            'Diagnose the exact root cause concisely and provide 3 to 5 safe, actionable steps pharmacy staff can follow right now without risking inventory or financial data integrity.',
          ].join(' '),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              rootCause: {
                type: Type.STRING,
                description: 'Clear 1-2 sentence explanation of the most likely root cause.',
              },
              severity: {
                type: Type.STRING,
                description: 'Severity level: low, medium, or high.',
              },
              actionSteps: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3 to 5 clear, safe, step-by-step troubleshooting instructions.',
              },
              preventionTip: {
                type: Type.STRING,
                description: 'One concise tip to prevent the issue from recurring.',
              },
            },
            required: ['rootCause', 'severity', 'actionSteps', 'preventionTip'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        return res.status(502).json({
          error: 'AI diagnostic service returned an empty response. Please try again.',
        });
      }

      const parsed = JSON.parse(rawText) as {
        rootCause?: string;
        severity?: string;
        actionSteps?: string[];
        preventionTip?: string;
      };

      const normalizedSeverity =
        parsed.severity === 'high' || parsed.severity === 'medium' || parsed.severity === 'low'
          ? parsed.severity
          : 'medium';

      return res.json({
        rootCause: parsed.rootCause || 'Unable to determine root cause.',
        severity: normalizedSeverity,
        actionSteps: Array.isArray(parsed.actionSteps) ? parsed.actionSteps.slice(0, 6) : [],
        preventionTip: parsed.preventionTip || '',
      });
    } catch (err: unknown) {
      if (err instanceof HttpError) {
        return res.status(err.status).json({ error: err.message });
      }
      const message = err instanceof Error ? err.message : 'Unexpected diagnostic error.';
      const status =
        message.includes('PERMISSION_DENIED') || message.includes('API_KEY_INVALID')
          ? 403
          : message.includes('RESOURCE_EXHAUSTED')
            ? 429
            : 500;
      return res.status(status).json({ error: message });
    }
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ShifaPOS server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ShifaPOS server:', err);
  process.exit(1);
});
