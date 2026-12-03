import { useEffect, useState } from "react";
import { apiRequest } from "../api";
import { usePermissions } from "../permissions/PermissionContext";
import { productionReview, elementTrial } from "./production-review.mjs";
import "./production-review.css";
import MaterialClassificationReview from "./MaterialClassificationReview";
import FactoryHandoffReview from "./FactoryHandoffReview";

const show = (value) => Number.isFinite(value) ? value.toLocaleString("zh-CN", { maximumFractionDigits: 6 }) : "待核";

// List endpoints return totals; older entries and attachments may fall beyond page one.
async function readPages(path, active) {
  const items = [];
  for (let page = 1; active(); page += 1) {
    const data = await apiRequest(`${path}&page=${page}&pageSize=50`);
    if (!Array.isArray(data.items) || (!data.items.length && items.length < data.total)) throw Error("分页数据不完整。");
    items.push(...data.items);
    if (items.length >= data.total || !data.items.length) return items;
  }
  return [];
}

function useRecordSource(path, paged = false) {
  const [state, setState] = useState(null);
  useEffect(() => {
    if (!path) return;
    let active = true;
    const load = paged ? readPages(path, () => active) : apiRequest(path);
    load.then((data) => { if (active) setState({ path, data }); })
      .catch((error) => { if (active) setState({ path, error: error.message || "读取失败" }); });
    return () => { active = false; };
  }, [path, paged]);
  return state?.path === path ? state : { pending: Boolean(path) };
}

const metalTests = [
  ["Ni", "镍", /镍元素|镍含量|\bNi\b/i], ["Co", "钴", /钴元素|钴含量|\bCo\b/i], ["Li", "锂", /锂元素|锂含量|\bLi\b/i],
];
function assayElement(row) {
  const hits = metalTests.filter(([, , pattern]) => pattern.test(row?.itemName || ""));
  return hits.length === 1 ? hits[0] : null;
}

function AssayTrial({ review, reports, record, standard }) {
  const [reportId, setReport] = useState("");
  const [assayId, setAssay] = useState("");
  const [moistureId, setMoisture] = useState("");
  const [basis, setBasis] = useState("");
  const [matched, setMatched] = useState(false);
  const candidates = reports.filter((row) => row.materialId === standard.materialId &&
    row.productionRecordId === record.id && row.manualId === standard.manualId &&
    row.status !== "停用" && ["已完成", "已复核"].includes(row.inspectionStatus));
  const report = candidates.find((row) => row.id === reportId);
  const percentages = (report?.items || []).filter((row) => row.status !== "停用" && ["%", "％"].includes(row.unit?.trim()));
  const assays = percentages.filter((row) => assayElement(row));
  const symbols = new Map();
  for (const r of candidates) for (const row of r.items || []) {
    const metal = assayElement(row);
    if (metal && row.status !== "停用" && !row.deletedAt && ["%", "％"].includes(row.unit?.trim())) symbols.set(metal[0], metal);
  }
  const waters = percentages.filter((row) => /水分|含水率|moisture/i.test(row.itemName) && !/结晶水/.test(row.itemName));
  const assay = assays.find((row) => row.id === assayId);
  const moisture = waters.find((row) => row.id === moistureId && row.id !== assayId);
  const element = assayElement(assay) || (symbols.size === 1 ? [...symbols.values()][0] : null);
  const elementLabel = element?.[1] || "元素";
  const assayLabel = `${elementLabel}检测项目`;
  const amount = matched ? elementTrial(review, assay, basis, moisture) : null;
  if (!symbols.size) return null;
  return <details className="pr-sub"><summary>按化验报告试算折{elementLabel}量</summary>
    <p>原样基直接用投料重量。干基须按同份报告的水分折干；结晶水不能直接代作游离水。复核选择仅在本页有效。</p>
    {!candidates.length ? <p>暂无同时关联本生产单和本料件的已完成检测报告，折算量待核。</p> : <>
      <div className="pr-fields">
        <label>本料件检测报告<select value={reportId} onChange={(e) => { setReport(e.target.value); setAssay(""); setMoisture(""); setBasis(""); setMatched(false); }}>
          <option value="">选择报告</option>{candidates.map((row) => <option key={row.id} value={row.id}>{row.reportNo}</option>)}</select></label>
        <label>{assayLabel}<select aria-label={assayLabel} value={assayId} onChange={(e) => { setAssay(e.target.value); setBasis(""); setMatched(false); }}>
          <option value="">选择项目</option>{assays.map((row) => <option key={row.id} value={row.id}>{row.itemName} · {row.measuredValue}{row.unit}</option>)}</select></label>
        <label>报告的计量基准<select value={basis} onChange={(e) => { setBasis(e.target.value); setMatched(false); }}>
          <option value="">待确认</option>
          <option value="wet" disabled={!assay || /干基/.test(assay.itemName)}>原样基</option>
          <option value="dry" disabled={!assay || /原样基|湿基/.test(assay.itemName)}>干基</option></select></label>
        {basis === "dry" && <label>同口径水分项目<select value={moistureId} onChange={(e) => { setMoisture(e.target.value); setMatched(false); }}>
          <option value="">选择水分项目</option>{waters.filter((row) => row.id !== assayId).map((row) => <option key={row.id} value={row.id}>{row.itemName} · {row.measuredValue}{row.unit}</option>)}</select></label>}
      </div>
      <label className="pr-check"><input type="checkbox" checked={matched} onChange={(e) => setMatched(e.target.checked)} />{`已核对${elementLabel}项目、计量基准和取样范围，报告覆盖本单全部目标料件投入。`}</label>
      <p><strong>{amount === null ? `本批投料折${elementLabel}量待核` : `本批投料折${elementLabel}量 ${show(amount)} kg ${element[0]}`}</strong></p>
      {amount !== null && <><p>{report.reportNo} · {assay.itemName} {assay.measuredValue}%{basis === "dry" ? ` · 水分 ${moisture.measuredValue}%` : ""}</p>
        {review.actual !== null && <p>{`按登记产出折算 ${show(amount / review.outputQuantity)} kg ${element[0]} / ${review.outputUnit} 产出。`}</p>}</>}
    </>}
    <p>登记版本未保存结构化的基准元素品位，登记元素单耗差待补。</p>
  </details>;
}

function OutsourceEvidence({ record }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState("");
  const { canViewPage } = usePermissions();
  const allowed = canViewPage("p1-outsourcing-orders");
  const list = useRecordSource(open && allowed && record.routeTemplateId ?
    `/p1/outsourcing-orders?manualId=${encodeURIComponent(record.manualId)}` : null, true);
  const orders = (list.data || []).filter((row) => row.manualId === record.manualId && row.routeTemplateId === record.routeTemplateId);
  const id = orders.find((row) => row.id === selected)?.id || orders[0]?.id;
  const detail = useRecordSource(open && id ? `/p1/outsourcing-orders/${encodeURIComponent(id)}` : null);
  const order = detail.data;
  const internal = (record.inputItems || []).filter((row) => row.itemKind === "product_item");
  return <details className="pr-sub" onToggle={(e) => setOpen(e.currentTarget.open)}><summary>追溯委外发料和前驱体返厂</summary>
    <p>按相同手册和加工路线寻找候选外发单。还须核对实物批号，返厂重量属于内部转移。</p>
    {!allowed ? <p>当前账号没有外发单查看权限。</p> : !record.routeTemplateId ? <p>生产单缺少加工路线。</p> :
      list.error ? <p role="alert">{list.error}</p> : list.pending ? <p>正在读取外发单…</p> : !orders.length ? <p>尚无同路线的外发单。</p> :
      <label className="pr-batch">候选外发单<select value={id} onChange={(e) => setSelected(e.target.value)}>{orders.map((row) =>
        <option key={row.id} value={row.id}>{row.outsourcingNo} · {row.outsourcingCompanyName}</option>)}</select></label>}
    {detail.error && <p role="alert">{detail.error}</p>}
    {order && <ul>
      {(order.issueItems || []).map((row) => <li key={row.id}>外发 {row.material?.name} {show(row.issueQuantity)} {row.unit} · {row.inventoryMovement?.movementNo || row.inventoryMovementId || "流水待补"}</li>)}
      {(order.returnItems || []).map((row) => <li key={row.id}>返厂 {row.productItem?.name} {show(row.returnQuantity)} {row.unit} · {row.inventoryMovement?.movementNo || row.inventoryMovementId || "流水待补"}</li>)}
      {internal.map((row) => <li key={row.id}>本厂领用 {row.productItem?.name} {show(row.inputQuantity)} {row.unit} · {row.inventoryMovement?.movementNo || row.inventoryMovementId || "流水待补"}</li>)}
    </ul>}
  </details>;
}

function BatchDetail({ standard, record, material, product }) {
  const { canViewPage } = usePermissions();
  const [checked, setChecked] = useState(false);
  const canInspect = canViewPage("quality-inspections");
  const query = new URLSearchParams({ manualId: standard.manualId, productionRecordId: record.id });
  const quality = useRecordSource(canInspect ? `/quality-inspections?${query}` : null, true);
  const review = productionReview(standard, record, product, material);
  const movements = [...review.input, ...review.output].map((row) => row.inventoryMovement?.movementNo || row.inventoryMovementId).filter(Boolean);
  const reports = quality.data || [];
  return <div className="pr-review">
    <div className="cu-batch-meta"><b>{record.productionNo}</b><span>{record.productionStage} · 关务{record.customsConfirmStatus}</span></div>
    <div className="pr-values"><div><span>本条登记单耗 · {standard.declarationVersion}</span><strong>{show(review.baseline)}</strong><small>{review.unitLabel}</small></div>
      <div><span>本工序实物投入 / 登记产出</span><strong>{show(review.actual)}</strong><small>{review.unitLabel}</small></div></div>
    <p className="pr-meta">{review.unitLabel} · 已过账目标料件 {show(review.inputQuantity)} {review.inputUnit} ÷ 本产品入库 {show(review.outputQuantity)} {review.outputUnit}</p>
    {review.issues.map((issue) => <p key={issue} className="pr-missing">{issue}</p>)}
    {review.difference !== null && <><label className="pr-check"><input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
      我已核对本批合格产量、单位、在制品和委外边界，与该登记版本口径一致。</label>
      {checked && <p className="pr-result">实物单耗差 {show(review.difference)} {review.unitLabel}（本工序实耗减登记值）。</p>}</>}
    <MaterialClassificationReview record={record} />
    <details className="pr-sub"><summary>凭据与核算边界</summary>
      <div className="pr-evidence">
        <dl className="pr-evidence-identifiers">
          <div><dt>生产单</dt><dd>{record.productionNo}</dd></div>
          <div><dt>生产批号</dt><dd>{record.productionBatchNo || "待补"}</dd></div>
          <div><dt>本批质检</dt><dd>{!canInspect ? "当前账号无质检报告查看权限。" : quality.error ||
            (quality.pending ? "正在读取质检报告…" : reports.map((row) => row.reportNo).join("、") || "暂无关联报告")}</dd></div>
        </dl>
        <section className="pr-evidence-group"><h4>库存流水</h4>
          {movements.length === 0 && <p>待补</p>}
          <ul className="pr-evidence-movements">
            {[["料件投入", review.input, "inputQuantity"], ["本产品产出", review.output, "outputQuantity"]].flatMap(([label,items,quantity]) =>
              items.map(row => <li key={label + row.id}><span>{label}</span><strong>{show(row[quantity])} {row.unit}</strong>
                <span>{row.inventoryMovement?.movementNo || row.inventoryMovementId || "流水待补"}</span></li>))}
          </ul>
        </section>
        <section className="pr-evidence-group"><h4>单耗依据</h4>
          <p translate="no">{standard.calculationAttachmentNote || null}</p>{!standard.calculationAttachmentNote && <p>说明待补</p>}
          <ul><li>关联附件列在本条详情中。</li><li>登记值按当前版本读取，历史变更需另对原始凭据。</li></ul>
        </section>
        <section className="pr-evidence-group pr-evidence-scope"><h4>核算边界</h4><ul>
          <li>返厂前驱体是内部转入。</li>
          <li>跨段核对须另列委外与本厂期初期末在制、回收物及待核差额。</li>
          <li>登记产出尚需核实合格数量，单张生产单不能证明全流程损耗。</li>
        </ul></section>
      </div>
    </details>
    <FactoryHandoffReview recordId={record.id} />
    <OutsourceEvidence record={record} />
    {canInspect && quality.data && <AssayTrial review={review} reports={reports} record={record} standard={standard} />}
  </div>;
}

export default function LinkedProductionReview({ standard, material, product }) {
  const { canViewPage } = usePermissions();
  const allowed = canViewPage("p1-production-records");
  const query = new URLSearchParams({ manualId: standard.manualId, consumptionId: standard.id });
  const list = useRecordSource(allowed ? `/p1/production-records?${query}` : null, true);
  const linked = (list.data || []).filter((row) => row.manualId === standard.manualId && row.consumptionId === standard.id);
  const [selected, setSelected] = useState("");
  const id = linked.find((row) => row.id === selected)?.id || linked[0]?.id;
  const detail = useRecordSource(id ? `/p1/production-records/${encodeURIComponent(id)}` : null);
  return <section className="pr-panel"><h3>按生产批次复核单耗</h3>
    <p className="pr-standard-context">{product?.name || standard.productItemId} · {material?.name || standard.materialId} · 登记版本 {standard.declarationVersion || "待核"}</p>
    {!allowed ? <p>当前账号没有生产记录查看权限。</p> : list.error ? <p role="alert">{list.error}</p> :
      list.pending ? <p>正在读取关联生产批次…</p> : !linked.length ? <p>本版本尚无关联生产记录。可在生产投入产出台账为相应批次选择本条单耗。</p> :
      <><label className="pr-batch">生产记录<select value={id} onChange={(e) => setSelected(e.target.value)}>
        {linked.map((row) => <option key={row.id} value={row.id}>{row.productionNo} · {row.productionBatchNo || row.productionStage}</option>)}</select></label>
        {detail.error ? <p role="alert">{detail.error}</p> : detail.data ? <BatchDetail key={id} standard={standard} record={detail.data} material={material} product={product} /> : <p>正在读取生产明细…</p>}
      </>}
  </section>;
}
