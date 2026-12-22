export interface AuthUserDTO {
  id: string;
  username: string;
}

export interface ReminderSettingDTO {
  isConfigured: boolean;
  advanceDays: number | null;
  effectiveAdvanceDays: number;
  statusNote: string;
}

export interface ExpiryEvaluationDTO {
  hasValidBasis: boolean;
  isUnconfirmedCalc: boolean;
  isPriority: boolean;
  isNearExpiry: boolean;
  isExpired: boolean;
  daysUntilExpiry: number | null;
  dateStatusLabel: string;
  basisSummary: string | null;
}

export interface InventoryItemDTO {
  id: string;
  name: string;
  purchasedQty: number;
  remainingQty: number;
  unit: string;
  purchaseDate: string;
  status: "IN_STOCK" | "DEPLETED";
  expiryDate: string | null;
  expirySource: "DIRECT_INPUT" | "SHELF_LIFE_CALC" | null;
  shelfLifeDays: number | null;
  isExpiryConfirmed: boolean | null;
  expiryEvaluation: ExpiryEvaluationDTO;
}

export interface OverviewDTO {
  inStockCount: number;
  priorityCount: number;
  nearExpiryCount: number;
  expiredCount: number;
  hasPriorityItems: boolean;
  reminderSetting: ReminderSettingDTO;
  emptyMessage: string | null;
}

export interface ConsumptionItemDTO {
  id: string;
  inventoryRecordId: string | null;
  ingredientName: string;
  consumedQty: number;
  unit: string;
  consumedDate: string;
  reason: "COOKING" | "DIRECT_EAT" | "GIFT" | "DISCARD";
  reasonLabel: string;
}

export interface RecipeIngredientDTO {
  id: string;
  name: string;
  requiredQty: number;
  unit: string;
  needsSupplement: boolean;
  isPriorityNearExpiry: boolean;
}

export interface RecipeSuggestionDTO {
  id: string;
  fetchedDate: string;
  description: string;
  existingIngredients: RecipeIngredientDTO[];
  supplementIngredients: RecipeIngredientDTO[];
  allIngredientsAvailable: boolean;
}

export interface IngredientMatchDTO {
  name: string;
  inStock: boolean;
  isPriorityNearExpiry: boolean;
  matchedInventoryName: string | null;
}

export interface SavedRecipeDTO {
  id: string;
  title: string;
  sourceUrl: string;
  platform: "DOUYIN" | "XIAOHONGSHU" | "OTHER";
  coverImage: string | null;
  cookMinutes: number | null;
  difficulty: string | null;
  steps: string[];
  note: string | null;
  createdAt: string;
  ingredientMatches: IngredientMatchDTO[];
  matchedCount: number;
  missingCount: number;
  hasNearExpiryMatch: boolean;
}

export interface MonthlyLedgerDTO {
  month: string;
  totalSpent: number;
  consumedValue: number;
  wastedValue: number;
  itemCount: number;
}
