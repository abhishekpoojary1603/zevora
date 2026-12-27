-- Zevora Initial Migration (PostgreSQL 16)
-- UUID primary keys, UTC TIMESTAMPTZ, integer paise for all money, CHECK constraints,
-- unique constraints, foreign keys, indexes, and append-only audit_logs/stock_movements guards.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Enums
CREATE TYPE "UserRole" AS ENUM ('CUSTOMER', 'STAFF', 'ADMIN');
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'BLOCKED', 'DELETED');
CREATE TYPE "TokenPurpose" AS ENUM ('EMAIL_VERIFY', 'PASSWORD_RESET');
CREATE TYPE "HamperTier" AS ENUM ('MIN', 'PREMIUM', 'LUXURY');
CREATE TYPE "AddOnCode" AS ENUM ('RESIN_ART', 'MYSTERY_BOX', 'DOLL');
CREATE TYPE "StockMovementType" AS ENUM ('RESERVE', 'RELEASE', 'FULFIL', 'RESTOCK', 'ADJUST');
CREATE TYPE "OrderStatus" AS ENUM (
  'PENDING_PAYMENT',
  'VERIFICATION_PENDING',
  'PAYMENT_VERIFIED',
  'PAYMENT_REJECTED',
  'BEING_CRAFTED',
  'PACKED',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED'
);
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED');
CREATE TYPE "UploadPurpose" AS ENUM ('RESIN_ART', 'PAYMENT_SCREENSHOT', 'FEEDBACK_PHOTO', 'QR_CONFIG');
CREATE TYPE "UploadScanStatus" AS ENUM ('PENDING', 'CLEAN', 'INFECTED', 'REJECTED');
CREATE TYPE "ConsentPurpose" AS ENUM ('ACCOUNT_DELIVERY', 'MARKETING', 'AGE_18_CONFIRMATION');
CREATE TYPE "DataRequestType" AS ENUM ('ACCESS', 'EXPORT', 'CORRECTION', 'DELETION', 'COMPLAINT');
CREATE TYPE "DataRequestStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'REJECTED');
CREATE TYPE "FeedbackStage" AS ENUM ('CONFIRMATION', 'DELIVERED');

-- users
CREATE TABLE "users" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "name" VARCHAR(120) NOT NULL,
  "email" VARCHAR(254) NOT NULL,
  "phone_enc" TEXT NOT NULL,
  "password_hash" TEXT NOT NULL,
  "role" "UserRole" NOT NULL DEFAULT 'CUSTOMER',
  "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
  "email_verified_at" TIMESTAMPTZ(6),
  "totp_secret_enc" TEXT,
  "totp_enabled" BOOLEAN NOT NULL DEFAULT false,
  "recovery_code_hashes" JSONB,
  "is_adult_confirmed" BOOLEAN NOT NULL DEFAULT false,
  "failed_login_count" INTEGER NOT NULL DEFAULT 0 CHECK ("failed_login_count" >= 0),
  "locked_until" TIMESTAMPTZ(6),
  "deleted_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "users_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "users_email_key" UNIQUE ("email")
);
CREATE INDEX "users_role_status_idx" ON "users" ("role", "status");
CREATE INDEX "users_created_at_idx" ON "users" ("created_at");

-- sessions
CREATE TABLE "sessions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "token_hash" VARCHAR(128) NOT NULL UNIQUE,
  "csrf_secret" VARCHAR(128) NOT NULL,
  "device_summary" VARCHAR(200),
  "ip_hash" VARCHAR(128),
  "mfa_verified" BOOLEAN NOT NULL DEFAULT false,
  "last_seen_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "revoked_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "sessions_user_id_revoked_at_idx" ON "sessions" ("user_id", "revoked_at");
CREATE INDEX "sessions_expires_at_idx" ON "sessions" ("expires_at");

-- verification_tokens
CREATE TABLE "verification_tokens" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "purpose" "TokenPurpose" NOT NULL,
  "token_hash" VARCHAR(128) NOT NULL UNIQUE,
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "used_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "verification_tokens_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "verification_tokens_user_id_purpose_idx" ON "verification_tokens" ("user_id", "purpose");
CREATE INDEX "verification_tokens_expires_at_idx" ON "verification_tokens" ("expires_at");

-- addresses
CREATE TABLE "addresses" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "label" VARCHAR(40) NOT NULL,
  "recipient_name_enc" TEXT NOT NULL,
  "phone_enc" TEXT NOT NULL,
  "line1_enc" TEXT NOT NULL,
  "line2_enc" TEXT,
  "city" VARCHAR(80) NOT NULL,
  "state" VARCHAR(80) NOT NULL,
  "pin_code" VARCHAR(6) NOT NULL CHECK ("pin_code" ~ '^[0-9]{6}$'),
  "is_default" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "addresses_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "addresses_user_id_idx" ON "addresses" ("user_id");

-- collections
CREATE TABLE "collections" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "slug" VARCHAR(64) NOT NULL UNIQUE,
  "name" VARCHAR(100) NOT NULL,
  "tagline" VARCHAR(200) NOT NULL,
  "description" TEXT NOT NULL,
  "image_path" VARCHAR(255) NOT NULL,
  "float_delay" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "float_duration" DOUBLE PRECISION NOT NULL DEFAULT 5.5,
  "mood_config" JSONB NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "collections_pkey" PRIMARY KEY ("id")
);

-- hampers
CREATE TABLE "hampers" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "collection_id" UUID NOT NULL REFERENCES "collections"("id") ON DELETE RESTRICT,
  "tier" "HamperTier" NOT NULL,
  "name" VARCHAR(40) NOT NULL,
  "subtitle" VARCHAR(120) NOT NULL,
  "price_paise" INTEGER NOT NULL CHECK ("price_paise" >= 0),
  "product_count" INTEGER NOT NULL CHECK ("product_count" >= 1),
  "badge" VARCHAR(40),
  "highlights" JSONB NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "hampers_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hampers_collection_id_tier_key" UNIQUE ("collection_id", "tier")
);
CREATE INDEX "hampers_collection_id_is_active_idx" ON "hampers" ("collection_id", "is_active");

-- products
CREATE TABLE "products" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "slug" VARCHAR(80) NOT NULL UNIQUE,
  "name" VARCHAR(100) NOT NULL,
  "category" VARCHAR(60) NOT NULL,
  "description" TEXT NOT NULL,
  "ref_price_paise" INTEGER NOT NULL CHECK ("ref_price_paise" >= 0),
  "image_path" VARCHAR(255) NOT NULL,
  "preview_area" VARCHAR(20) NOT NULL DEFAULT 'center',
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "products_is_active_category_idx" ON "products" ("is_active", "category");

-- hamper_products
CREATE TABLE "hamper_products" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "hamper_id" UUID NOT NULL REFERENCES "hampers"("id") ON DELETE CASCADE,
  "product_id" UUID NOT NULL REFERENCES "products"("id") ON DELETE RESTRICT,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "hamper_products_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hamper_products_hamper_id_product_id_key" UNIQUE ("hamper_id", "product_id")
);
CREATE INDEX "hamper_products_product_id_idx" ON "hamper_products" ("product_id");

-- addons
CREATE TABLE "addons" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" "AddOnCode" NOT NULL UNIQUE,
  "name" VARCHAR(80) NOT NULL,
  "tagline" VARCHAR(200) NOT NULL,
  "description" TEXT NOT NULL,
  "price_paise" INTEGER NOT NULL CHECK ("price_paise" >= 0),
  "sort_order" INTEGER NOT NULL DEFAULT 1,
  "image_path" VARCHAR(255),
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "addons_pkey" PRIMARY KEY ("id")
);

-- addon_rules
CREATE TABLE "addon_rules" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "addon_id" UUID NOT NULL REFERENCES "addons"("id") ON DELETE CASCADE,
  "collection_id" UUID NOT NULL REFERENCES "collections"("id") ON DELETE CASCADE,
  "allowed_variants" JSONB,
  "allowed_characters" JSONB,
  "allowed_colors" JSONB,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "addon_rules_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "addon_rules_addon_id_collection_id_key" UNIQUE ("addon_id", "collection_id")
);
CREATE INDEX "addon_rules_collection_id_idx" ON "addon_rules" ("collection_id");

-- customisation_options
CREATE TABLE "customisation_options" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "product_id" UUID REFERENCES "products"("id") ON DELETE CASCADE,
  "addon_id" UUID REFERENCES "addons"("id") ON DELETE CASCADE,
  "allow_name" BOOLEAN NOT NULL DEFAULT true,
  "name_max_length" INTEGER NOT NULL DEFAULT 12 CHECK ("name_max_length" BETWEEN 0 AND 40),
  "allow_note" BOOLEAN NOT NULL DEFAULT false,
  "note_max_length" INTEGER NOT NULL DEFAULT 60 CHECK ("note_max_length" BETWEEN 0 AND 240),
  "allow_upload" BOOLEAN NOT NULL DEFAULT false,
  "color_options" JSONB,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "customisation_options_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "customisation_options_owner_check" CHECK (
    ("product_id" IS NOT NULL AND "addon_id" IS NULL)
    OR ("product_id" IS NULL AND "addon_id" IS NOT NULL)
  )
);
CREATE INDEX "customisation_options_product_id_idx" ON "customisation_options" ("product_id");
CREATE INDEX "customisation_options_addon_id_idx" ON "customisation_options" ("addon_id");

-- inventory (engine-level guarantee: reserved never exceeds on_hand, never negative)
CREATE TABLE "inventory" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "product_id" UUID NOT NULL UNIQUE REFERENCES "products"("id") ON DELETE CASCADE,
  "on_hand_qty" INTEGER NOT NULL DEFAULT 0 CHECK ("on_hand_qty" >= 0),
  "reserved_qty" INTEGER NOT NULL DEFAULT 0 CHECK ("reserved_qty" >= 0),
  "low_stock_threshold" INTEGER NOT NULL DEFAULT 5 CHECK ("low_stock_threshold" >= 0),
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version" >= 1),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "inventory_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "inventory_reserved_lte_on_hand" CHECK ("reserved_qty" <= "on_hand_qty")
);
CREATE INDEX "inventory_low_stock_idx" ON "inventory" ("on_hand_qty", "low_stock_threshold");

-- orders
CREATE TABLE "orders" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "order_number" VARCHAR(32) NOT NULL UNIQUE,
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "idempotency_key" VARCHAR(128) NOT NULL UNIQUE,
  "status" "OrderStatus" NOT NULL DEFAULT 'PENDING_PAYMENT',
  "subtotal_paise" INTEGER NOT NULL CHECK ("subtotal_paise" >= 0),
  "delivery_fee_paise" INTEGER NOT NULL CHECK ("delivery_fee_paise" >= 0),
  "total_paise" INTEGER NOT NULL CHECK ("total_paise" >= 0 AND "total_paise" = "subtotal_paise" + "delivery_fee_paise"),
  "delivery_snapshot_enc" TEXT NOT NULL,
  "delivery_city" VARCHAR(80) NOT NULL,
  "delivery_state" VARCHAR(80) NOT NULL,
  "delivery_pin_code" VARCHAR(6) NOT NULL CHECK ("delivery_pin_code" ~ '^[0-9]{6}$'),
  "delivery_date" DATE NOT NULL,
  "hide_price_from_recipient" BOOLEAN NOT NULL DEFAULT true,
  "payment_expires_at" TIMESTAMPTZ(6),
  "delivered_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "orders_user_id_created_at_idx" ON "orders" ("user_id", "created_at");
CREATE INDEX "orders_status_payment_expires_at_idx" ON "orders" ("status", "payment_expires_at");
CREATE INDEX "orders_created_at_idx" ON "orders" ("created_at");

-- stock_movements (append-only)
CREATE TABLE "stock_movements" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "inventory_id" UUID NOT NULL REFERENCES "inventory"("id") ON DELETE RESTRICT,
  "order_id" UUID REFERENCES "orders"("id") ON DELETE SET NULL,
  "actor_id" UUID REFERENCES "users"("id") ON DELETE SET NULL,
  "type" "StockMovementType" NOT NULL,
  "delta" INTEGER NOT NULL,
  "reason" VARCHAR(200) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "stock_movements_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "stock_movements_inventory_id_created_at_idx" ON "stock_movements" ("inventory_id", "created_at");
CREATE INDEX "stock_movements_order_id_idx" ON "stock_movements" ("order_id");

-- carts & cart_items
CREATE TABLE "carts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL UNIQUE REFERENCES "users"("id") ON DELETE CASCADE,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "carts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "cart_items" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "cart_id" UUID NOT NULL REFERENCES "carts"("id") ON DELETE CASCADE,
  "hamper_id" UUID NOT NULL REFERENCES "hampers"("id") ON DELETE RESTRICT,
  "quantity" INTEGER NOT NULL DEFAULT 1 CHECK ("quantity" BETWEEN 1 AND 20),
  "customisation" JSONB NOT NULL,
  "selected_addons" JSONB NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "cart_items_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "cart_items_cart_id_idx" ON "cart_items" ("cart_id");

-- wishlists
CREATE TABLE "wishlists" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "hamper_id" UUID NOT NULL REFERENCES "hampers"("id") ON DELETE CASCADE,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "wishlists_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "wishlists_user_id_hamper_id_key" UNIQUE ("user_id", "hamper_id")
);

-- uploads
CREATE TABLE "uploads" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "owner_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "order_id" UUID REFERENCES "orders"("id") ON DELETE SET NULL,
  "purpose" "UploadPurpose" NOT NULL,
  "storage_key" VARCHAR(255) NOT NULL UNIQUE,
  "mime_type" VARCHAR(40) NOT NULL CHECK ("mime_type" IN ('image/jpeg', 'image/png', 'image/webp')),
  "size_bytes" INTEGER NOT NULL CHECK ("size_bytes" > 0 AND "size_bytes" <= 5242880),
  "sha256" VARCHAR(64) NOT NULL,
  "scan_status" "UploadScanStatus" NOT NULL DEFAULT 'PENDING',
  "expires_at" TIMESTAMPTZ(6),
  "deleted_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "uploads_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "uploads_owner_id_purpose_idx" ON "uploads" ("owner_id", "purpose");
CREATE INDEX "uploads_scan_status_expires_at_idx" ON "uploads" ("scan_status", "expires_at");
CREATE INDEX "uploads_order_id_idx" ON "uploads" ("order_id");

-- order_items
CREATE TABLE "order_items" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "order_id" UUID NOT NULL REFERENCES "orders"("id") ON DELETE CASCADE,
  "hamper_id" UUID NOT NULL REFERENCES "hampers"("id") ON DELETE RESTRICT,
  "collection_name" VARCHAR(100) NOT NULL,
  "hamper_name" VARCHAR(140) NOT NULL,
  "tier" VARCHAR(20) NOT NULL,
  "quantity" INTEGER NOT NULL CHECK ("quantity" BETWEEN 1 AND 20),
  "unit_base_paise" INTEGER NOT NULL CHECK ("unit_base_paise" >= 0),
  "unit_addons_paise" INTEGER NOT NULL CHECK ("unit_addons_paise" >= 0),
  "line_total_paise" INTEGER NOT NULL CHECK ("line_total_paise" >= 0 AND "line_total_paise" = ("unit_base_paise" + "unit_addons_paise") * "quantity"),
  "customisation_snapshot" JSONB NOT NULL,
  "addons_snapshot" JSONB NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "order_items_order_id_idx" ON "order_items" ("order_id");

-- order_status_history
CREATE TABLE "order_status_history" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "order_id" UUID NOT NULL REFERENCES "orders"("id") ON DELETE CASCADE,
  "from_status" "OrderStatus",
  "to_status" "OrderStatus" NOT NULL,
  "actor_id" UUID REFERENCES "users"("id") ON DELETE SET NULL,
  "note" VARCHAR(300),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "order_status_history_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "order_status_history_order_id_created_at_idx" ON "order_status_history" ("order_id", "created_at");

-- payments (global unique utr_hash prevents replay across orders)
CREATE TABLE "payments" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "order_id" UUID NOT NULL REFERENCES "orders"("id") ON DELETE RESTRICT,
  "idempotency_key" VARCHAR(128) NOT NULL UNIQUE,
  "amount_paise" INTEGER NOT NULL CHECK ("amount_paise" > 0),
  "provider" VARCHAR(40) NOT NULL DEFAULT 'STATIC_UPI_QR',
  "utr_hash" VARCHAR(128) NOT NULL UNIQUE,
  "utr_enc" TEXT NOT NULL,
  "utr_last4" VARCHAR(4) NOT NULL,
  "screenshot_upload_id" UUID REFERENCES "uploads"("id") ON DELETE SET NULL,
  "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
  "reviewed_by_id" UUID REFERENCES "users"("id") ON DELETE SET NULL,
  "reviewed_at" TIMESTAMPTZ(6),
  "review_reason" VARCHAR(300),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "payments_order_id_idx" ON "payments" ("order_id");
CREATE INDEX "payments_status_created_at_idx" ON "payments" ("status", "created_at");

-- feedback
CREATE TABLE "feedback" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "order_id" UUID NOT NULL REFERENCES "orders"("id") ON DELETE CASCADE,
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "rating" INTEGER NOT NULL CHECK ("rating" BETWEEN 1 AND 5),
  "comment" VARCHAR(600) NOT NULL,
  "photo_upload_id" UUID REFERENCES "uploads"("id") ON DELETE SET NULL,
  "stage" "FeedbackStage" NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "feedback_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "feedback_order_id_idx" ON "feedback" ("order_id");
CREATE INDEX "feedback_created_at_idx" ON "feedback" ("created_at");

-- consents
CREATE TABLE "consents" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "notice_version" VARCHAR(40) NOT NULL,
  "purpose" "ConsentPurpose" NOT NULL,
  "granted" BOOLEAN NOT NULL,
  "granted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "withdrawn_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "consents_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "consents_user_id_purpose_idx" ON "consents" ("user_id", "purpose");

-- data_requests
CREATE TABLE "data_requests" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "type" "DataRequestType" NOT NULL,
  "status" "DataRequestStatus" NOT NULL DEFAULT 'OPEN',
  "details" VARCHAR(1000) NOT NULL,
  "resolution_note" VARCHAR(1000),
  "resolved_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "data_requests_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "data_requests_user_id_type_idx" ON "data_requests" ("user_id", "type");
CREATE INDEX "data_requests_status_created_at_idx" ON "data_requests" ("status", "created_at");

-- audit_logs (append-only)
CREATE TABLE "audit_logs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "actor_id" UUID REFERENCES "users"("id") ON DELETE SET NULL,
  "actor_role" VARCHAR(20) NOT NULL,
  "action" VARCHAR(100) NOT NULL,
  "resource_type" VARCHAR(60) NOT NULL,
  "resource_id" VARCHAR(100),
  "ip_hash" VARCHAR(128),
  "metadata_redacted" JSONB,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "audit_logs_action_created_at_idx" ON "audit_logs" ("action", "created_at");
CREATE INDEX "audit_logs_actor_id_created_at_idx" ON "audit_logs" ("actor_id", "created_at");
CREATE INDEX "audit_logs_resource_idx" ON "audit_logs" ("resource_type", "resource_id");

-- app_settings
CREATE TABLE "app_settings" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "key" VARCHAR(80) NOT NULL UNIQUE,
  "value" JSONB NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "app_settings_pkey" PRIMARY KEY ("id")
);

-- ============================================================================
-- APPEND-ONLY IMMUTABILITY TRIGGERS
-- Prevent UPDATE or DELETE on audit_logs and stock_movements at the DB level.
-- ============================================================================

CREATE OR REPLACE FUNCTION zevora_prevent_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Table % is append-only; % is not permitted.', TG_TABLE_NAME, TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION zevora_prevent_mutation();

CREATE TRIGGER trg_stock_movements_immutable
  BEFORE UPDATE OR DELETE ON "stock_movements"
  FOR EACH ROW EXECUTE FUNCTION zevora_prevent_mutation();
