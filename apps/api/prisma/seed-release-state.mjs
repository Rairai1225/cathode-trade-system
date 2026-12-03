// Repair only the untouched release from the earlier completed synthetic fixture.
export async function repairSeededReleaseState(db) {
  const marker = await db.attachment.findFirst({
    where: {
      id: "demo-seed-complete", fileName: "虚构单耗依据.txt", fileCategory: "单耗依据",
      fileVersion: "V2", relatedEntityType: "manual", remark: "模拟附件索引，无外部文件。",
    },
    select: { relatedEntityId: true },
  });
  if (!marker) return 0;
  const original = {
    releaseNo: "DEMO-REL-01", releaseType: "成品放行", releaseStatus: "已完成", releaseDecision: "已放行",
    status: "启用", riskLevel: "低", isCritical: false, releaseBasis: "虚构质检演示报告",
    qualityResponsibleDepartment: "质检岗", responsibleUserId: "demo-user-quality",
    qualityInspectionReportNoSnapshot: "DEMO-QC-03", batchCodeSnapshot: "DEMO-FIN-BATCH",
    productNameSnapshot: "演示正极甲", inspectionStatusSnapshot: "已完成", qualityConclusionSnapshot: "合格",
    decidedAt: { not: null }, deletedAt: null, revokedAt: null, revokedById: null, revocationReason: null,
    qualityInspectionReport: { is: {
      reportNo: "DEMO-QC-03", inspectionType: "成品检验", inspectionStatus: "已完成", qualityConclusion: "合格",
      releaseStatus: "已放行", inspectorId: "demo-user-quality", manualId: marker.relatedEntityId,
      manual: { is: { manualNo: "DEMO-MAN-01" } }, deletedAt: null,
    } },
    batchCode: { is: { batchCode: "DEMO-FIN-BATCH", manualId: marker.relatedEntityId } },
    exportBatch: { is: { exportBatchNo: "DEMO-EXPORT-01", manualId: marker.relatedEntityId } },
  };
  const release = await db.qualityInspectionRelease.findFirst({
    where: original,
    select: { id: true, createdAt: true, updatedAt: true, batchCodeId: true, exportBatchId: true,
      qualityInspectionReport: { select: { batchCodeId: true, exportBatchId: true } } },
  });
  if (!release || release.createdAt.getTime() !== release.updatedAt.getTime() ||
      release.batchCodeId !== release.qualityInspectionReport.batchCodeId ||
      release.exportBatchId !== release.qualityInspectionReport.exportBatchId) return 0;
  const result = await db.qualityInspectionRelease.updateMany({
    where: { ...original, id: release.id, updatedAt: release.updatedAt },
    data: { releaseStatus: "已决定" },
  });
  return result.count;
}
