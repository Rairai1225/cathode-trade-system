// Detail and both summaries belong to the same opening of the dialog, even
// when the user closes and reopens the same batch before an earlier read ends.
export function createExportDetailReader({ readBatch, readQuality, readShipping, publish }) {
  let current = null;

  async function select(target) {
    const request = { target };
    current = request;
    publish({ target, status: "loading" });
    try {
      const batch = await readBatch(target.id);
      if (current !== request) return;
      if (batch?.id !== target.id) throw new Error("加载出口批次详情失败");

      publish({ target, status: "ready", batch, summariesPending: true });
      const [quality, shipping] = await Promise.allSettled([
        readQuality(target.id),
        readShipping(target.id),
      ]);
      if (current !== request) return;
      publish({
        target,
        status: "ready",
        batch,
        quality: quality.status === "fulfilled" ? quality.value : null,
        shipping: shipping.status === "fulfilled" ? shipping.value : null,
        qualityFailed: quality.status === "rejected",
        shippingFailed: shipping.status === "rejected",
      });
    } catch (failure) {
      if (current === request) {
        publish({ target, status: "error", error: failure?.message || "加载出口批次详情失败" });
      }
    }
  }

  function refresh(target) {
    if (target && current?.target.id === target.id) return select(target);
  }

  function cancel(target) {
    if (target && target.id !== current?.target.id) return false;
    current = null;
    return true;
  }

  return { select, refresh, cancel };
}
