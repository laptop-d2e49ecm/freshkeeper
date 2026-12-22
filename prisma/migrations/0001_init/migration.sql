-- FreshKeeper 0001_init
-- 严格对齐 AN-02 领域模型 (C-01~C-06) 与 SSDS 第 6 章数据存储设计（含 CHECK 约束、ON DELETE SET NULL 与 7 条查询闭环索引）

CREATE TABLE "users" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "username" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "inventory_records" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "purchased_qty" REAL NOT NULL CHECK ("purchased_qty" > 0),
    "unit" TEXT NOT NULL,
    "purchase_date" TEXT NOT NULL,
    "remaining_qty" REAL NOT NULL CHECK ("remaining_qty" >= 0),
    "status" TEXT NOT NULL DEFAULT 'IN_STOCK' CHECK ("status" IN ('IN_STOCK', 'DEPLETED')),
    "expiry_date" TEXT,
    "expiry_source" TEXT CHECK ("expiry_source" IS NULL OR "expiry_source" IN ('DIRECT_INPUT', 'SHELF_LIFE_CALC')),
    "shelf_life_days" INTEGER CHECK ("shelf_life_days" IS NULL OR "shelf_life_days" > 0),
    "is_expiry_confirmed" BOOLEAN,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "inventory_records_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "reminder_settings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "user_id" TEXT NOT NULL,
    "advance_days" INTEGER NOT NULL CHECK ("advance_days" > 0),
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "reminder_settings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "consumption_records" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "user_id" TEXT NOT NULL,
    "inventory_record_id" TEXT,
    "ingredient_name" TEXT NOT NULL,
    "consumed_qty" REAL NOT NULL CHECK ("consumed_qty" > 0),
    "unit" TEXT NOT NULL,
    "consumed_date" TEXT NOT NULL,
    "reason" TEXT NOT NULL CHECK ("reason" IN ('COOKING', 'DIRECT_EAT', 'GIFT', 'DISCARD')),
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "consumption_records_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "consumption_records_inventory_record_id_fkey" FOREIGN KEY ("inventory_record_id") REFERENCES "inventory_records" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "recipe_suggestions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "user_id" TEXT NOT NULL,
    "fetched_date" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "recipe_suggestions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "suggestion_ingredients" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "suggestion_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "required_qty" REAL NOT NULL CHECK ("required_qty" > 0),
    "unit" TEXT NOT NULL,
    "needs_supplement" BOOLEAN NOT NULL,
    "is_priority_near_expiry" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "suggestion_ingredients_suggestion_id_fkey" FOREIGN KEY ("suggestion_id") REFERENCES "recipe_suggestions" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "users_username_key" ON "users"("username");
CREATE INDEX "idx_inventory_user_status_expiry" ON "inventory_records"("user_id", "status", "expiry_date");
CREATE UNIQUE INDEX "reminder_settings_user_id_key" ON "reminder_settings"("user_id");
CREATE INDEX "idx_consumption_user_date" ON "consumption_records"("user_id", "consumed_date");
CREATE INDEX "idx_consumption_inventory_id" ON "consumption_records"("inventory_record_id");
CREATE INDEX "idx_suggestion_user_created" ON "recipe_suggestions"("user_id", "created_at");
CREATE INDEX "idx_suggestion_ing_suggestion_id" ON "suggestion_ingredients"("suggestion_id");
