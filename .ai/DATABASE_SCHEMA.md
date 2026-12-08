# DATABASE SCHEMA — Bite & Bliss

**Last updated:** 2026-12-03  
**Consolidated SQL File:** `database_setup.sql` (Project Root)  
**Target Engine:** Supabase PostgreSQL 15+

---

## 1. Schema Principles
- **Single Consolidated File:** All extensions, types, tables, constraints, triggers, functions, RLS policies, storage bucket setup, safe seed records, and verification queries reside in `database_setup.sql` in 30 numbered sections.
- **Monetary Precision:** All currency fields use `NUMERIC(12, 2)` (never `FLOAT` or `REAL`). Currency defaults to `'INR'` via `business_settings`.
- **No Fake Auth Users:** `profiles.id` references `auth.users(id)`. No SQL inserts fake users into `auth.users`.
- **Non-Recursive RLS:** Policies call `SECURITY DEFINER` helpers (`public.is_active_user()`, `public.has_role(text)`, `public.has_any_role(text[])`, `public.has_permission(text)`) with `SET search_path = public`.
- **Historical Snapshot Integrity:** `orders`, `order_items`, `order_status_history`, `invoices`, and `invoice_items` store full snapshot fields so edits to products, SKUs, variants, suppliers, tax configs, or business settings never rewrite history.

---

## 2. Tables Overview (Grouped by SQL Section)

### Section 3: Custom Enum Types
- `public.app_role`: `'admin'`, `'manager'`, `'bakery_staff'`, `'order_handler'`, `'delivery_staff'`, `'customer'`
- `public.discount_type`: `'percentage'`, `'fixed_amount'`
- `public.stock_movement_type`: `'initial'`, `'restock'`, `'sale'`, `'reservation'`, `'release'`, `'adjustment'`, `'wastage'`, `'return'`
- `public.order_status`: `'placed'`, `'confirmed'`, `'preparing'`, `'ready'`, `'out_for_delivery'`, `'ready_for_pickup'`, `'completed'`, `'cancelled'`, `'payment_pending'`, `'payment_failed'`, `'refund_pending'`, `'refunded'`, `'delivery_failed'`
- `public.fulfilment_type`: `'delivery'`, `'pickup'`
- `public.payment_method_type`: `'razorpay'`, `'cod'`, `'manual_offline'`
- `public.payment_status_type`: `'pending'`, `'authorized'`, `'paid'`, `'failed'`, `'refund_pending'`, `'refunded'`, `'cod_pending'`, `'cod_collected'`
- `public.tax_component_type`: `'CGST'`, `'SGST'`, `'IGST'`, `'NONE'`

### Sections 4–5: Profiles, Roles & Permissions
1. **`profiles`** (`id UUID PK -> auth.users`, `full_name`, `email`, `phone`, `avatar_url`, `is_active`, `notes`, `created_at`, `updated_at`)
2. **`roles`** (`id SMALLSERIAL PK`, `code app_role UNIQUE`, `name`, `description`, `is_staff_role`, `created_at`)
3. **`user_roles`** (`user_id UUID -> profiles`, `role_id SMALLINT -> roles`, `assigned_by -> profiles`, `assigned_at`, `PK(user_id, role_id)`)
4. **`permissions`** (`id SMALLSERIAL PK`, `code TEXT UNIQUE`, `module`, `description`)
5. **`role_permissions`** (`role_id SMALLINT -> roles`, `permission_id SMALLINT -> permissions`, `PK(role_id, permission_id)`)

### Section 6: Brand & Business Settings
6. **`business_settings`** (`id UUID PK`, `singleton_key TEXT UNIQUE DEFAULT 'default'`, `store_name`, `brand_tagline`, `brand_description`, `logo_url`, `logo_storage_path`, `contact_email`, `contact_phone`, `business_address`, `city`, `state`, `postal_code`, `country DEFAULT 'India'`, `currency_code DEFAULT 'INR'`, `currency_symbol DEFAULT '₹'`, `timezone DEFAULT 'Asia/Kolkata'`, `social_links JSONB`, `store_status` (`open`/`maintenance`/`closed`), `seo_title`, `seo_description`, `is_gst_registered DEFAULT false`, `gstin`, `legal_business_name`, `fssai_number`, `pickup_enabled DEFAULT false`, `pickup_address`, `pickup_instructions`, `default_cutoff_hours INTEGER`, `coupons_stackable DEFAULT false`, `updated_by -> profiles`, `created_at`, `updated_at`)

### Sections 7–11: Categories, Suppliers, Products, Images, Variants & Customizations
7. **`categories`** (`id UUID PK`, `parent_id -> categories`, `name`, `slug UNIQUE`, `description`, `image_url`, `image_storage_path`, `display_order`, `is_active`, `created_at`, `updated_at`)
8. **`suppliers`** (`id UUID PK`, `name`, `contact_person`, `phone`, `email`, `address`, `supplied_categories TEXT[]`, `notes`, `is_active`, `created_at`, `updated_at`)
9. **`products`** (`id UUID PK`, `category_id -> categories`, `subcategory_id -> categories`, `supplier_id -> suppliers` (nullable optional link), `name`, `slug UNIQUE`, `sku UNIQUE`, `short_description`, `description`, `selling_price NUMERIC(12,2) >= 0`, `mrp NUMERIC(12,2) >= 0`, `discount_type`, `discount_value NUMERIC(12,2)`, `discount_start_at`, `discount_end_at`, `discount_active`, `tax_configuration_id -> tax_configurations` (nullable), `is_active`, `is_featured`, `is_bestseller`, `is_customizable`, `supports_eggless`, `supports_photo_cake`, `prep_time_hours`, `ingredients`, `allergens`, `storage_instructions`, `created_at`, `updated_at`)
   - `CHECK (mrp IS NULL OR mrp >= selling_price)`
   - `CHECK (discount_value IS NULL OR discount_value >= 0)`
   - `CHECK (discount_type <> 'percentage' OR discount_value IS NULL OR discount_value <= 100)`
10. **`product_images`** (`id UUID PK`, `product_id -> products ON DELETE CASCADE`, `storage_path`, `image_url`, `alt_text`, `display_order`, `is_primary`, `created_at`)
11. **`product_variants`** (`id UUID PK`, `product_id -> products ON DELETE CASCADE`, `sku UNIQUE`, `variant_name`, `weight_label`, `weight_grams`, `flavour`, `is_eggless`, `custom_attributes JSONB`, `price_adjustment NUMERIC(12,2) DEFAULT 0`, `selling_price_override NUMERIC(12,2)`, `is_available`, `is_active`, `display_order`, `created_at`, `updated_at`)
12. **`product_customization_options`** (`id UUID PK`, `product_id -> products ON DELETE CASCADE`, `option_key`, `option_label`, `field_type` (`select`, `boolean`, `text`, `image_upload`), `is_required`, `max_length`, `extra_price NUMERIC(12,2) DEFAULT 0`, `choices_json JSONB`, `is_active`, `display_order`, `created_at`, `updated_at`)

### Section 12: Inventory & Stock Movements
13. **`inventory_items`** (`id UUID PK`, `product_id -> products ON DELETE CASCADE`, `variant_id -> product_variants ON DELETE CASCADE`, `track_inventory BOOLEAN DEFAULT true`, `stock_quantity INTEGER >= 0`, `reserved_quantity INTEGER >= 0`, `low_stock_threshold INTEGER >= 0`, `allow_backorder BOOLEAN DEFAULT false`, `updated_by -> profiles`, `created_at`, `updated_at`, `UNIQUE NULLS NOT DISTINCT (product_id, variant_id)`)
    - Generated/computed helper view or column `available_quantity`: `GREATEST(stock_quantity - reserved_quantity, 0)`.
14. **`inventory_movements`** (append-only: `id UUID PK`, `inventory_item_id -> inventory_items`, `product_id -> products`, `variant_id -> product_variants`, `movement_type stock_movement_type`, `quantity_delta INTEGER`, `previous_quantity INTEGER`, `new_quantity INTEGER`, `reason TEXT NOT NULL`, `reference_order_id UUID`, `performed_by -> profiles`, `created_at`)

### Sections 13–14: Tax Configurations & Coupons
15. **`tax_configurations`** (`id UUID PK`, `name`, `description`, `tax_type` (`none`, `gst`, `other`), `is_intra_state_default`, `effective_from`, `effective_to`, `is_active DEFAULT false`, `notes`, `created_at`, `updated_at`)
16. **`tax_components`** (`id UUID PK`, `tax_configuration_id -> tax_configurations ON DELETE CASCADE`, `component_type tax_component_type`, `rate_percent NUMERIC(6,3) >= 0 CHECK (rate_percent <= 100)`, `is_active`)
17. **`coupons`** (`id UUID PK`, `code UNIQUE`, `description`, `discount_type discount_type`, `discount_value NUMERIC(12,2) > 0`, `min_order_amount NUMERIC(12,2) DEFAULT 0`, `max_discount_amount NUMERIC(12,2)`, `valid_from`, `valid_until`, `usage_limit`, `per_customer_limit DEFAULT 1`, `times_used DEFAULT 0`, `is_stackable DEFAULT false`, `is_active DEFAULT true`, `created_by -> profiles`, `created_at`, `updated_at`)

### Sections 15–18: Customers, Addresses, Orders, Status History & Invoices
18. **`customers`** (`id UUID PK`, `profile_id UUID UNIQUE -> profiles`, `full_name`, `email`, `phone`, `is_active DEFAULT true`, `notes`, `created_at`, `updated_at`)
19. **`customer_addresses`** (`id UUID PK`, `customer_id -> customers ON DELETE CASCADE`, `label`, `recipient_name`, `phone`, `address_line_1`, `address_line_2`, `landmark`, `city`, `state`, `postal_code`, `is_default`, `created_at`, `updated_at`)
20. **`orders`** (`id UUID PK`, `order_number UNIQUE`, `customer_id -> customers`, `customer_name_snapshot`, `customer_email_snapshot`, `customer_phone_snapshot`, `fulfilment_type`, `delivery_address_snapshot JSONB`, `delivery_zone_id -> delivery_zones`, `delivery_slot_id -> delivery_slots`, `scheduled_date DATE`, `coupon_id -> coupons`, `coupon_code_snapshot`, `subtotal_amount NUMERIC(12,2)`, `discount_amount NUMERIC(12,2)`, `delivery_charge NUMERIC(12,2)`, `tax_amount NUMERIC(12,2)`, `total_amount NUMERIC(12,2)`, `currency_code DEFAULT 'INR'`, `payment_method`, `payment_status`, `order_status`, `customer_notes`, `admin_notes`, `assigned_staff_id -> profiles`, `created_at`, `updated_at`)
21. **`order_items`** (`id UUID PK`, `order_id -> orders ON DELETE CASCADE`, `product_id -> products ON DELETE SET NULL`, `variant_id -> product_variants ON DELETE SET NULL`, `product_name_snapshot`, `sku_snapshot`, `variant_snapshot JSONB`, `customization_snapshot JSONB`, `quantity INTEGER > 0`, `unit_price NUMERIC(12,2)`, `discount_amount NUMERIC(12,2)`, `tax_amount NUMERIC(12,2)`, `tax_components_snapshot JSONB`, `line_total NUMERIC(12,2)`, `created_at`)
22. **`order_status_history`** (`id UUID PK`, `order_id -> orders ON DELETE CASCADE`, `from_status order_status`, `to_status order_status`, `note`, `changed_by -> profiles`, `created_at`)
23. **`invoices`** (`id UUID PK`, `order_id UNIQUE -> orders ON DELETE CASCADE`, `invoice_number UNIQUE`, `invoice_type` (`order_receipt`, `tax_invoice`), `seller_snapshot JSONB`, `buyer_snapshot JSONB`, `subtotal_amount NUMERIC(12,2)`, `discount_amount NUMERIC(12,2)`, `delivery_charge NUMERIC(12,2)`, `tax_amount NUMERIC(12,2)`, `tax_breakdown_json JSONB`, `total_amount NUMERIC(12,2)`, `issued_by -> profiles`, `issued_at`)
24. **`invoice_items`** (`id UUID PK`, `invoice_id -> invoices ON DELETE CASCADE`, `order_item_id -> order_items ON DELETE SET NULL`, `description_snapshot`, `sku_snapshot`, `quantity`, `unit_price NUMERIC(12,2)`, `discount_amount NUMERIC(12,2)`, `tax_amount NUMERIC(12,2)`, `tax_breakdown_json JSONB`, `line_total NUMERIC(12,2)`)

### Sections 19–22: Delivery, Banners, Notifications & Audit Logs
25. **`delivery_zones`** (`id UUID PK`, `zone_name`, `city`, `postal_codes TEXT[]`, `delivery_charge NUMERIC(12,2) >= 0`, `min_order_amount NUMERIC(12,2) DEFAULT 0`, `free_delivery_above NUMERIC(12,2)`, `is_active DEFAULT true`, `notes`, `created_at`, `updated_at`)
26. **`delivery_slots`** (`id UUID PK`, `slot_label`, `start_time TIME`, `end_time TIME`, `max_orders INTEGER`, `cutoff_hours_before INTEGER DEFAULT 2`, `is_active DEFAULT true`, `display_order`, `created_at`, `updated_at`)
27. **`banners`** (`id UUID PK`, `title`, `short_description`, `image_url`, `image_storage_path`, `alt_text`, `link_destination`, `start_at`, `end_at`, `display_order`, `is_active DEFAULT true`, `created_at`, `updated_at`)
28. **`notifications`** (`id UUID PK`, `recipient_user_id -> profiles`, `title`, `message`, `notification_type`, `entity_type`, `entity_id UUID`, `is_read DEFAULT false`, `read_at`, `created_at`)
29. **`audit_logs`** (`id UUID PK`, `actor_user_id -> profiles`, `action`, `entity_type`, `entity_id TEXT`, `before_data JSONB`, `after_data JSONB`, `created_at`) — **SELECT only for `audit_logs.view` (`admin`); NO `UPDATE` or `DELETE` policies for any client role.**

---

## 3. Atomic RPC Functions (Security Definer)
1. **`public.admin_adjust_inventory(p_inventory_item_id UUID, p_quantity_delta INTEGER, p_movement_type stock_movement_type, p_reason TEXT)`** — Verifies `inventory.adjust` permission, locks row (`FOR UPDATE`), prevents negative stock, updates `inventory_items`, appends `inventory_movements`, and writes `audit_logs`.
2. **`public.admin_update_order_status(p_order_id UUID, p_new_status order_status, p_note TEXT)`** — Verifies `orders.manage` permission, updates `orders.order_status`, appends `order_status_history`, and writes `audit_logs`.
3. **`public.admin_assign_staff_role(p_target_user_id UUID, p_role_code app_role, p_assign BOOLEAN, p_is_active BOOLEAN)`** — Verifies `staff.manage` permission, prevents removing the last active `admin`, updates `profiles.is_active` / `user_roles`, and writes `audit_logs`.
4. **`public.log_admin_action(p_action TEXT, p_entity_type TEXT, p_entity_id TEXT, p_before JSONB, p_after JSONB)`** — Allows authenticated Admin/Manager mutations to append immutable audit entries cleanly without exposing direct `UPDATE`/`DELETE` on `audit_logs`.
