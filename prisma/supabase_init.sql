-- FreshKeeper v2.2 Supabase PostgreSQL 一键建表脚本
-- 使用方式：打开 Supabase 控制台左侧 SQL Editor -> New query -> 全选粘贴本脚本 -> 点 Run

CREATE TABLE IF NOT EXISTS "users" (
    "id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "users_username_key" ON "users"("username");

CREATE TABLE IF NOT EXISTS "inventory_records" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "purchased_qty" DOUBLE PRECISION NOT NULL,
    "unit" TEXT NOT NULL,
    "purchase_date" TEXT NOT NULL,
    "remaining_qty" DOUBLE PRECISION NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'IN_STOCK',
    "expiry_date" TEXT,
    "expiry_source" TEXT,
    "shelf_life_days" INTEGER,
    "is_expiry_confirmed" BOOLEAN,
    "purchase_price" DOUBLE PRECISION,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "inventory_records_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "inventory_records_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "idx_inventory_user_status_expiry" ON "inventory_records"("user_id", "status", "expiry_date");

CREATE TABLE IF NOT EXISTS "reminder_settings" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "advance_days" INTEGER NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "reminder_settings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "reminder_settings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "reminder_settings_user_id_key" ON "reminder_settings"("user_id");

CREATE TABLE IF NOT EXISTS "consumption_records" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "inventory_record_id" TEXT,
    "ingredient_name" TEXT NOT NULL,
    "consumed_qty" DOUBLE PRECISION NOT NULL,
    "unit" TEXT NOT NULL,
    "consumed_date" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "estimated_cost" DOUBLE PRECISION,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "consumption_records_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "consumption_records_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "consumption_records_inventory_record_id_fkey" FOREIGN KEY ("inventory_record_id") REFERENCES "inventory_records"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "idx_consumption_user_date" ON "consumption_records"("user_id", "consumed_date");
CREATE INDEX IF NOT EXISTS "idx_consumption_inventory_id" ON "consumption_records"("inventory_record_id");

CREATE TABLE IF NOT EXISTS "recipe_suggestions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "fetched_date" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "recipe_suggestions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "recipe_suggestions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "idx_suggestion_user_created" ON "recipe_suggestions"("user_id", "created_at");

CREATE TABLE IF NOT EXISTS "suggestion_ingredients" (
    "id" TEXT NOT NULL,
    "suggestion_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "required_qty" DOUBLE PRECISION NOT NULL,
    "unit" TEXT NOT NULL,
    "needs_supplement" BOOLEAN NOT NULL,
    "is_priority_near_expiry" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "suggestion_ingredients_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "suggestion_ingredients_suggestion_id_fkey" FOREIGN KEY ("suggestion_id") REFERENCES "recipe_suggestions"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "idx_suggestion_ing_suggestion_id" ON "suggestion_ingredients"("suggestion_id");

CREATE TABLE IF NOT EXISTS "saved_recipes" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "source_url" TEXT NOT NULL,
    "platform" TEXT NOT NULL DEFAULT 'OTHER',
    "cover_image" TEXT,
    "cook_minutes" INTEGER,
    "difficulty" TEXT,
    "ingredients_json" TEXT NOT NULL,
    "steps_json" TEXT,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "saved_recipes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "saved_recipes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "idx_saved_recipe_user_created" ON "saved_recipes"("user_id", "created_at");
