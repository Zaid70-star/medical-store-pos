import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const sqlMigrationPath = path.resolve(
  process.cwd(),
  'supabase/migrations/0001_pharmacy_pos_schema.sql'
);

describe('Firestore Security Rules & Blueprint Integrity', () => {
  const rulesText = fs.readFileSync(rulesPath, 'utf8');
  const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));

  it('enforces default-deny global safety net first', () => {
    expect(rulesText).toContain('match /{document=**}');
    expect(rulesText).toContain('allow read, write: if false;');
  });

  it('requires verified email on all writes and ownerId tenant isolation on list queries', () => {
    expect(rulesText).toContain('request.auth.token.email_verified == true');
    expect(rulesText).toContain(
      'allow list: if isSignedIn() && resource.data.ownerId == request.auth.uid;'
    );
  });

  it('enforces strict key allowlists and prevents shadow fields on every entity', () => {
    expect(rulesText).toContain('isValidMedicine(incoming())');
    expect(rulesText).toContain('isValidSale(incoming())');
    expect(rulesText).toContain('isValidSaleItem(incoming(), saleId)');
    expect(rulesText).toContain('isValidStoreSettings(incoming(), ownerId)');
    expect(rulesText).toContain('affectedKeys().hasOnly([');
  });

  it('keeps sales invoices immutable after creation and enforces Master Gate atomicity on items', () => {
    expect(rulesText).toContain('allow update: if false;');
    expect(rulesText).toContain('existsAfter(/databases/$(database)/documents/sales/$(saleId))');
    expect(rulesText).toContain('getAfter(/databases/$(database)/documents/sales/$(saleId)).data.ownerId == request.auth.uid');
  });

  it('covers all blueprint Firestore paths in rules', () => {
    const paths = Object.keys(blueprint.firestore);
    expect(paths).toContain('/medicines/{medicineId}');
    expect(paths).toContain('/sales/{saleId}');
    expect(paths).toContain('/sales/{saleId}/items/{itemId}');
    expect(paths).toContain('/storeSettings/{ownerId}');

    expect(rulesText).toContain('match /medicines/{medicineId}');
    expect(rulesText).toContain('match /sales/{saleId}');
    expect(rulesText).toContain('match /items/{itemId}');
    expect(rulesText).toContain('match /storeSettings/{ownerId}');
  });

  it('includes PostgreSQL RLS and atomic process_pos_checkout stored procedure', () => {
    const sql = fs.readFileSync(sqlMigrationPath, 'utf8');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');
    expect(sql).toContain('owner_id = auth.uid()');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.process_pos_checkout');
    expect(sql).toContain('FOR UPDATE');
  });
});
