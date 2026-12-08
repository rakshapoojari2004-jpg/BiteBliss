-- ============================================================================
-- Bite & Bliss — Phase 3 Staff Panel & Operational Management Migration
-- File         : database_phase3_migration.sql
-- Target       : Supabase PostgreSQL 15+ (extends Phase 1 & Phase 2 schemas)
-- Purpose      : Additive staff permissions, role-permission mappings,
--                staff_tasks table, order assignment & COD columns,
--                least-privilege RLS policies, and role-enforced RPCs.
--
-- EXECUTION NOTES:
-- 1. Run this script ONCE in Supabase Dashboard -> SQL Editor AFTER
--    database_setup.sql (and database_phase2_migration.sql).
-- 2. Safe and non-destructive: preserves all existing tables and data.
-- ============================================================================


-- ============================================================================
-- SECTION 1: ADDITIVE COLUMNS ON ORDERS & PROFILE SELF-SERVICE
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'bakery_staff_id'
  ) THEN
    ALTER TABLE public.orders
      ADD COLUMN bakery_staff_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'preparation_notes'
  ) THEN
    ALTER TABLE public.orders
      ADD COLUMN preparation_notes TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'delivery_notes'
  ) THEN
    ALTER TABLE public.orders
      ADD COLUMN delivery_notes TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'cod_collected_by'
  ) THEN
    ALTER TABLE public.orders
      ADD COLUMN cod_collected_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'cod_collected_at'
  ) THEN
    ALTER TABLE public.orders
      ADD COLUMN cod_collected_at TIMESTAMPTZ;
  END IF;
END $$;


-- ============================================================================
-- SECTION 2: STAFF TASKS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.staff_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL CHECK (char_length(trim(title)) >= 2),
  description TEXT,
  task_type TEXT NOT NULL DEFAULT 'general' CHECK (task_type IN ('preparation', 'verification', 'delivery', 'inventory', 'general')),
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'cancelled')),
  assigned_to UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  assigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  related_order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  due_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  completion_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_staff_tasks_assigned_status ON public.staff_tasks (assigned_to, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_bakery_staff ON public.orders (bakery_staff_id, order_status);
CREATE INDEX IF NOT EXISTS idx_orders_assigned_staff ON public.orders (assigned_staff_id, order_status);

DROP TRIGGER IF EXISTS trg_staff_tasks_updated_at ON public.staff_tasks;
CREATE TRIGGER trg_staff_tasks_updated_at
  BEFORE UPDATE ON public.staff_tasks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();


-- ============================================================================
-- SECTION 3: CUSTOMIZABLE ROLES, GRANULAR PERMISSIONS & ROLE MAPPINGS
-- ============================================================================
-- Allow custom role codes in public.roles beyond the initial app_role enum
DROP FUNCTION IF EXISTS public.admin_manage_staff_role(UUID, public.app_role, BOOLEAN, BOOLEAN);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'roles' AND column_name = 'code' AND udt_name = 'app_role'
  ) THEN
    ALTER TABLE public.roles ALTER COLUMN code TYPE TEXT USING code::text;
  END IF;
END $$;

-- Recreate admin_manage_staff_role accepting TEXT role_code (supports built-in & custom roles)
CREATE OR REPLACE FUNCTION public.admin_manage_staff_role(
  p_target_user_id UUID,
  p_role_code TEXT,
  p_assign BOOLEAN,
  p_is_active BOOLEAN DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role_id SMALLINT;
  v_admin_count INTEGER;
  v_prev_active BOOLEAN;
BEGIN
  IF NOT public.has_permission('staff.manage') THEN
    RAISE EXCEPTION 'Forbidden: missing staff.manage permission';
  END IF;

  SELECT id INTO v_role_id
  FROM public.roles
  WHERE code = lower(trim(p_role_code));

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid role code: %', p_role_code;
  END IF;

  SELECT is_active INTO v_prev_active
  FROM public.profiles
  WHERE id = p_target_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target profile not found';
  END IF;

  -- Prevent removing or deactivating the last active admin
  IF (lower(trim(p_role_code)) = 'admin' AND p_assign = false) OR (p_is_active = false) THEN
    SELECT count(DISTINCT ur.user_id) INTO v_admin_count
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    JOIN public.profiles p ON p.id = ur.user_id
    WHERE r.code = 'admin'
      AND p.is_active = true
      AND ur.user_id <> p_target_user_id;

    IF v_admin_count = 0 THEN
      IF EXISTS (
        SELECT 1 FROM public.user_roles ur
        JOIN public.roles r ON r.id = ur.role_id
        WHERE ur.user_id = p_target_user_id AND r.code = 'admin'
      ) THEN
        RAISE EXCEPTION 'Cannot deactivate or remove the last active Admin account';
      END IF;
    END IF;
  END IF;

  IF p_assign THEN
    INSERT INTO public.user_roles (user_id, role_id, assigned_by)
    VALUES (p_target_user_id, v_role_id, auth.uid())
    ON CONFLICT (user_id, role_id) DO NOTHING;
  ELSE
    DELETE FROM public.user_roles
    WHERE user_id = p_target_user_id AND role_id = v_role_id;
  END IF;

  IF p_is_active IS NOT NULL THEN
    UPDATE public.profiles
    SET is_active = p_is_active
    WHERE id = p_target_user_id;
  END IF;

  INSERT INTO public.audit_logs (
    actor_user_id, action, entity_type, entity_id, before_data, after_data
  )
  VALUES (
    auth.uid(),
    'staff.role_updated',
    'profiles',
    p_target_user_id::text,
    jsonb_build_object('is_active', v_prev_active),
    jsonb_build_object('role_code', lower(trim(p_role_code)), 'assigned', p_assign, 'is_active', COALESCE(p_is_active, v_prev_active))
  );

  RETURN jsonb_build_object('ok', true);
END;
$$;

-- Seed additional specialized bakery staff roles
INSERT INTO public.roles (code, name, description, is_staff_role) VALUES
  ('pastry_chef', 'Pastry & Custom Cake Chef', 'Artisanal cake preparation, custom messages, and photo cake finishing', true),
  ('inventory_clerk', 'Inventory & Stock Clerk', 'Stock monitoring, restock/wastage adjustments, and supplier coordination', true),
  ('dispatch_coordinator', 'Dispatch Coordinator', 'Assigns orders to bakery & delivery staff and tracks delivery slots', true),
  ('customer_support', 'Customer Support Specialist', 'Order status assistance and read-only customer lookup', true)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.permissions (code, module, description) VALUES
  ('staff_portal.access', 'staff_portal', 'Access the dedicated Staff Operational Panel'),
  ('preparation.view', 'preparation', 'View bakery preparation queue and custom cake details'),
  ('preparation.manage', 'preparation', 'Update order preparation status (confirmed -> preparing -> ready)'),
  ('deliveries.view', 'deliveries', 'View assigned deliveries and delivery fulfilment details'),
  ('deliveries.manage', 'deliveries', 'Update delivery outcomes and record COD collection'),
  ('deliveries.assign', 'deliveries', 'Assign bakery and delivery staff to orders'),
  ('tasks.view', 'tasks', 'View assigned operational tasks'),
  ('tasks.manage', 'tasks', 'Create, assign, and manage staff operational tasks'),
  ('reports.operational.view', 'reports', 'View operational production and fulfilment reports'),
  ('staff_activity.view_own', 'activity', 'View own operational activity history')
ON CONFLICT (code) DO NOTHING;

-- Grant ALL permissions to Admin
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.code = 'admin'
ON CONFLICT DO NOTHING;

-- Grant operational staff permissions to Manager
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.code IN (
  'staff_portal.access',
  'preparation.view', 'preparation.manage',
  'deliveries.view', 'deliveries.manage', 'deliveries.assign',
  'tasks.view', 'tasks.manage',
  'reports.operational.view',
  'staff_activity.view_own'
)
WHERE r.code = 'manager'
ON CONFLICT DO NOTHING;

-- Bakery Staff: strictly kitchen preparation, inventory view, tasks, notifications, own activity
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.code IN (
  'staff_portal.access',
  'preparation.view', 'preparation.manage',
  'products.view',
  'inventory.view',
  'tasks.view',
  'notifications.view',
  'staff_activity.view_own'
)
WHERE r.code = 'bakery_staff'
ON CONFLICT DO NOTHING;

-- Order Handler: order verification, staff assignment, customer lookup, inventory view, tasks, operational reports
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.code IN (
  'staff_portal.access',
  'orders.view', 'orders.manage',
  'preparation.view',
  'deliveries.view', 'deliveries.assign',
  'customers.view',
  'inventory.view',
  'tasks.view', 'tasks.manage',
  'notifications.view', 'notifications.manage',
  'reports.operational.view',
  'staff_activity.view_own'
)
WHERE r.code = 'order_handler'
ON CONFLICT DO NOTHING;

-- Delivery Staff: strictly assigned deliveries, COD collection, assigned tasks, notifications, own activity
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.code IN (
  'staff_portal.access',
  'deliveries.view', 'deliveries.manage',
  'tasks.view',
  'notifications.view',
  'staff_activity.view_own'
)
WHERE r.code = 'delivery_staff'
ON CONFLICT DO NOTHING;

-- Specialized Bakery Roles Permissions
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.code IN (
  'staff_portal.access', 'preparation.view', 'preparation.manage',
  'products.view', 'inventory.view', 'tasks.view', 'notifications.view', 'staff_activity.view_own'
)
WHERE r.code = 'pastry_chef'
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.code IN (
  'staff_portal.access', 'inventory.view', 'inventory.adjust',
  'products.view', 'suppliers.view', 'tasks.view', 'notifications.view', 'staff_activity.view_own'
)
WHERE r.code = 'inventory_clerk'
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.code IN (
  'staff_portal.access', 'orders.view', 'deliveries.view', 'deliveries.assign', 'deliveries.manage',
  'tasks.view', 'tasks.manage', 'notifications.view', 'reports.operational.view', 'staff_activity.view_own'
)
WHERE r.code = 'dispatch_coordinator'
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.code IN (
  'staff_portal.access', 'orders.view', 'customers.view', 'deliveries.view',
  'tasks.view', 'notifications.view', 'staff_activity.view_own'
)
WHERE r.code = 'customer_support'
ON CONFLICT DO NOTHING;

-- Admin-only RPC to create custom roles or update role permissions
CREATE OR REPLACE FUNCTION public.admin_save_role_and_permissions(
  p_code TEXT,
  p_name TEXT,
  p_description TEXT DEFAULT NULL,
  p_is_staff_role BOOLEAN DEFAULT true,
  p_permission_codes TEXT[] DEFAULT '{}'::text[]
)
RETURNS public.roles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_code TEXT := lower(regexp_replace(trim(COALESCE(p_code, '')), '[^a-z0-9_]+', '_', 'g'));
  v_role public.roles;
BEGIN
  IF NOT public.has_role('admin') THEN
    RAISE EXCEPTION 'Forbidden: only Admin may create or edit role definitions and permissions';
  END IF;

  IF char_length(v_clean_code) < 2 OR char_length(trim(COALESCE(p_name, ''))) < 2 THEN
    RAISE EXCEPTION 'Valid role code and role name are required';
  END IF;

  INSERT INTO public.roles (code, name, description, is_staff_role)
  VALUES (v_clean_code, trim(p_name), NULLIF(trim(COALESCE(p_description, '')), ''), COALESCE(p_is_staff_role, true))
  ON CONFLICT (code) DO UPDATE
    SET name = EXCLUDED.name,
        description = EXCLUDED.description,
        is_staff_role = EXCLUDED.is_staff_role
  RETURNING * INTO v_role;

  IF v_clean_code <> 'admin' THEN
    DELETE FROM public.role_permissions WHERE role_id = v_role.id;
    IF cardinality(p_permission_codes) > 0 THEN
      INSERT INTO public.role_permissions (role_id, permission_id)
      SELECT v_role.id, p.id
      FROM public.permissions p
      WHERE p.code = ANY(p_permission_codes)
      ON CONFLICT DO NOTHING;
    END IF;
  END IF;

  INSERT INTO public.audit_logs (
    actor_user_id, action, entity_type, entity_id, after_data
  )
  VALUES (
    auth.uid(),
    'role.saved',
    'roles',
    v_role.code,
    jsonb_build_object('name', v_role.name, 'is_staff_role', v_role.is_staff_role, 'permissions', p_permission_codes)
  );

  RETURN v_role;
END;
$$;


-- ============================================================================
-- SECTION 4: ROLE-ENFORCED OPERATIONAL RPC FUNCTIONS (SECURITY DEFINER)
-- ============================================================================

-- Safe staff directory summary for assignment dropdowns (no sensitive notes)
CREATE OR REPLACE FUNCTION public.get_active_staff_members()
RETURNS TABLE (
  id UUID,
  full_name TEXT,
  email TEXT,
  roles TEXT[]
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    p.id,
    p.full_name,
    p.email,
    array_agg(DISTINCT r.code::text ORDER BY r.code::text) AS roles
  FROM public.profiles p
  JOIN public.user_roles ur ON ur.user_id = p.id
  JOIN public.roles r ON r.id = ur.role_id
  WHERE p.is_active = true
    AND r.is_staff_role = true
    AND public.has_permission('staff_portal.access')
  GROUP BY p.id, p.full_name, p.email
  ORDER BY p.full_name;
$$;

-- Role-constrained order status transition RPC for staff operations
CREATE OR REPLACE FUNCTION public.staff_update_order_status(
  p_order_id UUID,
  p_new_status public.order_status,
  p_note TEXT DEFAULT NULL
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_order public.orders;
  v_updated public.orders;
  v_allowed BOOLEAN := false;
BEGIN
  IF v_uid IS NULL OR NOT public.has_permission('staff_portal.access') THEN
    RAISE EXCEPTION 'Forbidden: active staff access required';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  IF v_order.order_status = p_new_status THEN
    RETURN v_order;
  END IF;

  -- Admin / Manager / Order Handler with orders.manage
  IF public.has_permission('orders.manage') THEN
    v_allowed := true;
  ELSE
    -- Bakery staff: confirmed -> preparing -> ready (or placed -> confirmed if unassigned/prep allowed? Strictly confirmed->preparing->ready)
    IF public.has_permission('preparation.manage') THEN
      IF (v_order.order_status = 'confirmed' AND p_new_status = 'preparing')
         OR (v_order.order_status = 'preparing' AND p_new_status = 'ready') THEN
        v_allowed := true;
      END IF;
    END IF;

    -- Delivery staff: assigned order only: ready -> out_for_delivery, out_for_delivery -> completed | delivery_failed
    IF NOT v_allowed AND public.has_permission('deliveries.manage') AND v_order.assigned_staff_id = v_uid THEN
      IF (v_order.order_status = 'ready' AND v_order.fulfilment_type = 'delivery' AND p_new_status = 'out_for_delivery')
         OR (v_order.order_status = 'out_for_delivery' AND p_new_status IN ('completed', 'delivery_failed')) THEN
        v_allowed := true;
      END IF;
    END IF;
  END IF;

  IF NOT v_allowed THEN
    RAISE EXCEPTION 'Forbidden: your role is not permitted to transition order from "%" to "%"', v_order.order_status, p_new_status;
  END IF;

  UPDATE public.orders
  SET order_status = p_new_status,
      preparation_notes = CASE
        WHEN public.has_permission('preparation.manage') AND p_note IS NOT NULL AND trim(p_note) <> ''
        THEN trim(p_note)
        ELSE preparation_notes
      END,
      delivery_notes = CASE
        WHEN public.has_permission('deliveries.manage') AND NOT public.has_permission('orders.manage') AND p_note IS NOT NULL AND trim(p_note) <> ''
        THEN trim(p_note)
        ELSE delivery_notes
      END
  WHERE id = p_order_id
  RETURNING * INTO v_updated;

  INSERT INTO public.order_status_history (
    order_id, from_status, to_status, note, changed_by
  )
  VALUES (
    p_order_id, v_order.order_status, p_new_status, NULLIF(trim(COALESCE(p_note, '')), ''), v_uid
  );

  INSERT INTO public.audit_logs (
    actor_user_id, action, entity_type, entity_id, before_data, after_data
  )
  VALUES (
    v_uid,
    'staff.order_status_updated',
    'orders',
    p_order_id::text,
    jsonb_build_object('order_status', v_order.order_status),
    jsonb_build_object('order_status', p_new_status, 'note', p_note)
  );

  RETURN v_updated;
END;
$$;

-- Assign bakery or delivery staff to an order
CREATE OR REPLACE FUNCTION public.staff_assign_order(
  p_order_id UUID,
  p_delivery_staff_id UUID DEFAULT NULL,
  p_bakery_staff_id UUID DEFAULT NULL
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_order public.orders;
  v_updated public.orders;
BEGIN
  IF NOT (public.has_permission('deliveries.assign') OR public.has_permission('orders.manage')) THEN
    RAISE EXCEPTION 'Forbidden: missing deliveries.assign or orders.manage permission';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  UPDATE public.orders
  SET assigned_staff_id = p_delivery_staff_id,
      bakery_staff_id = p_bakery_staff_id
  WHERE id = p_order_id
  RETURNING * INTO v_updated;

  IF p_delivery_staff_id IS NOT NULL AND p_delivery_staff_id IS DISTINCT FROM v_order.assigned_staff_id THEN
    INSERT INTO public.notifications (recipient_user_id, title, message, notification_type, entity_type, entity_id)
    VALUES (
      p_delivery_staff_id,
      format('Delivery Assigned: %s', v_order.order_number),
      format('You have been assigned delivery for order %s (%s).', v_order.order_number, COALESCE(v_order.scheduled_date::text, 'Standard')),
      'delivery',
      'orders',
      p_order_id
    );
  END IF;

  IF p_bakery_staff_id IS NOT NULL AND p_bakery_staff_id IS DISTINCT FROM v_order.bakery_staff_id THEN
    INSERT INTO public.notifications (recipient_user_id, title, message, notification_type, entity_type, entity_id)
    VALUES (
      p_bakery_staff_id,
      format('Preparation Assigned: %s', v_order.order_number),
      format('Order %s has been assigned to you for preparation.', v_order.order_number),
      'preparation',
      'orders',
      p_order_id
    );
  END IF;

  INSERT INTO public.audit_logs (
    actor_user_id, action, entity_type, entity_id, before_data, after_data
  )
  VALUES (
    v_uid,
    'staff.order_assigned',
    'orders',
    p_order_id::text,
    jsonb_build_object('assigned_staff_id', v_order.assigned_staff_id, 'bakery_staff_id', v_order.bakery_staff_id),
    jsonb_build_object('assigned_staff_id', p_delivery_staff_id, 'bakery_staff_id', p_bakery_staff_id)
  );

  RETURN v_updated;
END;
$$;

-- Record Cash on Delivery collection (restricted to COD orders)
CREATE OR REPLACE FUNCTION public.staff_collect_cod_payment(
  p_order_id UUID,
  p_note TEXT DEFAULT 'Cash collected on delivery'
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_order public.orders;
  v_updated public.orders;
BEGIN
  IF v_uid IS NULL OR NOT (public.has_permission('deliveries.manage') OR public.has_permission('orders.manage')) THEN
    RAISE EXCEPTION 'Forbidden: missing deliveries.manage or orders.manage permission';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  IF NOT public.has_permission('orders.manage') AND v_order.assigned_staff_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'Forbidden: you may only update COD collection on orders assigned to you';
  END IF;

  IF v_order.payment_method <> 'cod' THEN
    RAISE EXCEPTION 'Only Cash on Delivery orders can be marked as COD collected';
  END IF;

  IF v_order.payment_status = 'cod_collected' THEN
    RETURN v_order;
  END IF;

  UPDATE public.orders
  SET payment_status = 'cod_collected',
      cod_collected_by = v_uid,
      cod_collected_at = now(),
      delivery_notes = COALESCE(NULLIF(trim(p_note), ''), delivery_notes)
  WHERE id = p_order_id
  RETURNING * INTO v_updated;

  INSERT INTO public.audit_logs (
    actor_user_id, action, entity_type, entity_id, before_data, after_data
  )
  VALUES (
    v_uid,
    'staff.cod_collected',
    'orders',
    p_order_id::text,
    jsonb_build_object('payment_status', v_order.payment_status),
    jsonb_build_object('payment_status', 'cod_collected', 'note', p_note)
  );

  RETURN v_updated;
END;
$$;

-- Staff task status update RPC
CREATE OR REPLACE FUNCTION public.staff_update_task_status(
  p_task_id UUID,
  p_status TEXT,
  p_completion_note TEXT DEFAULT NULL
)
RETURNS public.staff_tasks
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_task public.staff_tasks;
  v_updated public.staff_tasks;
BEGIN
  IF v_uid IS NULL OR NOT public.has_permission('tasks.view') THEN
    RAISE EXCEPTION 'Forbidden: tasks.view permission required';
  END IF;

  SELECT * INTO v_task FROM public.staff_tasks WHERE id = p_task_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Task not found';
  END IF;

  IF NOT public.has_permission('tasks.manage') AND v_task.assigned_to IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'Forbidden: you can only update tasks assigned to you';
  END IF;

  UPDATE public.staff_tasks
  SET status = p_status,
      completion_note = COALESCE(NULLIF(trim(COALESCE(p_completion_note, '')), ''), completion_note),
      completed_at = CASE WHEN p_status = 'completed' THEN now() ELSE NULL END
  WHERE id = p_task_id
  RETURNING * INTO v_updated;

  INSERT INTO public.audit_logs (
    actor_user_id, action, entity_type, entity_id, before_data, after_data
  )
  VALUES (
    v_uid,
    'staff.task_status_updated',
    'staff_tasks',
    p_task_id::text,
    jsonb_build_object('status', v_task.status),
    jsonb_build_object('status', p_status, 'note', p_completion_note)
  );

  RETURN v_updated;
END;
$$;

-- Operational Report RPC (excludes sensitive revenue unless orders.view/reports permitted)
CREATE OR REPLACE FUNCTION public.get_staff_operational_report(
  p_from_date DATE DEFAULT (CURRENT_DATE - 30),
  p_to_date DATE DEFAULT CURRENT_DATE
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_status_counts JSONB;
  v_fulfilment_counts JSONB;
  v_task_counts JSONB;
  v_total_orders INTEGER;
  v_cod_collected_count INTEGER;
BEGIN
  IF NOT public.has_permission('reports.operational.view') THEN
    RAISE EXCEPTION 'Forbidden: reports.operational.view permission required';
  END IF;

  SELECT count(*) INTO v_total_orders
  FROM public.orders
  WHERE created_at::date BETWEEN p_from_date AND p_to_date;

  SELECT COALESCE(jsonb_object_agg(order_status::text, cnt), '{}'::jsonb) INTO v_status_counts
  FROM (
    SELECT order_status, count(*) AS cnt
    FROM public.orders
    WHERE created_at::date BETWEEN p_from_date AND p_to_date
    GROUP BY order_status
  ) s;

  SELECT COALESCE(jsonb_object_agg(fulfilment_type::text, cnt), '{}'::jsonb) INTO v_fulfilment_counts
  FROM (
    SELECT fulfilment_type, count(*) AS cnt
    FROM public.orders
    WHERE created_at::date BETWEEN p_from_date AND p_to_date
    GROUP BY fulfilment_type
  ) f;

  SELECT count(*) INTO v_cod_collected_count
  FROM public.orders
  WHERE created_at::date BETWEEN p_from_date AND p_to_date
    AND payment_status = 'cod_collected';

  SELECT COALESCE(jsonb_object_agg(status, cnt), '{}'::jsonb) INTO v_task_counts
  FROM (
    SELECT status, count(*) AS cnt
    FROM public.staff_tasks
    WHERE created_at::date BETWEEN p_from_date AND p_to_date
    GROUP BY status
  ) t;

  RETURN jsonb_build_object(
    'from_date', p_from_date,
    'to_date', p_to_date,
    'total_orders', v_total_orders,
    'status_counts', v_status_counts,
    'fulfilment_counts', v_fulfilment_counts,
    'cod_collected_count', v_cod_collected_count,
    'task_counts', v_task_counts
  );
END;
$$;


-- ============================================================================
-- SECTION 5: RLS ENABLEMENT & LEAST-PRIVILEGE POLICIES FOR STAFF
-- ============================================================================
ALTER TABLE public.staff_tasks ENABLE ROW LEVEL SECURITY;

-- Staff Tasks
DROP POLICY IF EXISTS "staff_tasks_view" ON public.staff_tasks;
CREATE POLICY "staff_tasks_view"
  ON public.staff_tasks FOR SELECT TO authenticated
  USING (
    public.has_permission('tasks.manage')
    OR (public.has_permission('tasks.view') AND assigned_to = auth.uid())
  );

DROP POLICY IF EXISTS "staff_tasks_manage" ON public.staff_tasks;
CREATE POLICY "staff_tasks_manage"
  ON public.staff_tasks FOR ALL TO authenticated
  USING (public.has_permission('tasks.manage'))
  WITH CHECK (public.has_permission('tasks.manage'));

-- Extend Orders & Order Items SELECT for bakery_staff (preparation queue only)
DROP POLICY IF EXISTS "orders_staff_preparation_view" ON public.orders;
CREATE POLICY "orders_staff_preparation_view"
  ON public.orders FOR SELECT TO authenticated
  USING (
    public.has_permission('preparation.view')
    AND order_status IN ('confirmed', 'preparing', 'ready', 'ready_for_pickup', 'out_for_delivery')
  );

DROP POLICY IF EXISTS "order_items_staff_preparation_view" ON public.order_items;
CREATE POLICY "order_items_staff_preparation_view"
  ON public.order_items FOR SELECT TO authenticated
  USING (
    public.has_permission('preparation.view')
    AND EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id
        AND o.order_status IN ('confirmed', 'preparing', 'ready', 'ready_for_pickup', 'out_for_delivery')
    )
  );

-- Extend Order Status History SELECT for assigned delivery_staff & preparation.view staff
DROP POLICY IF EXISTS "order_status_history_staff_view" ON public.order_status_history;
CREATE POLICY "order_status_history_staff_view"
  ON public.order_status_history FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id
        AND (
          (public.has_permission('deliveries.view') AND o.assigned_staff_id = auth.uid())
          OR (public.has_permission('preparation.view') AND o.order_status IN ('confirmed', 'preparing', 'ready'))
        )
    )
  );

-- Allow bakery_staff (preparation.view) to read custom-cake reference images
DROP POLICY IF EXISTS "storage_custom_cake_staff_prep_read" ON storage.objects;
CREATE POLICY "storage_custom_cake_staff_prep_read"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'custom-cake-uploads'
    AND public.has_permission('preparation.view')
  );

-- Allow staff to read ONLY their own audit_logs entries
DROP POLICY IF EXISTS "audit_logs_staff_own_view" ON public.audit_logs;
CREATE POLICY "audit_logs_staff_own_view"
  ON public.audit_logs FOR SELECT TO authenticated
  USING (
    public.has_permission('staff_activity.view_own')
    AND actor_user_id = auth.uid()
  );

-- Allow staff with notifications.view to mark their own notifications as read
DROP POLICY IF EXISTS "notifications_staff_update_own" ON public.notifications;
CREATE POLICY "notifications_staff_update_own"
  ON public.notifications FOR UPDATE TO authenticated
  USING (
    public.has_permission('staff_portal.access')
    AND (recipient_user_id = auth.uid() OR (recipient_user_id IS NULL AND public.has_permission('notifications.manage')))
  )
  WITH CHECK (
    public.has_permission('staff_portal.access')
    AND (recipient_user_id = auth.uid() OR (recipient_user_id IS NULL AND public.has_permission('notifications.manage')))
  );

-- Staff portal access follows roles flagged in Admin → Staff & Roles (is_staff_role).
-- The customer role is never returned in staff_roles.
CREATE OR REPLACE FUNCTION public.get_my_access_profile()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_profile JSONB;
  v_roles JSONB;
  v_staff_roles JSONB;
  v_perms JSONB;
BEGIN
  IF v_uid IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT to_jsonb(p.*)
  INTO v_profile
  FROM public.profiles p
  WHERE p.id = v_uid;

  SELECT COALESCE(jsonb_agg(DISTINCT r.code::text), '[]'::jsonb)
  INTO v_roles
  FROM public.user_roles ur
  JOIN public.roles r ON r.id = ur.role_id
  WHERE ur.user_id = v_uid;

  SELECT COALESCE(jsonb_agg(DISTINCT r.code::text), '[]'::jsonb)
  INTO v_staff_roles
  FROM public.user_roles ur
  JOIN public.roles r ON r.id = ur.role_id
  WHERE ur.user_id = v_uid
    AND r.is_staff_role = true
    AND r.code::text <> 'customer';

  SELECT COALESCE(jsonb_agg(DISTINCT perm.code), '[]'::jsonb)
  INTO v_perms
  FROM public.user_roles ur
  JOIN public.role_permissions rp ON rp.role_id = ur.role_id
  JOIN public.permissions perm ON perm.id = rp.permission_id
  WHERE ur.user_id = v_uid;

  RETURN jsonb_build_object(
    'profile', v_profile,
    'roles', v_roles,
    'staff_roles', v_staff_roles,
    'permissions', v_perms
  );
END;
$$;
