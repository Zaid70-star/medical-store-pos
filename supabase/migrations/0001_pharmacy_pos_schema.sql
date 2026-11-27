-- =============================================================================
-- ShifaPOS: Pakistani Pharmacy POS & Inventory Schema (PostgreSQL / Supabase)
-- Multi-tenant Row Level Security (RLS) + Atomic Checkout Stored Procedure
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- 1. Store Settings Table
CREATE TABLE IF NOT EXISTS public.store_settings (
  owner_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  pharmacy_name TEXT NOT NULL DEFAULT 'Al-Shifa Medical Store',
  tagline TEXT NOT NULL DEFAULT 'Trusted Healthcare & Medicines',
  license_number TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  receipt_footer TEXT NOT NULL DEFAULT 'Thank you for your visit! Medicines once sold cannot be returned without receipt.',
  receipt_width TEXT NOT NULL DEFAULT '80mm' CHECK (receipt_width IN ('80mm', '58mm')),
  default_low_stock_threshold INTEGER NOT NULL DEFAULT 10 CHECK (default_low_stock_threshold >= 1),
  block_expired_sales BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Medicines Inventory Table
CREATE TABLE IF NOT EXISTS public.medicines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 150),
  generic_name TEXT NOT NULL CHECK (char_length(generic_name) BETWEEN 1 AND 150),
  category TEXT NOT NULL CHECK (
    category IN ('Tablets', 'Syrups', 'Injections', 'Drops', 'Inhalers', 'Surgical', 'Capsules', 'Creams', 'Other')
  ),
  sku TEXT NOT NULL CHECK (char_length(sku) BETWEEN 1 AND 64),
  batch_number TEXT NOT NULL DEFAULT '',
  expiry_date DATE NOT NULL,
  price NUMERIC(12, 2) NOT NULL CHECK (price >= 0),
  stock INTEGER NOT NULL CHECK (stock >= 0),
  low_stock_threshold INTEGER NOT NULL DEFAULT 10 CHECK (low_stock_threshold >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (owner_id, sku)
);

CREATE INDEX IF NOT EXISTS idx_medicines_owner_id ON public.medicines (owner_id);
CREATE INDEX IF NOT EXISTS idx_medicines_expiry_date ON public.medicines (owner_id, expiry_date);
CREATE INDEX IF NOT EXISTS idx_medicines_owner_sku ON public.medicines (owner_id, lower(sku));
CREATE INDEX IF NOT EXISTS idx_medicines_name_trgm ON public.medicines USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_medicines_generic_trgm ON public.medicines USING gin (generic_name gin_trgm_ops);

-- 3. Sales Header Table
CREATE TABLE IF NOT EXISTS public.sales (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  invoice_number TEXT NOT NULL,
  customer_name TEXT NOT NULL DEFAULT 'Walk-in Customer',
  customer_phone TEXT NOT NULL DEFAULT '',
  subtotal NUMERIC(12, 2) NOT NULL CHECK (subtotal >= 0),
  discount_type TEXT NOT NULL DEFAULT 'fixed' CHECK (discount_type IN ('percent', 'fixed')),
  discount_value NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_value >= 0),
  discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  total_amount NUMERIC(12, 2) NOT NULL CHECK (total_amount >= 0),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('Cash', 'Debit/Credit Card', 'EasyPaisa / JazzCash')),
  item_count INTEGER NOT NULL CHECK (item_count >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (owner_id, invoice_number)
);

CREATE INDEX IF NOT EXISTS idx_sales_owner_created ON public.sales (owner_id, created_at DESC);

-- 4. Sale Line Items Table
CREATE TABLE IF NOT EXISTS public.sale_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sale_id UUID NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  medicine_id UUID REFERENCES public.medicines(id) ON DELETE SET NULL,
  medicine_name TEXT NOT NULL,
  generic_name TEXT NOT NULL,
  sku TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity >= 1),
  unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
  line_total NUMERIC(12, 2) NOT NULL CHECK (line_total >= 0)
);

CREATE INDEX IF NOT EXISTS idx_sale_items_sale_id ON public.sale_items (sale_id);
CREATE INDEX IF NOT EXISTS idx_sale_items_owner_id ON public.sale_items (owner_id);

-- =============================================================================
-- Row Level Security (RLS) Multi-Tenant Policies
-- =============================================================================

ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medicines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_items ENABLE ROW LEVEL SECURITY;

-- Store Settings Policies
CREATE POLICY "store_settings_owner_all"
  ON public.store_settings
  FOR ALL
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

-- Auto-create default store settings when a new pharmacy owner signs up
CREATE OR REPLACE FUNCTION public.handle_new_store_owner()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.store_settings (owner_id, pharmacy_name)
  VALUES (NEW.id, 'My Pharmacy')
  ON CONFLICT (owner_id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_store_settings ON auth.users;
CREATE TRIGGER on_auth_user_created_store_settings
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_store_owner();

-- Medicines Policies
CREATE POLICY "medicines_owner_all"
  ON public.medicines
  FOR ALL
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

-- Sales Policies
CREATE POLICY "sales_owner_select"
  ON public.sales
  FOR SELECT
  USING (owner_id = auth.uid());

CREATE POLICY "sales_owner_insert"
  ON public.sales
  FOR INSERT
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY "sales_owner_delete"
  ON public.sales
  FOR DELETE
  USING (owner_id = auth.uid());

-- Sale Items Policies
CREATE POLICY "sale_items_owner_select"
  ON public.sale_items
  FOR SELECT
  USING (owner_id = auth.uid());

CREATE POLICY "sale_items_owner_insert"
  ON public.sale_items
  FOR INSERT
  WITH CHECK (
    owner_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.sales s
      WHERE s.id = sale_items.sale_id AND s.owner_id = auth.uid()
    )
  );

CREATE POLICY "sale_items_owner_delete"
  ON public.sale_items
  FOR DELETE
  USING (owner_id = auth.uid());

-- =============================================================================
-- Atomic POS Checkout Stored Procedure (Row-Level Locking & Stock Verification)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.process_pos_checkout(
  p_invoice_number TEXT,
  p_customer_name TEXT,
  p_customer_phone TEXT,
  p_discount_type TEXT,
  p_discount_value NUMERIC,
  p_payment_method TEXT,
  p_block_expired BOOLEAN,
  p_items JSONB -- Array of {"medicine_id": "uuid", "quantity": 2}
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner_id UUID := auth.uid();
  v_sale_id UUID;
  v_item JSONB;
  v_med RECORD;
  v_qty INTEGER;
  v_subtotal NUMERIC(12, 2) := 0;
  v_discount_amount NUMERIC(12, 2) := 0;
  v_total_amount NUMERIC(12, 2) := 0;
  v_item_count INTEGER := 0;
BEGIN
  IF v_owner_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Cart cannot be empty';
  END IF;

  -- First pass: Lock rows in consistent order, validate stock & expiry, compute subtotal
  FOR v_item IN
    SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := (v_item->>'quantity')::INTEGER;
    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'Invalid item quantity';
    END IF;

    SELECT * INTO v_med
    FROM public.medicines
    WHERE id = (v_item->>'medicine_id')::UUID
      AND owner_id = v_owner_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Medicine % not found or unauthorized', (v_item->>'medicine_id');
    END IF;

    IF p_block_expired AND v_med.expiry_date < CURRENT_DATE THEN
      RAISE EXCEPTION 'Cannot sell expired medicine: % (expired %)', v_med.name, v_med.expiry_date;
    END IF;

    IF v_med.stock < v_qty THEN
      RAISE EXCEPTION 'Insufficient stock for % (available: %, requested: %)', v_med.name, v_med.stock, v_qty;
    END IF;

    v_subtotal := v_subtotal + (v_med.price * v_qty);
    v_item_count := v_item_count + v_qty;
  END LOOP;

  -- Compute discount safely
  IF p_discount_type = 'percent' THEN
    v_discount_amount := ROUND((v_subtotal * LEAST(GREATEST(p_discount_value, 0), 100)) / 100.0, 2);
  ELSE
    v_discount_amount := LEAST(GREATEST(p_discount_value, 0), v_subtotal);
  END IF;

  v_total_amount := GREATEST(v_subtotal - v_discount_amount, 0);

  -- Create sale header
  INSERT INTO public.sales (
    owner_id, invoice_number, customer_name, customer_phone,
    subtotal, discount_type, discount_value, discount_amount,
    total_amount, payment_method, item_count
  ) VALUES (
    v_owner_id,
    p_invoice_number,
    COALESCE(NULLIF(TRIM(p_customer_name), ''), 'Walk-in Customer'),
    COALESCE(TRIM(p_customer_phone), ''),
    v_subtotal,
    p_discount_type,
    p_discount_value,
    v_discount_amount,
    v_total_amount,
    p_payment_method,
    v_item_count
  )
  RETURNING id INTO v_sale_id;

  -- Second pass: Decrement stock & insert sale_items
  FOR v_item IN
    SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := (v_item->>'quantity')::INTEGER;

    UPDATE public.medicines
    SET stock = stock - v_qty,
        updated_at = NOW()
    WHERE id = (v_item->>'medicine_id')::UUID
      AND owner_id = v_owner_id
    RETURNING * INTO v_med;

    INSERT INTO public.sale_items (
      owner_id, sale_id, medicine_id, medicine_name,
      generic_name, sku, quantity, unit_price, line_total
    ) VALUES (
      v_owner_id, v_sale_id, v_med.id, v_med.name,
      v_med.generic_name, v_med.sku, v_qty, v_med.price, (v_med.price * v_qty)
    );
  END LOOP;

  RETURN v_sale_id;
END;
$$;
