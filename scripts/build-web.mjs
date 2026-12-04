/**
 * Build single-file zero-network offline HTML workbench (web/index.html)
 * Embeds the exact same deterministic parser, tax engine, exporter, and synthetic demo CSV
 * from src/ and examples/ so CLI and Web outputs match to the exact cent.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.join(__dirname, '..');

function stripEsmKeywords(code) {
  return code
    .replace(/^import\s+\{[\s\S]*?\}\s+from\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^export\s+(async\s+)?function\s+/gm, '$1function ')
    .replace(/^export\s+const\s+/gm, 'const ');
}

const parserSrc = stripEsmKeywords(fs.readFileSync(path.join(rootDir, 'src', 'csv-parser.mjs'), 'utf8'));
const engineSrc = stripEsmKeywords(fs.readFileSync(path.join(rootDir, 'src', 'tax-engine.mjs'), 'utf8'));
const exporterSrc = stripEsmKeywords(fs.readFileSync(path.join(rootDir, 'src', 'report-exporter.mjs'), 'utf8'));
const sampleCsvText = fs.readFileSync(path.join(rootDir, 'examples', 'sample-orders-2026.csv'), 'utf8').replace(/^\uFEFF/, '');
const sampleCfgJson = fs.readFileSync(path.join(rootDir, 'examples', 'sample-config.json'), 'utf8').trim();

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>中国个人网店 / 个体户 2026 新规税务精算台 · Xianyu Tax Skill</title>
  <style>
    :root {
      --bg-page: #F6F7F9;
      --bg-card: #FFFFFF;
      --bg-subtle: #F3F4F6;
      --bg-hover: #EBEEF2;
      --border-main: #E5E7EB;
      --border-strong: #D1D5DB;
      --text-primary: #111827;
      --text-secondary: #4B5563;
      --text-muted: #6B7280;
      --accent: #1D4ED8;
      --accent-hover: #1E40AF;
      --accent-soft: #EFF6FF;
      --accent-border: #BFDBFE;
      --positive-text: #15803D;
      --positive-bg: #F0FDF4;
      --positive-border: #BBF7D0;
      --danger-text: #B91C1C;
      --danger-bg: #FEF2F2;
      --danger-border: #FECACA;
      --warn-text: #92400E;
      --warn-bg: #FFFBEB;
      --warn-border: #FDE68A;
      --font-ui: "Microsoft YaHei UI", "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", system-ui, -apple-system, sans-serif;
      --radius-card: 10px;
      --radius-ctrl: 7px;
    }

    * { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      font-family: var(--font-ui);
      background: var(--bg-page);
      color: var(--text-primary);
      font-size: 13px;
      line-height: 1.65;
      -webkit-font-smoothing: antialiased;
    }

    .tnum {
      font-variant-numeric: tabular-nums;
      font-feature-settings: "tnum" 1;
    }

    /* Top Navigation Bar (Single Primary CTA State Machine) */
    .topbar {
      background: var(--bg-card);
      border-bottom: 1px solid var(--border-main);
      padding: 0 24px;
      height: 58px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      position: sticky;
      top: 0;
      z-index: 20;
    }

    .brand-group {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .brand-icon {
      width: 32px;
      height: 32px;
      border-radius: 8px;
      background: var(--accent-soft);
      border: 1px solid var(--accent-border);
      color: var(--accent);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .brand-title {
      font-size: 15px;
      font-weight: 600;
      line-height: 1.35;
      color: var(--text-primary);
    }

    .offline-pill {
      height: 26px;
      padding: 0 10px;
      border-radius: var(--radius-ctrl);
      background: var(--bg-subtle);
      border: 1px solid var(--border-main);
      color: var(--text-secondary);
      font-size: 11.5px;
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }

    .topbar-actions {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .btn {
      height: 32px;
      padding: 0 13px;
      border-radius: var(--radius-ctrl);
      font-family: var(--font-ui);
      font-size: 13px;
      font-weight: 400;
      border: 1px solid var(--border-main);
      background: var(--bg-card);
      color: var(--text-primary);
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      transition: background-color 0.14s ease, border-color 0.14s ease;
      white-space: nowrap;
    }

    .btn:hover {
      background: var(--bg-subtle);
      border-color: var(--border-strong);
    }

    .btn-primary {
      background: var(--accent);
      border-color: var(--accent);
      color: #FFFFFF;
      font-weight: 600;
    }

    .btn-primary:hover {
      background: var(--accent-hover);
      border-color: var(--accent-hover);
    }

    .seg-group {
      display: inline-flex;
      height: 32px;
      padding: 2px;
      background: var(--bg-subtle);
      border: 1px solid var(--border-main);
      border-radius: var(--radius-ctrl);
      align-items: center;
    }

    .seg-btn {
      height: 26px;
      padding: 0 11px;
      border: none;
      background: transparent;
      border-radius: 5px;
      font-family: var(--font-ui);
      font-size: 11.5px;
      font-weight: 400;
      color: var(--text-secondary);
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      white-space: nowrap;
    }

    .seg-btn.active {
      background: var(--bg-card);
      color: var(--text-primary);
      font-weight: 600;
      box-shadow: 0 1px 2px rgba(17, 24, 39, 0.06);
    }

    /* Main Grid Layout */
    .workspace {
      max-width: 1400px;
      margin: 0 auto;
      padding: 20px 24px 36px;
      display: grid;
      grid-template-columns: 332px minmax(0, 1fr);
      gap: 20px;
      align-items: start;
    }

    .card {
      background: var(--bg-card);
      border: 1px solid var(--border-main);
      border-radius: var(--radius-card);
    }

    .sidebar-panel {
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .section-head {
      font-size: 15px;
      font-weight: 600;
      line-height: 1.4;
      color: var(--text-primary);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      white-space: nowrap;
    }

    .field-group {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding-top: 12px;
      border-top: 1px solid var(--border-main);
    }

    .field-group:first-of-type {
      border-top: none;
      padding-top: 0;
    }

    .group-caption {
      font-size: 13px;
      font-weight: 600;
      color: var(--text-primary);
    }

    .form-row {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .form-grid-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
    }

    label {
      font-size: 11.5px;
      color: var(--text-secondary);
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    input[type="text"],
    input[type="number"],
    input[type="date"],
    select {
      height: 32px;
      padding: 0 10px;
      border-radius: var(--radius-ctrl);
      border: 1px solid var(--border-main);
      background: var(--bg-card);
      font-family: var(--font-ui);
      font-size: 13px;
      color: var(--text-primary);
      font-variant-numeric: tabular-nums;
      width: 100%;
    }

    input:focus, select:focus {
      outline: none;
      border-color: var(--accent);
    }

    .hint-text {
      font-size: 11.5px;
      color: var(--text-muted);
      line-height: 1.5;
    }

    /* Dropzone Empty State */
    .drop-empty {
      padding: 48px 32px;
      text-align: center;
      border: 1.5px dashed var(--border-strong);
      border-radius: var(--radius-card);
      background: var(--bg-card);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      cursor: pointer;
      transition: border-color 0.15s ease, background-color 0.15s ease;
    }

    .drop-empty.dragover {
      border-color: var(--accent);
      background: var(--accent-soft);
    }

    .drop-title {
      font-size: 15px;
      font-weight: 600;
      color: var(--text-primary);
    }

    .drop-desc {
      max-width: 560px;
      font-size: 13px;
      color: var(--text-secondary);
    }

    /* KPI Summary Strip */
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
      margin-bottom: 16px;
    }

    .kpi-card {
      padding: 15px 16px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .kpi-label {
      font-size: 11.5px;
      color: var(--text-secondary);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      white-space: nowrap;
    }

    .kpi-value {
      font-size: 24px;
      font-weight: 700;
      line-height: 1.25;
      color: var(--text-primary);
    }

    .kpi-value.saving {
      color: var(--positive-text);
    }

    .kpi-sub {
      font-size: 11.5px;
      color: var(--text-muted);
      line-height: 1.45;
    }

    /* Notice Banner */
    .banner {
      padding: 11px 14px;
      border-radius: var(--radius-ctrl);
      font-size: 13px;
      margin-bottom: 14px;
      display: flex;
      align-items: flex-start;
      gap: 10px;
    }

    .banner-danger {
      background: var(--danger-bg);
      border: 1px solid var(--danger-border);
      color: var(--danger-text);
    }

    .banner-positive {
      background: var(--positive-bg);
      border: 1px solid var(--positive-border);
      color: var(--positive-text);
    }

    .banner-warn {
      background: var(--warn-bg);
      border: 1px solid var(--warn-border);
      color: var(--warn-text);
    }

    /* Main Content Card & View Tabs */
    .main-card-header {
      padding: 12px 16px;
      border-bottom: 1px solid var(--border-main);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }

    .tab-bar {
      display: inline-flex;
      height: 34px;
      padding: 3px;
      background: var(--bg-subtle);
      border: 1px solid var(--border-main);
      border-radius: var(--radius-ctrl);
      gap: 2px;
    }

    .tab-item {
      height: 26px;
      padding: 0 13px;
      border: none;
      background: transparent;
      border-radius: 5px;
      font-family: var(--font-ui);
      font-size: 13px;
      font-weight: 400;
      color: var(--text-secondary);
      cursor: pointer;
      display: inline-flex;
      align-items: center;
    }

    .tab-item.active {
      background: var(--bg-card);
      color: var(--accent);
      font-weight: 600;
      box-shadow: 0 1px 2px rgba(17, 24, 39, 0.06);
    }

    .panel-body {
      padding: 16px;
    }

    .sub-block + .sub-block {
      margin-top: 22px;
    }

    .sub-title {
      font-size: 15px;
      font-weight: 600;
      line-height: 1.4;
      margin-bottom: 10px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .table-wrap {
      overflow-x: auto;
      border: 1px solid var(--border-main);
      border-radius: var(--radius-ctrl);
    }

    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
    }

    th {
      background: var(--bg-subtle);
      color: var(--text-secondary);
      font-size: 11.5px;
      font-weight: 400;
      text-align: left;
      padding: 9px 10px;
      border-bottom: 1px solid var(--border-main);
      white-space: nowrap;
    }

    td {
      padding: 9px 10px;
      border-bottom: 1px solid var(--border-main);
      color: var(--text-primary);
      vertical-align: middle;
    }

    tr:last-child td {
      border-bottom: none;
    }

    th.num, td.num {
      text-align: right;
      font-variant-numeric: tabular-nums;
    }

    .tag-neutral {
      display: inline-flex;
      align-items: center;
      height: 22px;
      padding: 0 8px;
      border-radius: 5px;
      font-size: 11.5px;
      background: var(--bg-subtle);
      border: 1px solid var(--border-main);
      color: var(--text-secondary);
      white-space: nowrap;
      flex-shrink: 0;
    }

    .tag-highlight {
      display: inline-flex;
      align-items: center;
      height: 22px;
      padding: 0 8px;
      border-radius: 5px;
      font-size: 11.5px;
      background: var(--accent-soft);
      border: 1px solid var(--accent-border);
      color: var(--accent);
      white-space: nowrap;
      flex-shrink: 0;
    }

    td.nowrap {
      white-space: nowrap;
    }

    .compare-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
    }

    .compare-box {
      padding: 14px 16px;
      border: 1px solid var(--border-main);
      border-radius: var(--radius-ctrl);
      background: var(--bg-card);
    }

    .compare-box.recommended {
      border-color: var(--accent);
      background: var(--accent-soft);
    }

    .kv-list {
      display: flex;
      flex-direction: column;
      gap: 7px;
      margin-top: 8px;
    }

    .kv-row {
      display: flex;
      justify-content: space-between;
      font-size: 13px;
    }

    .kv-key { color: var(--text-secondary); }
    .kv-val { font-variant-numeric: tabular-nums; color: var(--text-primary); }

    .toast {
      position: fixed;
      bottom: 20px;
      right: 24px;
      background: #111827;
      color: #FFFFFF;
      padding: 9px 14px;
      border-radius: var(--radius-ctrl);
      font-size: 13px;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.18s ease;
      z-index: 50;
    }

    .toast.show { opacity: 1; }

    @media (max-width: 1080px) {
      .workspace { grid-template-columns: 1fr; }
      .kpi-grid { grid-template-columns: repeat(2, 1fr); }
      .compare-grid { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <input type="file" id="csvFileInput" accept=".csv,.tsv,.txt" style="display:none" />

  <header class="topbar">
    <div class="brand-group">
      <div class="brand-icon" aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
          <rect x="4" y="3" width="16" height="18" rx="2"></rect>
          <line x1="8" y1="8" x2="16" y2="8"></line>
          <line x1="8" y1="12" x2="16" y2="12"></line>
          <line x1="8" y1="16" x2="12" y2="16"></line>
        </svg>
      </div>
      <div>
        <div class="brand-title" id="uiBrandTitle">中国个人网店 / 个体户 2026 新规税务精算台</div>
      </div>
      <span class="offline-pill" id="uiOfflineBadge">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
        </svg>
        <span id="uiOfflineText">纯本地离线核算 · 零网络请求</span>
      </span>
    </div>

    <div class="topbar-actions">
      <div class="seg-group" role="group" aria-label="Language Switch">
        <button type="button" class="seg-btn active" id="langZhBtn">中文</button>
        <button type="button" class="seg-btn" id="langEnBtn">EN</button>
      </div>
      <button type="button" class="btn" id="loadSampleBtn">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
          <polygon points="5 3 19 12 5 21 5 3"></polygon>
        </svg>
        <span id="uiSampleBtnText">体验仿真示例账本</span>
      </button>
      <button type="button" class="btn" id="reimportBtn" style="display:none">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
          <polyline points="17 8 12 3 7 8"></polyline>
          <line x1="12" y1="3" x2="12" y2="15"></line>
        </svg>
        <span id="uiReimportText">更换订单表</span>
      </button>
      <button type="button" class="btn btn-primary" id="primaryActionBtn">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
          <polyline points="7 10 12 15 17 10"></polyline>
          <line x1="12" y1="15" x2="12" y2="3"></line>
        </svg>
        <span id="uiPrimaryBtnText">导入订单 CSV</span>
      </button>
    </div>
  </header>

  <main class="workspace">
    <!-- Left Parameter Control Sidebar -->
    <aside class="card sidebar-panel">
      <div class="section-head">
        <span id="uiParamTitle">精算参数配置</span>
        <span class="tag-neutral tnum" id="fileMetaTag">待导入数据</span>
      </div>

      <div class="field-group">
        <div class="group-caption" id="grpSplitTitle">1. 换照分界与增值税地区</div>
        <div class="form-row">
          <label for="cutoffInput">
            <span id="lblCutoff">个体户亮照前最后一天 (确认收货口径)</span>
            <a href="#clear" id="clearCutoffLink" style="color:var(--accent);text-decoration:none;">清空</a>
          </label>
          <input type="date" id="cutoffInput" value="2026-10-15" />
          <div class="hint-text" id="hintCutoff">该日 23:59:59 前按自然人日满 1000 元计税，次日起转新个体户季 30 万免税。</div>
        </div>
        <div class="form-row">
          <label><span id="lblSurtax">附加税减半地区档位</span></label>
          <div class="seg-group" style="width:100%">
            <button type="button" class="seg-btn active" data-surtax="county" style="flex:1">县城/镇 (5%)</button>
            <button type="button" class="seg-btn" data-surtax="urban" style="flex:1">市区 (6%)</button>
            <button type="button" class="seg-btn" data-surtax="rural" style="flex:1">其他 (3%)</button>
          </div>
        </div>
      </div>

      <div class="field-group">
        <div class="group-caption" id="grpFormATitle">2. 个税 A/B 表与成本核定</div>
        <div class="form-grid-2">
          <div class="form-row">
            <label for="costRateInput"><span id="lblCostRate">综合成本率 (%)</span></label>
            <input type="number" id="costRateInput" min="0" max="100" step="0.1" value="90.0" />
          </div>
          <div class="form-row">
            <label for="residualInput"><span id="lblResidual">上期其他收入残留(元)</span></label>
            <input type="number" id="residualInput" min="0" step="100" value="12500" />
          </div>
        </div>
        <div class="form-row">
          <label for="platIncomeInput"><span id="lblPlatIncome">税局端已同步季度净额 (逗号分隔，留空自动估算)</span></label>
          <input type="text" id="platIncomeInput" placeholder="例如: 16660, 16776, 18370" />
        </div>
      </div>

      <div class="field-group">
        <div class="group-caption" id="grpWageTitle">3. 外部工资与 6 万免征额分配</div>
        <div class="form-row">
          <label for="wageInput"><span id="lblWage">全年外部单位税前工资 (元)</span></label>
          <input type="number" id="wageInput" min="0" step="1000" value="144000" />
        </div>
        <div class="form-grid-2">
          <div class="form-row">
            <label for="socialInput"><span id="lblSocial">三险一金个人部分</span></label>
            <input type="number" id="socialInput" min="0" step="500" value="21600" />
          </div>
          <div class="form-row">
            <label for="specialInput"><span id="lblSpecial">专项附加扣除全年</span></label>
            <input type="number" id="specialInput" min="0" step="1000" value="18000" />
          </div>
        </div>
      </div>

      <div class="field-group">
        <div class="group-caption" id="grpInvTitle">4. 进货票与运费票合规体检</div>
        <div class="form-grid-2">
          <div class="form-row">
            <label for="purchaseInvInput"><span id="lblPurchaseInv">采购进货普票(元)</span></label>
            <input type="number" id="purchaseInvInput" min="0" step="500" value="82800" />
          </div>
          <div class="form-row">
            <label for="freightInvInput"><span id="lblFreightInv">快递物流普票(元)</span></label>
            <input type="number" id="freightInvInput" min="0" step="10" value="238" />
          </div>
        </div>
      </div>
    </aside>

    <!-- Right Workbench Stage -->
    <section id="stageContainer">
      <!-- Empty Dropzone State -->
      <div class="drop-empty" id="emptyDropzone">
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#1D4ED8" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
          <polyline points="14 2 14 8 20 8"></polyline>
          <line x1="12" y1="18" x2="12" y2="12"></line>
          <line x1="9" y1="15" x2="15" y2="15"></line>
        </svg>
        <div class="drop-title" id="uiDropTitle">拖入闲鱼 / 闲管家 / 千牛 / 拼多多 / 抖店导出订单 CSV</div>
        <div class="drop-desc" id="uiDropDesc">
          自动兼容 UTF-8 与 Windows GBK/GB18030 编码，按确认收货口径切分「个人身份段」与「新个体工商户段」，剔除单日未满 1,000 元免税日并输出税务备查底稿。所有计算 100% 在本地浏览器内存完成。
        </div>
        <div style="display:flex;gap:10px;margin-top:6px;">
          <button type="button" class="btn btn-primary" id="emptyImportBtn">选择本地订单 CSV</button>
          <button type="button" class="btn" id="emptySampleBtn">一键加载 2026 仿真示例账本</button>
        </div>
      </div>

      <!-- Loaded Dashboard State -->
      <div id="dashboardContent" style="display:none">
        <div id="alertBannerSlot"></div>

        <div class="kpi-grid">
          <div class="card kpi-card">
            <div class="kpi-label">
              <span id="kpi1Label">自然人待缴增值税及附加</span>
              <span class="tag-neutral tnum" id="kpi1Tag">日1000起征</span>
            </div>
            <div class="kpi-value tnum" id="kpi1Value">¥0.00</div>
            <div class="kpi-sub tnum" id="kpi1Sub">免税0天 · 法定期限至次年06-30</div>
          </div>

          <div class="card kpi-card">
            <div class="kpi-label">
              <span id="kpi2Label">办个体户执照已省增值税</span>
              <span class="tag-highlight tnum" id="kpi2Tag">季30万免征</span>
            </div>
            <div class="kpi-value saving tnum" id="kpi2Value">¥0.00</div>
            <div class="kpi-sub tnum" id="kpi2Sub">若年初即办照全年可省 ¥0.00</div>
          </div>

          <div class="card kpi-card">
            <div class="kpi-label">
              <span id="kpi3Label">A表「其他收入」应填值</span>
              <span class="tag-neutral tnum" id="kpi3Tag">防重计核验</span>
            </div>
            <div class="kpi-value tnum" id="kpi3Value">¥0.00</div>
            <div class="kpi-sub tnum" id="kpi3Sub">必先清空上期残留旧值</div>
          </div>

          <div class="card kpi-card">
            <div class="kpi-label">
              <span id="kpi4Label">6万免征额最优省税差额</span>
              <span class="tag-neutral tnum" id="kpi4Tag">运费合规</span>
            </div>
            <div class="kpi-value saving tnum" id="kpi4Value">¥0.00</div>
            <div class="kpi-sub tnum" id="kpi4Sub">放工资侧 vs 放网店侧对比</div>
          </div>
        </div>

        <div class="card">
          <div class="main-card-header">
            <div class="tab-bar" role="tablist">
              <button type="button" class="tab-item active" data-tab="overview" id="tabBtnOverview">分界与双口径总表</button>
              <button type="button" class="tab-item" data-tab="dailyvat" id="tabBtnDaily">按日1000元增值税台账</button>
              <button type="button" class="tab-item" data-tab="deduct" id="tabBtnDeduct">6万免征额与发票体检</button>
              <button type="button" class="tab-item" data-tab="orders" id="tabBtnOrders">完结订单备查明细</button>
            </div>
            <div class="hint-text tnum" id="summaryRightNote"></div>
          </div>

          <!-- Tab 1: Overview & Dual Caliber & Form A -->
          <div class="panel-body" id="tabPanelOverview">
            <div class="sub-block">
              <div class="sub-title">
                <span>个人身份阶段 vs 新个体工商户阶段切分总表（按确认收货口径）</span>
                <span class="tag-neutral">依据《2025年第15号公告》报送口径</span>
              </div>
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>纳税主体阶段</th>
                      <th>覆盖日期区间</th>
                      <th class="num">确认收货单数</th>
                      <th class="num">含税实付总额</th>
                      <th class="num">售后退款</th>
                      <th class="num">确认收货净销售额</th>
                      <th>适用增值税规则</th>
                    </tr>
                  </thead>
                  <tbody id="splitTableBody"></tbody>
                </table>
              </div>
            </div>

            <div class="sub-block">
              <div class="sub-title">
                <span>个人所得税《其他经营所得（A表）》第 2 步计税信息精确填报单</span>
                <span class="tag-neutral tnum" id="formAPeriodBadge"></span>
              </div>
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>个税 App 填报栏位</th>
                      <th class="num">精确应填金额</th>
                      <th>防重计与合规填报要点</th>
                    </tr>
                  </thead>
                  <tbody id="formATableBody"></tbody>
                </table>
              </div>
            </div>

            <div class="sub-block">
              <div class="sub-title">
                <span>季度双口径交叉对账表（解释后台下单流水与税局预填数差异）</span>
              </div>
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>季度</th>
                      <th class="num">确认收货笔数</th>
                      <th class="num">确认收货净额 (税局预填口径)</th>
                      <th class="num">下单付款笔数</th>
                      <th class="num">下单时间净额</th>
                      <th class="num">跨季口径差额</th>
                    </tr>
                  </thead>
                  <tbody id="quarterDualBody"></tbody>
                </table>
              </div>
            </div>
          </div>

          <!-- Tab 2: Daily 1,000 CNY VAT Threshold Ledger -->
          <div class="panel-body" id="tabPanelDaily" style="display:none">
            <div class="sub-title">
              <span>2026 新《增值税法》亮照前自然人按日 1,000 元（不含税）起征点筛查明细</span>
              <div class="seg-group">
                <button type="button" class="seg-btn active" data-dayfilter="all">全部成交日</button>
                <button type="button" class="seg-btn" data-dayfilter="exempt">仅看免税日(&lt;1000)</button>
                <button type="button" class="seg-btn" data-dayfilter="taxable">仅看应税日(&ge;1000)</button>
              </div>
            </div>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>确认收货日期</th>
                    <th>季度</th>
                    <th class="num">当日单数</th>
                    <th class="num">含税净销售额</th>
                    <th class="num">折算不含税销售额</th>
                    <th>起征点判定</th>
                    <th class="num">应纳增值税(1%)</th>
                    <th class="num">减半附加税</th>
                    <th class="num">当日税费合计</th>
                  </tr>
                </thead>
                <tbody id="dailyVatBody"></tbody>
              </table>
            </div>
          </div>

          <!-- Tab 3: 60k Basic Deduction Optimizer & Invoice Compliance -->
          <div class="panel-body" id="tabPanelDeduct" style="display:none">
            <div class="sub-block">
              <div class="sub-title">
                <span>年度 60,000 元基本减除额跨税目最优分配器（外部工资综合所得 vs 网店经营所得）</span>
                <span class="tag-highlight" id="deductBestBadge"></span>
              </div>
              <div class="compare-grid" id="deductCompareGrid"></div>
            </div>

            <div class="sub-block">
              <div class="sub-title">
                <span>多店进货票 / 运费票金税指标合规体检（单均运费 ÷ 净单数防串票预警）</span>
                <span class="tag-neutral tnum" id="freightStatusBadge"></span>
              </div>
              <div id="invoiceAlertsBox" style="margin-bottom:12px;"></div>
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>核验维度</th>
                      <th class="num">当前核算数值</th>
                      <th>合规参考范围</th>
                      <th>体检结论</th>
                    </tr>
                  </thead>
                  <tbody id="invoiceCheckBody"></tbody>
                </table>
              </div>
            </div>
          </div>

          <!-- Tab 4: Completed Order Audit Trail -->
          <div class="panel-body" id="tabPanelOrders" style="display:none">
            <div class="sub-title">
              <span>已确认收货有效订单备查明细表</span>
              <div class="seg-group">
                <button type="button" class="seg-btn active" data-ordfilter="all">全部阶段</button>
                <button type="button" class="seg-btn" data-ordfilter="pre">亮照前·自然人段</button>
                <button type="button" class="seg-btn" data-ordfilter="post">亮照后·新个体户段</button>
              </div>
            </div>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>归属主体阶段</th>
                    <th>确认收货时间</th>
                    <th>订单编号</th>
                    <th>店铺账号</th>
                    <th>商品名称</th>
                    <th class="num">实付金额</th>
                    <th class="num">退款</th>
                    <th class="num">净成交额</th>
                    <th>物流承运</th>
                  </tr>
                </thead>
                <tbody id="ordersTableBody"></tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </section>
  </main>

  <div class="toast" id="toastBox"></div>

  <script>
    // === Embedded Isomorphic Tax Engine (100% identical to src/) ===
${parserSrc}
${engineSrc}
${exporterSrc}

    const EMBEDDED_SAMPLE_CSV = ${JSON.stringify(sampleCsvText)};
    const EMBEDDED_SAMPLE_CONFIG = ${sampleCfgJson};

    const state = {
      lang: 'zh',
      parsedCsv: null,
      fileName: '',
      surtaxRegion: 'county',
      activeTab: 'overview',
      dayFilter: 'all',
      orderFilter: 'all',
      lastReport: null
    };

    const I18N = {
      zh: {
        brandTitle: '中国个人网店 / 个体户 2026 新规税务精算台',
        offlineText: '纯本地离线核算 · 零网络请求',
        sampleBtn: '体验仿真示例账本',
        reimportBtn: '更换订单表',
        importCsv: '导入订单 CSV',
        exportCsv: '导出备查 CSV 底稿 (3表)',
        paramTitle: '精算参数配置',
        tabOverview: '分界与双口径总表',
        tabDaily: '按日1000元增值税台账',
        tabDeduct: '6万免征额与发票体检',
        tabOrders: '完结订单备查明细'
      },
      en: {
        brandTitle: 'China Indie E-Commerce 2026 Tax Workbench',
        offlineText: '100% Local Offline · Zero Network Calls',
        sampleBtn: 'Load 2026 Synthetic Demo',
        reimportBtn: 'Switch CSV',
        importCsv: 'Import Order CSV',
        exportCsv: 'Export Audit CSVs (3 Files)',
        paramTitle: 'Tax Parameters',
        tabOverview: 'Entity Split & Filing',
        tabDaily: 'Daily 1,000 CNY VAT Ledger',
        tabDeduct: '60k Deduction & Invoice Audit',
        tabOrders: 'Completed Orders'
      }
    };

    function fmtMoney(num) {
      const val = Number(num || 0);
      const sign = val < 0 ? '-' : '';
      const abs = Math.abs(val).toFixed(2);
      const parts = abs.split('.');
      parts[0] = parts[0].replace(/\\B(?=(\\d{3})+(?!\\d))/g, ',');
      return sign + '¥' + parts[0] + '.' + parts[1];
    }

    function showToast(msg) {
      const el = document.getElementById('toastBox');
      el.textContent = msg;
      el.classList.add('show');
      clearTimeout(showToast._timer);
      showToast._timer = setTimeout(() => el.classList.remove('show'), 2600);
    }

    function readConfigFromInputs() {
      const cutoffVal = document.getElementById('cutoffInput').value.trim();
      const platText = document.getElementById('platIncomeInput').value.trim();
      const platArr = platText
        ? platText.split(/[,，]/).map((s) => Number(s.trim())).filter((n) => Number.isFinite(n) && n >= 0)
        : null;

      return {
        cutoffDate: cutoffVal || null,
        surtaxRegion: state.surtaxRegion,
        costRate: Math.min(1, Math.max(0, Number(document.getElementById('costRateInput').value || 90) / 100)),
        previousOtherIncomeResidual: Math.max(0, Number(document.getElementById('residualInput').value || 0)),
        platformReportedQuarters: platArr && platArr.length > 0 ? platArr : null,
        annualWageGross: Math.max(0, Number(document.getElementById('wageInput').value || 0)),
        annualSocialInsurance: Math.max(0, Number(document.getElementById('socialInput').value || 0)),
        annualSpecialAdditional: Math.max(0, Number(document.getElementById('specialInput').value || 0)),
        purchaseInvoiceYuan: Math.max(0, Number(document.getElementById('purchaseInvInput').value || 0)),
        freightInvoiceYuan: Math.max(0, Number(document.getElementById('freightInvInput').value || 0))
      };
    }

    function applyLanguage() {
      const t = I18N[state.lang];
      document.getElementById('uiBrandTitle').textContent = t.brandTitle;
      document.getElementById('uiOfflineText').textContent = t.offlineText;
      document.getElementById('uiSampleBtnText').textContent = t.sampleBtn;
      document.getElementById('uiReimportText').textContent = t.reimportBtn;
      document.getElementById('uiPrimaryBtnText').textContent = state.parsedCsv ? t.exportCsv : t.importCsv;
      document.getElementById('uiParamTitle').textContent = t.paramTitle;
      document.getElementById('tabBtnOverview').textContent = t.tabOverview;
      document.getElementById('tabBtnDaily').textContent = t.tabDaily;
      document.getElementById('tabBtnDeduct').textContent = t.tabDeduct;
      document.getElementById('tabBtnOrders').textContent = t.tabOrders;
    }

    function escapeHtml(str) {
      return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function recomputeAndRender() {
      if (!state.parsedCsv) return;
      const cfg = readConfigFromInputs();
      const rpt = analyzeEcommerceTax(state.parsedCsv, cfg);
      state.lastReport = rpt;

      document.getElementById('emptyDropzone').style.display = 'none';
      document.getElementById('dashboardContent').style.display = 'block';
      document.getElementById('reimportBtn').style.display = 'inline-flex';
      applyLanguage();

      const metaEl = document.getElementById('fileMetaTag');
      metaEl.textContent = '已载入 ' + rpt.meta.yearCompletedOrders + '笔完结';
      metaEl.title = state.fileName + ' (' + rpt.meta.yearCompletedOrders + '笔已确认收货订单)';
      document.getElementById('summaryRightNote').textContent =
        '核算年度 ' + rpt.meta.taxYear + '年 · 已自动过滤未收货/关闭单 ' + rpt.meta.excludedRows + '笔';

      // Top Banners (Anti-double-counting & Marginal tax-separation highlights)
      const banners = [];
      const op = rpt.operatingReconciliation;
      if (op.hasResidualDoubleCountRisk) {
        banners.push(
          '<div class="banner banner-danger"><div><strong>个税 A 表防重计提醒：</strong>检测到上期「其他收入」残留 <strong>' +
            fmtMoney(op.previousResidualInput) +
            '</strong>。平台同步前 ' +
            op.syncedQuarterCount +
            ' 季收入后，填表时务必先清空该框并仅填未同步收尾段 <strong>' +
            fmtMoney(op.correctOtherIncomeToFill) +
            '</strong>，否则将重复计入收入并多缴个税 <strong>' +
            fmtMoney(op.potentialOverpaidTaxIfNotCleared) +
            '</strong>。</div></div>'
        );
      }
      const pv = rpt.vatComparison.preCutoffNaturalPerson;
      if (pv.marginalExemptDays > 0) {
        banners.push(
          '<div class="banner banner-positive"><div><strong>价税分离临界省税识别：</strong>共发现 <strong>' +
            pv.marginalExemptDays +
            ' 天</strong>单日含税销售额虽满 ¥1,000，但按 1% 价税分离折算不含税销售额未达 ¥1,000.00 起征点，依法全额免征增值税。</div></div>'
        );
      }
      document.getElementById('alertBannerSlot').innerHTML = banners.join('');

      // 4 KPI Cards
      const cf = rpt.vatComparison.fullYearCounterfactual;
      document.getElementById('kpi1Value').textContent = fmtMoney(pv.remainingUnpaidVatAndSurtax);
      document.getElementById('kpi1Sub').textContent =
        '免税 ' + pv.exemptDays + '天 / 应税 ' + pv.taxableDays + '天 · 申报期至 ' + rpt.meta.naturalPersonVatDeadline;

      document.getElementById('kpi2Value').textContent = fmtMoney(
        rpt.meta.cutoffDate ? cf.vatSavedSinceCutoff : cf.vatWouldSaveIfLicensedFullYear
      );
      document.getElementById('kpi2Sub').textContent = rpt.meta.cutoffDate
        ? '亮照后已省 ' + fmtMoney(cf.vatSavedSinceCutoff) + ' · 若年初办照全年省 ' + fmtMoney(cf.vatWouldSaveIfLicensedFullYear)
        : '对比全年未办照按日计税可省总额';

      document.getElementById('kpi3Value').textContent = fmtMoney(op.correctOtherIncomeToFill);
      document.getElementById('kpi3Sub').textContent =
        '未同步收尾段 ' + op.tailOrderCount + '笔 · 核验总收入 ' + fmtMoney(op.verifiedTotalRevenue);

      const optNP = rpt.deductionOptimization.asNaturalPerson;
      document.getElementById('kpi4Value').textContent = fmtMoney(optNP.taxSaved);
      document.getElementById('kpi4Tag').textContent =
        '运费 ' + fmtMoney(rpt.invoiceAudit.freightPerOrder).replace('.00', '') + '/单';
      document.getElementById('kpi4Sub').textContent =
        optNP.recommendedPlan === 'COMPREHENSIVE_SIDE'
          ? '推荐留在「综合所得(工资侧)」扣除'
          : '推荐放入「经营所得(网店侧)」扣除';

      // Tab 1: Split Table
      const sPre = rpt.splitSummary.preCutoff;
      const sPost = rpt.splitSummary.postCutoff;
      document.getElementById('splitTableBody').innerHTML = [
        '<tr><td class="nowrap"><strong>' + escapeHtml(sPre.stageLabel) + '</strong></td><td class="tnum nowrap">' + escapeHtml(sPre.dateRange) + '</td><td class="num">' + sPre.orderCount + '笔</td><td class="num">' + fmtMoney(sPre.grossSales) + '</td><td class="num">' + fmtMoney(sPre.refundAmount) + '</td><td class="num"><strong>' + fmtMoney(sPre.netSales) + '</strong></td><td class="nowrap">日不含税满 ¥1,000 征 1%</td></tr>',
        '<tr><td class="nowrap"><strong>' + escapeHtml(sPost.stageLabel) + '</strong></td><td class="tnum nowrap">' + escapeHtml(sPost.dateRange) + '</td><td class="num">' + sPost.orderCount + '笔</td><td class="num">' + fmtMoney(sPost.grossSales) + '</td><td class="num">' + fmtMoney(sPost.refundAmount) + '</td><td class="num"><strong>' + fmtMoney(sPost.netSales) + '</strong></td><td class="nowrap">小规模季 &le; ¥300,000 免征</td></tr>'
      ].join('');

      document.getElementById('formAPeriodBadge').textContent = '税款所属期：' + op.taxPeriod;
      document.getElementById('formATableBody').innerHTML = [
        '<tr><td>平台销售货物收入 (前' + op.syncedQuarterCount + '季预填)</td><td class="num">' + fmtMoney(op.platformSyncedIncome) + '</td><td>与本地确认收货口径尾差 ' + op.syncVariancePercent + '%（&le;0.2% 属跨季退款正常容差）</td></tr>',
        '<tr><td><strong>其他收入 (手工填写栏)</strong></td><td class="num"><strong>' + fmtMoney(op.correctOtherIncomeToFill) + '</strong></td><td>填报前必先删除系统继承的上期残留值；仅填尚未进入季度同步的 ' + op.tailOrderCount + '笔收尾净额</td></tr>',
        '<tr><td>校验收入总额</td><td class="num">' + fmtMoney(op.verifiedTotalRevenue) + '</td><td>平台销售货物收入 + 其他收入</td></tr>',
        '<tr><td>累计成本费用合计</td><td class="num">' + fmtMoney(op.cumulativeCost) + '</td><td>采购货本 + 快递物流包材 + 平台基础服务费</td></tr>',
        '<tr><td>次年 1~3 月《B表》汇算备忘</td><td class="num">' + fmtMoney(0) + '</td><td>' + escapeHtml(op.formBCleanupReminder) + '</td></tr>'
      ].join('');

      document.getElementById('quarterDualBody').innerHTML = rpt.quarterlyDualCaliber
        .map((q) =>
          '<tr><td class="tnum">' + q.quarter + '</td><td class="num">' + q.confirmOrderCount + '笔</td><td class="num"><strong>' + fmtMoney(q.confirmNetSales) + '</strong></td><td class="num">' + q.orderTimeCount + '笔</td><td class="num">' + fmtMoney(q.orderTimeNetSales) + '</td><td class="num">' + fmtMoney(q.caliberDiffYuan) + '</td></tr>'
        )
        .join('');

      renderDailyTable();
      renderDeductAndInvoiceTab();
      renderOrdersTable();
    }

    function renderDailyTable() {
      const rpt = state.lastReport;
      if (!rpt) return;
      let list = rpt.vatComparison.preCutoffNaturalPerson.dailyBreakdown;
      if (state.dayFilter === 'exempt') list = list.filter((d) => !d.isTaxable);
      if (state.dayFilter === 'taxable') list = list.filter((d) => d.isTaxable);

      document.getElementById('dailyVatBody').innerHTML = list.length === 0
        ? '<tr><td colspan="9" style="text-align:center;color:var(--text-muted);padding:24px;">当前筛选条件下无记录</td></tr>'
        : list.map((d) => {
            const badge = d.isTaxable
              ? '<span class="tag-highlight">达标应税 (&ge;1000)</span>'
              : (d.isMarginalExempt
                  ? '<span class="tag-neutral">临界免征 (价税分离&lt;1000)</span>'
                  : '<span class="tag-neutral">未达起征点免税</span>');
            return '<tr><td class="tnum">' + d.date + '</td><td class="tnum">' + d.quarter + '</td><td class="num">' + d.orderCount + '笔</td><td class="num">' + fmtMoney(d.netSales) + '</td><td class="num">' + fmtMoney(d.exTaxSales) + '</td><td>' + badge + '</td><td class="num">' + fmtMoney(d.vat) + '</td><td class="num">' + fmtMoney(d.surtax) + '</td><td class="num"><strong>' + fmtMoney(d.totalTax) + '</strong></td></tr>';
          }).join('');
    }

    function renderDeductAndInvoiceTab() {
      const rpt = state.lastReport;
      if (!rpt) return;
      const opt = rpt.deductionOptimization.asNaturalPerson;
      const pA = opt.planComprehensiveSide;
      const pB = opt.planOperatingSide;
      const aWin = opt.recommendedPlan === 'COMPREHENSIVE_SIDE';

      document.getElementById('deductBestBadge').textContent =
        '最优方案可省 ' + fmtMoney(opt.taxSaved) + (rpt.deductionOptimization.iitHalfReductionSavings > 0 ? ' · 转个体户减半再省 ' + fmtMoney(rpt.deductionOptimization.iitHalfReductionSavings) : '');

      function cardHtml(plan, isWinner) {
        return '<div class="compare-box ' + (isWinner ? 'recommended' : '') + '">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;">' +
          '<strong style="font-size:15px;">' + escapeHtml(plan.label) + '</strong>' +
          (isWinner ? '<span class="tag-highlight">推荐省税方案</span>' : '<span class="tag-neutral">备选对比</span>') +
          '</div>' +
          '<div class="kv-list">' +
          '<div class="kv-row"><span class="kv-key">综合所得应纳税所得额 (税率 ' + Math.round(plan.comprehensiveMarginalRate * 100) + '%)</span><span class="kv-val">' + fmtMoney(plan.comprehensiveTaxable) + '</span></div>' +
          '<div class="kv-row"><span class="kv-key">综合所得年度个税</span><span class="kv-val">' + fmtMoney(plan.comprehensiveTax) + '</span></div>' +
          '<div class="kv-row"><span class="kv-key">经营所得应纳税所得额 (税率 ' + Math.round(plan.operatingMarginalRate * 100) + '%)</span><span class="kv-val">' + fmtMoney(plan.operatingTaxable) + '</span></div>' +
          '<div class="kv-row"><span class="kv-key">经营所得年度个税</span><span class="kv-val">' + fmtMoney(plan.operatingTax) + '</span></div>' +
          '<div class="kv-row" style="padding-top:6px;border-top:1px solid var(--border-main);"><strong>两项合并年度总个税</strong><strong class="kv-val">' + fmtMoney(plan.totalCombinedTax) + '</strong></div>' +
          '</div></div>';
      }

      document.getElementById('deductCompareGrid').innerHTML = cardHtml(pA, aWin) + cardHtml(pB, !aWin);

      const inv = rpt.invoiceAudit;
      document.getElementById('freightStatusBadge').textContent = '单均运费 ' + fmtMoney(inv.freightPerOrder) + '/单';
      document.getElementById('invoiceAlertsBox').innerHTML = inv.alerts
        .map((a) => {
          const cls = a.level === 'HIGH' ? 'banner-danger' : (a.level === 'WARN' ? 'banner-warn' : 'banner-positive');
          return '<div class="banner ' + cls + '" style="margin-bottom:8px;"><div>' + escapeHtml(a.message) + '</div></div>';
        })
        .join('');

      document.getElementById('invoiceCheckBody').innerHTML = [
        '<tr><td>单均运费指标 (运费发票 ÷ 净成交单数)</td><td class="num">' + fmtMoney(inv.freightPerOrder) + '/单</td><td class="tnum">¥' + inv.normalFreightRange[0].toFixed(2) + ' ~ ¥' + inv.normalFreightRange[1].toFixed(2) + '/单</td><td>' + (inv.freightStatus === 'PASS' ? '正常合规区间' : inv.freightStatus) + '</td></tr>',
        '<tr><td>票面进销毛利率 ((净销额 - 有票总成本) ÷ 净销额)</td><td class="num">' + inv.documentedMarginPercent.toFixed(2) + '%</td><td class="tnum">&ge; 0.00% (防长期进销倒挂)</td><td>' + (inv.marginStatus === 'PASS' ? '进销匹配正常' : inv.marginStatus) + '</td></tr>',
        '<tr><td>采购进货普票 + 快递普票 + 平台费凭证合计</td><td class="num">' + fmtMoney(inv.totalDocumentedCostYuan) + '</td><td class="tnum">对应净销售额 ' + fmtMoney(inv.netSalesYuan) + '</td><td>共覆盖 ' + inv.orderCount + '笔完结单 (' + inv.shippedOrders + '笔含物流单号)</td></tr>'
      ].join('');
    }

    function renderOrdersTable() {
      const rpt = state.lastReport;
      if (!rpt) return;
      const cutoff = rpt.meta.cutoffDate;
      let list = rpt._completedOrders || [];
      if (state.orderFilter === 'pre' && cutoff) list = list.filter((o) => o.confirmTime.isoDate <= cutoff);
      if (state.orderFilter === 'post' && cutoff) list = list.filter((o) => o.confirmTime.isoDate > cutoff);

      document.getElementById('ordersTableBody').innerHTML = list.slice(0, 300).map((o, i) => {
        const isPost = cutoff && o.confirmTime.isoDate > cutoff;
        const stageTag = isPost
          ? '<span class="tag-highlight">新个体户段</span>'
          : '<span class="tag-neutral">自然人段</span>';
        return '<tr><td class="tnum">' + (i + 1) + '</td><td>' + stageTag + '</td><td class="tnum">' + o.confirmTime.isoDateTime + '</td><td class="tnum">' + escapeHtml(o.orderNo) + '</td><td>' + escapeHtml(o.shopName) + '</td><td>' + escapeHtml(o.itemTitle) + '</td><td class="num">' + fmtMoney(centsToYuan(o.grossCents)) + '</td><td class="num">' + fmtMoney(centsToYuan(o.refundCents)) + '</td><td class="num"><strong>' + fmtMoney(centsToYuan(o.netCents)) + '</strong></td><td>' + escapeHtml(o.expressName || '-') + '</td></tr>';
      }).join('');
    }

    function downloadTextFile(filename, content) {
      const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function exportThreeWorkingPapers() {
      if (!state.lastReport) return;
      const yr = state.lastReport.meta.taxYear;
      downloadTextFile(yr + '_01_税务精算汇总底稿.csv', buildSummaryCsv(state.lastReport));
      setTimeout(() => downloadTextFile(yr + '_02_按日1000元增值税筛查台账.csv', buildDailyVatCsv(state.lastReport)), 180);
      setTimeout(() => downloadTextFile(yr + '_03_逐笔完结订单备查明细.csv', buildOrderDetailCsv(state.lastReport)), 360);
      showToast('已生成并导出 3 份 UTF-8-BOM 税务备查 CSV 底稿');
    }

    function loadSampleData() {
      document.getElementById('cutoffInput').value = EMBEDDED_SAMPLE_CONFIG.cutoffDate;
      document.getElementById('platIncomeInput').value = EMBEDDED_SAMPLE_CONFIG.platformReportedQuarters.join(', ');
      document.getElementById('residualInput').value = EMBEDDED_SAMPLE_CONFIG.previousOtherIncomeResidual;
      document.getElementById('costRateInput').value = (EMBEDDED_SAMPLE_CONFIG.costRate * 100).toFixed(1);
      document.getElementById('wageInput').value = EMBEDDED_SAMPLE_CONFIG.annualWageGross;
      document.getElementById('socialInput').value = EMBEDDED_SAMPLE_CONFIG.annualSocialInsurance;
      document.getElementById('specialInput').value = EMBEDDED_SAMPLE_CONFIG.annualSpecialAdditional;
      document.getElementById('purchaseInvInput').value = EMBEDDED_SAMPLE_CONFIG.purchaseInvoiceYuan;
      document.getElementById('freightInvInput').value = EMBEDDED_SAMPLE_CONFIG.freightInvoiceYuan;

      state.parsedCsv = parseOrderCsv(EMBEDDED_SAMPLE_CSV);
      state.fileName = 'sample-orders-2026.csv';
      recomputeAndRender();
      showToast('已加载 2026 仿真示例账本（全部计算均在本地完成）');
    }

    function handleUploadedFile(file) {
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          state.parsedCsv = parseOrderCsv(ev.target.result, { fallbackOrderTimeAsConfirm: true });
          state.fileName = file.name;
          document.getElementById('platIncomeInput').value = '';
          recomputeAndRender();
          showToast('成功解析 ' + state.parsedCsv.completedCount + ' 笔已确认收货订单 (' + state.parsedCsv.encoding.toUpperCase() + ')');
        } catch (err) {
          alert('CSV 解析失败：' + (err.message || err));
        }
      };
      reader.readAsArrayBuffer(file);
    }

    // Bind UI Events
    document.getElementById('loadSampleBtn').addEventListener('click', loadSampleData);
    document.getElementById('emptySampleBtn').addEventListener('click', loadSampleData);
    document.getElementById('emptyImportBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      document.getElementById('csvFileInput').click();
    });
    document.getElementById('reimportBtn').addEventListener('click', () => {
      document.getElementById('csvFileInput').click();
    });
    document.getElementById('primaryActionBtn').addEventListener('click', () => {
      if (state.parsedCsv) exportThreeWorkingPapers();
      else document.getElementById('csvFileInput').click();
    });
    document.getElementById('csvFileInput').addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) handleUploadedFile(e.target.files[0]);
      e.target.value = '';
    });

    const dz = document.getElementById('emptyDropzone');
    dz.addEventListener('click', () => document.getElementById('csvFileInput').click());
    window.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
    window.addEventListener('dragleave', () => dz.classList.remove('dragover'));
    window.addEventListener('drop', (e) => {
      e.preventDefault();
      dz.classList.remove('dragover');
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
        handleUploadedFile(e.dataTransfer.files[0]);
      }
    });

    document.getElementById('clearCutoffLink').addEventListener('click', (e) => {
      e.preventDefault();
      document.getElementById('cutoffInput').value = '';
      recomputeAndRender();
    });

    ['cutoffInput', 'costRateInput', 'residualInput', 'platIncomeInput', 'wageInput', 'socialInput', 'specialInput', 'purchaseInvInput', 'freightInvInput'].forEach((id) => {
      document.getElementById(id).addEventListener('input', recomputeAndRender);
    });

    document.querySelectorAll('[data-surtax]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-surtax]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.surtaxRegion = btn.getAttribute('data-surtax');
        recomputeAndRender();
      });
    });

    document.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-tab]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const tab = btn.getAttribute('data-tab');
        state.activeTab = tab;
        document.getElementById('tabPanelOverview').style.display = tab === 'overview' ? 'block' : 'none';
        document.getElementById('tabPanelDaily').style.display = tab === 'dailyvat' ? 'block' : 'none';
        document.getElementById('tabPanelDeduct').style.display = tab === 'deduct' ? 'block' : 'none';
        document.getElementById('tabPanelOrders').style.display = tab === 'orders' ? 'block' : 'none';
      });
    });

    document.querySelectorAll('[data-dayfilter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-dayfilter]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.dayFilter = btn.getAttribute('data-dayfilter');
        renderDailyTable();
      });
    });

    document.querySelectorAll('[data-ordfilter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-ordfilter]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.orderFilter = btn.getAttribute('data-ordfilter');
        renderOrdersTable();
      });
    });

    document.getElementById('langZhBtn').addEventListener('click', () => {
      state.lang = 'zh';
      document.getElementById('langZhBtn').classList.add('active');
      document.getElementById('langEnBtn').classList.remove('active');
      applyLanguage();
    });
    document.getElementById('langEnBtn').addEventListener('click', () => {
      state.lang = 'en';
      document.getElementById('langEnBtn').classList.add('active');
      document.getElementById('langZhBtn').classList.remove('active');
      applyLanguage();
    });

    // Auto-load synthetic demo if ?demo=1 is passed (handy for instant preview & visual QA)
    if (location.search.includes('demo=1')) {
      loadSampleData();
    }
  </script>
</body>
</html>
`;

const webOutDir = path.join(rootDir, 'web');
fs.mkdirSync(webOutDir, { recursive: true });
const outFile = path.join(webOutDir, 'index.html');
fs.writeFileSync(outFile, html, 'utf8');
console.log('Built single-file offline workbench:', outFile, `(${Buffer.byteLength(html)} bytes)`);
