// This archived fictional issue slip names both postings. Its figures do not follow later ledger edits.
import origin from "../src/outsourcing-import-origin.js";

export async function seedIssueOrigin(db) {
  const id = "demo-origin-slip-01-v1";
  if (await db.attachment.findUnique({ where: { id } })) return;
  const items = await db.outsourcingIssueItem.findMany({ where: { deletedAt: null,
    outsourcingOrder: { outsourcingNo: "DEMO-OUT-01", deletedAt: null },
    material: { code: "DEMO-RAW-01" },
    inventoryMovement: { movementNo: "DEMO-MOVE-03" },
  } });
  if (items.length !== 1) return;
  const [item] = items;
  if (Number(item.issueQuantity) !== 65 || item.unit !== "kg") return;
  await db.attachment.create({ data: {
    id, relatedEntityType: origin.ENTITY_TYPE, relatedEntityId: item.id, fileCategory: origin.FILE_CATEGORY,
    fileName: "模拟原料领料单 DEMO-PICK-01", fileVersion: "V1", isOfficial: true,
    remark: ["模拟单批整行领料凭据", "进口批次=DEMO-IMPORT-01", "采购单=DEMO-PURCHASE-01",
      "原料批号=DEMO-RAW-BATCH-01", "入库流水=DEMO-MOVE-01", "发料流水=DEMO-MOVE-03",
      "入库数量=100", "发料数量=65", "单位=kg"].join("\n"),
  } });
}
