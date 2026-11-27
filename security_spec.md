# Security Specification — Pharmacy POS & Inventory

## 1. Data Invariants
1. **Strict Tenant Isolation**: Every document in `/medicines/{medicineId}`, `/sales/{saleId}`, `/sales/{saleId}/items/{itemId}`, and `/storeSettings/{ownerId}` MUST carry `ownerId == request.auth.uid` and only be readable, listable, or writable by that verified owner (`request.auth.token.email_verified == true`).
2. **Immutable Ownership & Timestamps**: `ownerId` and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` MUST equal `request.time`.
3. **Positive Financial & Stock Integrity**: `price >= 0`, `stock >= 0`, `lowStockThreshold >= 0`, `quantity >= 1`, `totalAmount >= 0`. Stock decrement during POS checkout cannot increase stock or go negative.
4. **Master Gate & Atomic Line Items**: A `SaleItem` under `/sales/{saleId}/items/{itemId}` cannot be created unless its parent `/sales/{saleId}` exists (or existsAfter in the same atomic transaction) and belongs to `request.auth.uid`, with `saleId` matching the path parameter.
5. **No Shadow Fields**: Every collection enforces `keys().hasAll(...) && keys().hasOnly(...)` on create and `affectedKeys().hasOnly(...)` on update.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Identity Spoofing on Medicine Create**: Authenticated user A submits `/medicines/med1` with `ownerId: "user_B"`.
2. **Unverified Email Bypass**: Authenticated user with `email_verified: false` attempts to create `/medicines/med1`.
3. **Shadow Field Injection on Medicine**: Owner submits `/medicines/med1` with extra field `isApprovedByAdmin: true`.
4. **Invalid Path ID Poisoning**: Owner attempts write to `/medicines/invalid$id..with.dots` or a 200-character ID.
5. **Negative Stock Manipulation**: Owner attempts to set `stock: -5` or `price: -100` on `/medicines/med1`.
6. **Bad Expiry Format Injection**: Owner sets `expiryDate: "tomorrow"` instead of `YYYY-MM-DD`.
7. **Timestamp Forgery**: Owner sends client-forged `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
8. **Cross-Tenant List Scraping**: User B runs `list` on `/medicines` or `/sales` without `where("ownerId", "==", userB)`.
9. **Ownership Transfer on Update**: Owner A tries to update `/medicines/med1` changing `ownerId` to `"user_B"`.
10. **Immutable Sale Tampering**: Owner A tries to `update` a finalized `/sales/sale1` invoice total or discount.
11. **Orphaned SaleItem Creation**: Owner A creates `/sales/nonexistent_sale/items/item1` without a matching parent sale in the transaction.
12. **Cross-Tenant StoreSettings Hijack**: User A attempts to read or write `/storeSettings/user_B`.
