-- CreateTable
CREATE TABLE "saved_recipes" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "user_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "source_url" TEXT NOT NULL,
    "platform" TEXT NOT NULL DEFAULT 'OTHER',
    "cover_image" TEXT,
    "cook_minutes" INTEGER,
    "ingredients_json" TEXT NOT NULL,
    "note" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "saved_recipes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "idx_saved_recipe_user_created" ON "saved_recipes"("user_id", "created_at");
