const INVENTORY_REVERSAL_RECORD_SEED_ITEMS = [
  {
    reversalCode: "REV-20260621-000001",
    originalInventoryMovementNo: "MOV-202606-001",
    reversalReason: "演示：原料入库重量录入错误，待关务复核。",
    reversalType: "部分冲正",
    reversalQuantity: 100,
    quantityUnit: "千克",
    reviewDepartment: "关务",
    requestedByEmail: "customs@example.com",
    requestedAt: "2026-06-21T09:00:00.000Z",
    status: "待确认",
    result: "pending",
    remark: "演示数据：只记录库存冲正申请，不生成反向库存流水、不重算手册余额、不修改二维码状态。",
  },
];

module.exports = {
  INVENTORY_REVERSAL_RECORD_SEED_ITEMS,
};
