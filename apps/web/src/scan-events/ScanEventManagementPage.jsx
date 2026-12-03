import FieldRecordDialog from "../scan-events/FieldRecordDialog.jsx";
import useFieldRecordDialog from "../scan-events/useFieldRecordDialog.mjs";
import { readFilteredCsvPages } from "../export/filtered-csv-pages.mjs";
import BusinessRecordList from "../components/BusinessRecordList";
import { useEffect, useState } from "react";
import { apiRequest } from "../api";
import PageGuide from "../components/PageGuide";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import { buildQueryString } from "../customers/customer-utils.mjs";
import {
  SCAN_EVENT_ACTION_OPTIONS,
  SCAN_EVENT_BOUNDARY_TIPS,
  SCAN_EVENT_CONFIRMATION_OPTIONS,
  SCAN_EVENT_RESULT_OPTIONS,
  SCAN_EVENT_SOURCE_OPTIONS,
  buildScanEventCsv,
  buildScanEventCsvFilename,
  buildScanEventFilterPayload,
  getScanEventActionLabel,
  getScanEventResultBadgeClass,
  getScanEventResultLabel,
  getScanEventSourceLabel,
} from "./scan-event-utils.mjs";

const PAGE_SIZE = 10;
const EXPORT_PAGE_SIZE = 100;

function display(value) {
  return value === undefined || value === null || value === "" ? "-" : value;
}

function formatDateTime(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("zh-CN", { hour12: false });
}

function yesNo(value) {
  if (value === undefined || value === null || value === "") return "-";
  return value ? "是" : "否";
}

function StatusText({ error, message }) {
  if (error) return <div className="section-error">{error}</div>;
  if (message) return <div className="section-success">{message}</div>;
  return null;
}

function BoundaryCard() {
  return (
    <section className="qr-object-boundary-card">
      <div>
        <p className="eyebrow">扫码流水边界</p>
        <h3>这里记录扫码事实，不执行库存动作</h3>
        <p>
          扫码流水用于记录谁扫了哪个内部二维码、准备做什么动作、规则是否匹配以及结果提示。它不是库存流水，也不会自动入库、外发、投料或出口。
        </p>
      </div>
      <ul className="qr-object-boundary-list">
        {SCAN_EVENT_BOUNDARY_TIPS.map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ul>
    </section>
  );
}

function RelationCard() {
  const items = [
    { title: "二维码台账", text: "扫码内容会用内部二维码编号查询对象类型、当前状态、料件、成品、进口批次和手册快照。" },
    { title: "状态流转规则", text: "扫码动作会读取规则判断理论上是否允许，但任务69 不改变二维码状态。" },
    { title: "库存流水", text: "理论影响库存只是提示，不会在本页生成正式库存流水。" },
    { title: "PDA", text: "后续 PDA 可以把扫码事实写入这里；当前页面不是 PDA 实时扫码页面。" },
  ];

  return (
    <section className="filter-panel">
      <div className="subsection-header">
        <h3>和现有模块的关系</h3>
        <span className="record-count">先记录事实，后续再做扫码确认和库存联动</span>
      </div>
      <div className="qr-object-usage-grid">
        {items.map((item) => (
          <div className="qr-object-usage-card" key={item.title}>
            <strong>{item.title}</strong>
            <p>{item.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function triggerCsvDownload(csv) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = buildScanEventCsvFilename();
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

function DetailPanel({ detail, loading }) {
  const current = detail;
  if (loading) return <section className="detail-panel">加载详情中...</section>;
  if (!current) return <section className="detail-panel empty-panel">选择一条扫码流水查看详情。</section>;

  return (
    <section className="detail-panel">
      <div className="section-title-row">
        <div>
          <p className="eyebrow">扫码流水详情</p>
          <h3>{current.eventCode}</h3>
        </div>
        <span className={getScanEventResultBadgeClass(current.resultStatus)}>{getScanEventResultLabel(current.resultStatus)}</span>
      </div>

      <div className="detail-grid">
        <div>
          <span>内部二维码</span>
          <strong>{current.qrCode}</strong>
        </div>
        <div>
          <span>对象类型</span>
          <strong>{display(current.objectTypeCode)} / {display(current.objectTypeName)}</strong>
        </div>
        <div>
          <span>动作</span>
          <strong>{getScanEventActionLabel(current.actionCode, current.actionName)}</strong>
        </div>
        <div>
          <span>来源</span>
          <strong>{getScanEventSourceLabel(current.sourceModule)}</strong>
        </div>
        <div>
          <span>扫码前状态</span>
          <strong>{display(current.beforeStatus)}</strong>
        </div>
        <div>
          <span>理论目标状态</span>
          <strong>{display(current.afterStatus)}</strong>
        </div>
        <div>
          <span>规则匹配</span>
          <strong>{yesNo(current.ruleMatched)}</strong>
        </div>
        <div>
          <span>理论影响库存</span>
          <strong>{yesNo(current.isInventoryImpact)}</strong>
        </div>
        <div>
          <span>确认状态</span>
          <strong>{current.confirmationStatus}</strong>
        </div>
        <div>
          <span>扫码时间</span>
          <strong>{formatDateTime(current.scannedAt)}</strong>
        </div>
      </div>

      <div className="sub-panel">
        <h4>关联对象</h4>
        <div className="detail-grid">
          <div>
            <span>状态规则</span>
            <strong>{current.rule?.ruleCode || current.ruleCode || "-"}</strong>
          </div>
          <div>
            <span>进口批次</span>
            <strong>{current.importBatch?.importBatchNo || "-"}</strong>
          </div>
          <div>
            <span>外发加工</span>
            <strong>{current.outsourcingOrder?.outsourcingNo || "-"}</strong>
          </div>
          <div>
            <span>生产记录</span>
            <strong>{current.productionRecord?.productionNo || "-"}</strong>
          </div>
          <div>
            <span>出口批次</span>
            <strong>{current.exportBatch?.exportBatchNo || "-"}</strong>
          </div>
          <div>
            <span>手册</span>
            <strong>{current.manual?.manualNo || "-"}</strong>
          </div>
          <div>
            <span>料件</span>
            <strong>{current.material ? `${current.material.code} / ${current.material.name}` : "-"}</strong>
          </div>
          <div>
            <span>成品/中间品</span>
            <strong>{current.productItem ? `${current.productItem.code} / ${current.productItem.name}` : "-"}</strong>
          </div>
        </div>
      </div>

      <div className="sub-panel">
        <h4>现场信息</h4>
        <div className="detail-grid">
          <div>
            <span>地点 / 库位</span>
            <strong>{display(current.location)}</strong>
          </div>
          <div>
            <span>设备</span>
            <strong>{[current.deviceCode, current.deviceName].filter(Boolean).join(" / ") || "-"}</strong>
          </div>
          <div>
            <span>版本</span>
            <strong>{display(current.appVersion)}</strong>
          </div>
          <div>
            <span>操作人</span>
            <strong>{current.operator?.name || current.operatorNameSnapshot || "-"}</strong>
          </div>
        </div>
      </div>

      <div className="detail-note">
        <span>结果说明</span>
        <p>{current.resultMessage}</p>
      </div>
      <div className="detail-note">
        <span>边界提示</span>
        <p>{current.boundaryNote}</p>
      </div>
      <div className="detail-note">
        <span>备注</span>
        <p>{display(current.remark)}</p>
      </div>
    </section>
  );
}

export default function ScanEventManagementPage() {
  const [filters, setFilters] = useState({
    keyword: "",
    qrCode: "",
    objectTypeCode: "",
    actionCode: "",
    resultStatus: "",
    confirmationStatus: "",
    ruleMatched: "",
    isInventoryImpact: "",
    sourceModule: "",
    location: "",
    deviceCode: "",
    scannedAtFrom: "",
    scannedAtTo: "",
  });
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [objectTypeOptions, setObjectTypeOptions] = useState([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [message, setMessage] = useState("");
  const viewer = useFieldRecordDialog("/scan-events", "扫码流水详情加载失败");
  const { detail, setDetail, loading: detailLoading } = viewer;
  const [exporting, setExporting] = useState(false);
  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);

  async function loadObjectTypes() {
    try {
      const data = await apiRequest("/qr-object-codes/options");
      setObjectTypeOptions(data.items || []);
    } catch (error) {
      setListError(error?.message || "对象类型加载失败");
    }
  }

  async function loadRecords(nextPage = page) {
    setListLoading(true);
    setListError("");
    try {
      const query = buildQueryString({ page: nextPage, pageSize: PAGE_SIZE, ...buildScanEventFilterPayload(filters) });
      const data = await apiRequest(`/scan-events${query}`);
      setItems(data.items || []);
      setTotal(data.total || 0);
    } catch (error) {
      setListError(error?.message || "扫码流水加载失败");
    } finally {
      setListLoading(false);
    }
  }


  useEffect(() => {
    loadObjectTypes();
  }, []);

  useEffect(() => {
    loadRecords(page);
  }, [
    page,
    filters.objectTypeCode,
    filters.actionCode,
    filters.resultStatus,
    filters.confirmationStatus,
    filters.ruleMatched,
    filters.isInventoryImpact,
    filters.sourceModule,
    filters.scannedAtFrom,
    filters.scannedAtTo,
  ]);

  function changeFilter(field, value) {
    setFilters((current) => ({ ...current, [field]: value }));
    setPage(1);
  }

  function applySearch(event) {
    event.preventDefault();
    setPage(1);
    loadRecords(1);
  }

  function resetFilters() {
    setFilters({
      keyword: "",
      qrCode: "",
      objectTypeCode: "",
      actionCode: "",
      resultStatus: "",
      confirmationStatus: "",
      ruleMatched: "",
      isInventoryImpact: "",
      sourceModule: "",
      location: "",
      deviceCode: "",
      scannedAtFrom: "",
      scannedAtTo: "",
    });
    setPage(1);
    setDetail(null);
  }

  async function exportCsv() {
    setExporting(true);
    setListError("");
    try {
      const criteria = buildScanEventFilterPayload(filters);
      const items = await readFilteredCsvPages(page => {
        const query = buildQueryString({ ...criteria, page, pageSize: EXPORT_PAGE_SIZE });
        return apiRequest(`/scan-events${query}`);
      });
      triggerCsvDownload(buildScanEventCsv(items));
      setMessage("已导出当前筛选下的扫码流水对照表");
    } catch (error) {
      setListError(error?.message || "导出失败");
    } finally {
      setExporting(false);
    }
  }

  return (
    <section className="page-stack">
      <PageGuide {...pageGuideContent.scanEvents} />
      <div className="page-heading">
        <div>
          <p className="eyebrow">扫码流水</p>
          <h2>扫码流水列表</h2>
          <p>
            这里记录未来 PDA、网页端扫码或人工模拟扫码产生的事实。当前只做查询和导出，不执行入库、外发、生产、出口或库存联动。
          </p>
        </div>
        <button className="ghost-button" disabled={exporting} onClick={exportCsv} type="button">
          {exporting ? "导出中" : "导出 CSV"}
        </button>
      </div>

      <BoundaryCard />
      <RelationCard />
      <StatusText error={listError} message={message} />

      <form className="filter-panel" onSubmit={applySearch}>
        <div className="filter-row">
          <label className="filter-field">
            关键词
            <input value={filters.keyword} onChange={(event) => changeFilter("keyword", event.target.value)} placeholder="流水号 / 二维码 / 结果说明" />
          </label>
          <label className="filter-field">
            二维码编号
            <input value={filters.qrCode} onChange={(event) => changeFilter("qrCode", event.target.value)} placeholder="SIM-..." />
          </label>
          <label className="filter-field">
            对象类型
            <select value={filters.objectTypeCode} onChange={(event) => changeFilter("objectTypeCode", event.target.value)}>
              <option value="">全部</option>
              {objectTypeOptions.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.code} / {item.name}
                </option>
              ))}
            </select>
          </label>
          <label className="filter-field">
            动作
            <select value={filters.actionCode} onChange={(event) => changeFilter("actionCode", event.target.value)}>
              <option value="">全部</option>
              {SCAN_EVENT_ACTION_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="filter-field">
            结果
            <select value={filters.resultStatus} onChange={(event) => changeFilter("resultStatus", event.target.value)}>
              <option value="">全部</option>
              {SCAN_EVENT_RESULT_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="filter-field">
            确认状态
            <select value={filters.confirmationStatus} onChange={(event) => changeFilter("confirmationStatus", event.target.value)}>
              <option value="">全部</option>
              {SCAN_EVENT_CONFIRMATION_OPTIONS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <label className="filter-field">
            规则匹配
            <select value={filters.ruleMatched} onChange={(event) => changeFilter("ruleMatched", event.target.value)}>
              <option value="">全部</option>
              <option value="true">是</option>
              <option value="false">否</option>
            </select>
          </label>
          <label className="filter-field">
            理论影响库存
            <select value={filters.isInventoryImpact} onChange={(event) => changeFilter("isInventoryImpact", event.target.value)}>
              <option value="">全部</option>
              <option value="true">是</option>
              <option value="false">否</option>
            </select>
          </label>
          <label className="filter-field">
            来源
            <select value={filters.sourceModule} onChange={(event) => changeFilter("sourceModule", event.target.value)}>
              <option value="">全部</option>
              {SCAN_EVENT_SOURCE_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="filter-field">
            地点
            <input value={filters.location} onChange={(event) => changeFilter("location", event.target.value)} placeholder="原料仓 / 成品仓" />
          </label>
          <label className="filter-field">
            设备编号
            <input value={filters.deviceCode} onChange={(event) => changeFilter("deviceCode", event.target.value)} placeholder="PDA-001" />
          </label>
          <label className="filter-field">
            开始时间
            <input type="date" value={filters.scannedAtFrom} onChange={(event) => changeFilter("scannedAtFrom", event.target.value)} />
          </label>
          <label className="filter-field">
            结束时间
            <input type="date" value={filters.scannedAtTo} onChange={(event) => changeFilter("scannedAtTo", event.target.value)} />
          </label>
          <div className="filter-actions">
            <button className="primary-button" type="submit">查询</button>
            <button className="ghost-button" onClick={resetFilters} type="button">重置</button>
          </div>
        </div>
      </form>

      <section className="module-surface">
        <div className="subsection-header">
          <h3>扫码流水列表</h3>
          <span className="record-count">共 {total} 条</span>
        </div>
        <BusinessRecordList label="扫码流水列表">
          <table className="data-table wide-table">
            <thead>
              <tr>
                <th>流水号</th>
                <th>二维码编号</th>
                <th>对象类型</th>
                <th>动作</th>
                <th>状态变化</th>
                <th>结果</th>
                <th>规则匹配</th>
                <th>理论影响库存</th>
                <th>确认状态</th>
                <th>来源/地点</th>
                <th>扫码时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {listLoading ? (
                <tr>
                  <td colSpan={12}>加载中...</td>
                </tr>
              ) : null}
              {!listLoading && items.length === 0 ? (
                <tr>
                  <td colSpan={12}>暂无扫码流水。</td>
                </tr>
              ) : null}
              {!listLoading && items.map((item) => (
                <tr key={item.id}>
                  <td>{item.eventCode}</td>
                  <td>{item.qrCode}</td>
                  <td>{display(item.objectTypeCode)} / {display(item.objectTypeName)}</td>
                  <td>{getScanEventActionLabel(item.actionCode, item.actionName)}</td>
                  <td>{display(item.beforeStatus)} → {display(item.afterStatus)}</td>
                  <td><span className={getScanEventResultBadgeClass(item.resultStatus)}>{getScanEventResultLabel(item.resultStatus)}</span></td>
                  <td>{yesNo(item.ruleMatched)}</td>
                  <td>{yesNo(item.isInventoryImpact)}</td>
                  <td>{item.confirmationStatus}</td>
                  <td>{getScanEventSourceLabel(item.sourceModule)} / {display(item.location)}</td>
                  <td>{formatDateTime(item.scannedAt)}</td>
                  <td>
                    <button className="ghost-button compact" onClick={() => viewer.show(item)} type="button">
                      详情
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </BusinessRecordList>
        <div className="pagination">
          <button disabled={page <= 1} onClick={() => setPage((current) => current - 1)} type="button">上一页</button>
          <span>{page} / {totalPages}</span>
          <button disabled={page >= totalPages} onClick={() => setPage((current) => current + 1)} type="button">下一页</button>
        </div>
      </section>

      <FieldRecordDialog viewer={viewer} title="扫码流水详情">
        <DetailPanel detail={detail} loading={detailLoading} />
      </FieldRecordDialog>
    </section>
  );
}
