-- AlterTable
ALTER TABLE "inventory_records" ADD COLUMN "purchase_price" REAL;

-- AlterTable
ALTER TABLE "consumption_records" ADD COLUMN "estimated_cost" REAL;

-- AlterTable
ALTER TABLE "saved_recipes" ADD COLUMN "difficulty" TEXT;
ALTER TABLE "saved_recipes" ADD COLUMN "steps_json" TEXT;
