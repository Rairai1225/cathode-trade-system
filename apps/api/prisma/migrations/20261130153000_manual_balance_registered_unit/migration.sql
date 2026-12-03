ALTER TABLE "manual_balance_items" ADD COLUMN "registeredUnit" TEXT;
UPDATE "manual_balance_items"
SET "registeredUnit" = CASE "itemKind"
  WHEN 'material' THEN (SELECT NULLIF(TRIM(m."unit"), '') FROM "materials" m WHERE m."id" = "materialId")
  WHEN 'product_item' THEN (SELECT NULLIF(TRIM(p."unit"), '') FROM "product_items" p WHERE p."id" = "productItemId")
END;
