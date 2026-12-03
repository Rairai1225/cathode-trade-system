const QR_STATUS_CHANGE_RECORD_SEED_ITEMS = [
  {
    changeCode: "QSC-20260621-000001",
    qrCode: "SIM-YL-20260620-000001",
    toStatus: "异常",
    changeType: "状态纠正",
    changeReason: "演示：扫码联动后发现二维码状态需人工复核。",
    reviewDepartment: "关务",
    changedByEmail: "customs@example.com",
    changedAt: "2026-06-21T10:00:00.000Z",
    status: "待确认",
    result: "pending",
    remark: "演示数据：只记录二维码状态纠正申请，不修改二维码主表状态、不修改库存、不重算手册余额。",
  },
];

module.exports = {
  QR_STATUS_CHANGE_RECORD_SEED_ITEMS,
};
