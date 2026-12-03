import BusinessRecordList from "../components/BusinessRecordList";
import { useEffect, useState } from "react";
import { apiRequest } from "../api";
import RecordDialog from "../components/RecordDialog.jsx";
import LabelPrintRecordDetailPage from "./LabelPrintRecordDetailPage";
import {
  LABEL_PRINT_OBJECT_TYPE_OPTIONS,
  LABEL_PRINT_RECORD_BOUNDARY_NOTICE,
  LABEL_PRINT_RECORD_EMPTY_TEXT,
  LABEL_PRINT_RECORD_ERROR_TEXT,
  LABEL_PRINT_RECORD_FORBIDDEN_TEXT,
  LABEL_PRINT_RESULT_OPTIONS,
  buildLabelPrintRecordQuery,
  mapLabelPrintRecordRow,
} from "./label-print-record-utils.mjs";

const PAGE_SIZE = 10;

const EMPTY_FILTERS = {
  qrCode: "",
  printResult: "",
  objectTypeCode: "",
  dateFrom: "",
  dateTo: "",
};

function normalizeListError(error) {
  if (error?.status === 401 || error?.status === 403) return "当前账号无权查看标签打印记录。";
  return LABEL_PRINT_RECORD_ERROR_TEXT;
}

export default function LabelPrintRecordListPage() {
  const [recordId, setRecordId] = useState(null);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState(EMPTY_FILTERS);
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState("");

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  async function loadRecords(targetPage = page, targetFilters = appliedFilters) {
    setListLoading(true);
    setListError("");
    try {
      const query = buildLabelPrintRecordQuery({ ...targetFilters, page: targetPage, pageSize: PAGE_SIZE });
      const data = await apiRequest(`/label-print-records${query}`);
      setItems(Array.isArray(data?.items) ? data.items : []);
      setTotal(Number(data?.total || 0));
    } catch (error) {
      setItems([]);
      setTotal(0);
      setListError(normalizeListError(error));
    } finally {
      setListLoading(false);
    }
  }

  useEffect(() => {
    loadRecords(page, appliedFilters);
  }, [page, appliedFilters]);

  function changeFilter(field, value) {
    setFilters((current) => ({ ...current, [field]: value }));
  }

  function applySearch(event) {
    event.preventDefault();
    setPage(1);
    setAppliedFilters({ ...filters });
  }

  function resetFilters() {
    setFilters(EMPTY_FILTERS);
    setAppliedFilters(EMPTY_FILTERS);
    setPage(1);
  }

  const rows = items.map(mapLabelPrintRecordRow);

  return (
    <section className="page-stack">
      <div className="page-heading">
        <div>
          <p className="eyebrow">正式标签打印</p>
          <h2>标签打印记录</h2>
          <p>{LABEL_PRINT_RECORD_BOUNDARY_NOTICE}</p>
        </div>
        <button className="ghost-button" disabled={listLoading} onClick={() => loadRecords(page, appliedFilters)} type="button">
          {listLoading ? "刷新中" : "刷新"}
        </button>
      </div>

      <section className="filter-panel">
        <div className="subsection-header">
          <h3>只读边界</h3>
          <span className="record-count">打印事实追溯，不执行库存动作</span>
        </div>
        <p>{LABEL_PRINT_RECORD_FORBIDDEN_TEXT}</p>
      </section>

      {listError ? <div className="section-error">{listError}</div> : null}

      <form className="filter-panel" onSubmit={applySearch}>
        <div className="filter-row">
          <label className="filter-field">
            关键词 / 内部二维码
            <input
              value={filters.qrCode}
              onChange={(event) => changeFilter("qrCode", event.target.value)}
              placeholder="优先输入内部二维码，如 SIM-..."
            />
          </label>
          <label className="filter-field">
            打印结果
            <select value={filters.printResult} onChange={(event) => changeFilter("printResult", event.target.value)}>
              <option value="">全部</option>
              {LABEL_PRINT_RESULT_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="filter-field">
            对象类型
            <select value={filters.objectTypeCode} onChange={(event) => changeFilter("objectTypeCode", event.target.value)}>
              <option value="">全部</option>
              {LABEL_PRINT_OBJECT_TYPE_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="filter-field">
            开始时间
            <input type="date" value={filters.dateFrom} onChange={(event) => changeFilter("dateFrom", event.target.value)} />
          </label>
          <label className="filter-field">
            结束时间
            <input type="date" value={filters.dateTo} onChange={(event) => changeFilter("dateTo", event.target.value)} />
          </label>
          <div className="filter-actions">
            <button className="primary-button" type="submit">查询</button>
            <button className="ghost-button" onClick={resetFilters} type="button">重置</button>
          </div>
        </div>
      </form>

      <section className="module-surface">
        <div className="subsection-header">
          <h3>正式打印记录</h3>
          <span className="record-count">共 {total} 条</span>
        </div>
        <BusinessRecordList label="正式打印记录">
          <table className="data-table wide-table">
            <thead>
              <tr>
                <th>打印记录</th>
                <th>内部二维码</th>
                <th>对象</th>
                <th>名称</th>
                <th>批次</th>
                <th>净重</th>
                <th>手册</th>
                <th>库位</th>
                <th>打印结果</th>
                <th>补打</th>
                <th>作废</th>
                <th>有效提示</th>
                <th>入口</th>
                <th>打印机</th>
                <th>打印时间</th>
                <th>模板</th>
                <th>查看</th>
              </tr>
            </thead>
            <tbody>
              {listLoading ? (
                <tr>
                  <td colSpan={17}>加载中...</td>
                </tr>
              ) : null}
              {!listLoading && rows.length === 0 ? (
                <tr>
                  <td colSpan={17}>{LABEL_PRINT_RECORD_EMPTY_TEXT}</td>
                </tr>
              ) : null}
              {!listLoading
                ? rows.map((row) => (
                    <tr key={row.id || row.recordNo}>
                      <td><strong>{row.recordNo}</strong></td>
                      <td>{row.qrCode}</td>
                      <td>{row.objectLabel}</td>
                      <td>{row.itemName}</td>
                      <td>{row.batchNo}</td>
                      <td>{row.netWeightLabel}</td>
                      <td>{row.manualNo}</td>
                      <td>{row.location}</td>
                      <td><span className={row.printResultClassName}>{row.printResultLabel}</span></td>
                      <td>{row.isReprintLabel}</td>
                      <td><span className={row.voidStatusClassName}>{row.voidStatusLabel}</span></td>
                      <td><span className={row.effectiveStatusClassName}>{row.effectiveStatusLabel}</span></td>
                      <td>{row.printMode}</td>
                      <td>{row.printerLabel}</td>
                      <td>{row.printedAtLabel}</td>
                      <td>{row.templateLabel}</td>
                      <td>
                        <button
                          className="ghost-button compact"
                          onClick={() => setRecordId(row.id)}
                          type="button"
                        >
                          查看
                        </button>
                      </td>
                    </tr>
                  ))
                : null}
            </tbody>
          </table>
        </BusinessRecordList>
        <div className="pagination">
          <button disabled={page <= 1 || listLoading} onClick={() => setPage((current) => current - 1)} type="button">上一页</button>
          <span>{page} / {totalPages}</span>
          <button disabled={page >= totalPages || listLoading} onClick={() => setPage((current) => current + 1)} type="button">下一页</button>
        </div>
      </section>
      <RecordDialog open={Boolean(recordId)} title="标签打印记录详情" onClose={() => setRecordId(null)}>
        {recordId && <LabelPrintRecordDetailPage key={recordId} recordId={recordId} embedded />}
      </RecordDialog>
    </section>
  );
}
