/**
 * Zero-dependency E-commerce Order CSV/TSV Adaptive Parser
 * Supports UTF-8 (with/without BOM) & GB18030/GBK auto-detection,
 * Excel anti-scientific-notation wrappers (="123", \t123, '123),
 * and multi-platform header mapping (Xianyu, Goofish Pro, Taobao/Qianniu, Pinduoduo, Douyin, Generic).
 */

const HEADER_RULES = {
  orderNo: [
    '订单编号', '主订单编号', '订单号', '子订单编号', '闲鱼订单号', '平台订单号',
    'order_no', 'order_id', 'orderno', 'tid'
  ],
  shopName: [
    '店铺名称', '卖家账号', '卖家昵称', '店铺', '账号名称', '闲鱼号', '所属店铺',
    'seller_name', 'shop_name', 'shop', 'account'
  ],
  itemTitle: [
    '商品标题', '宝贝标题', '商品名称', '货品名称', '宝贝名称',
    'item_title', 'product_name', 'title'
  ],
  status: [
    '订单状态', '交易状态', '状态', '售后状态_订单状态',
    'order_status', 'status', 'trade_status'
  ],
  orderTime: [
    '下单时间', '订单创建时间', '创建时间', '拍下时间', '付款时间', '支付时间',
    'order_time', 'created_at', 'create_time', 'pay_time'
  ],
  confirmTime: [
    '确认收货时间', '交易成功时间', '完成时间', '结算时间', '订单完成时间', '打款时间', '收货时间',
    'confirm_time', 'finish_time', 'settled_at', 'complete_time'
  ],
  grossAmount: [
    '买家实付金额', '买家实际支付金额', '实付金额', '实付(元)', '实付', '订单实付金额',
    '支付金额', '总金额', '成交金额', '含税销售额', '应付金额',
    'pay_amount', 'gross_amount', 'paid_amount', 'total_amount'
  ],
  refundAmount: [
    '退款金额', '售后退款金额', '退款(元)', '已退金额', '退货退款金额',
    'refund_amount', 'refund'
  ],
  netAmount: [
    '净收入', '净收(元)', '确认收货净额', '结算金额', '商家实收', '实收金额', '到账金额', '净销售额',
    'net_amount', 'settled_amount', 'seller_received'
  ],
  platformFee: [
    '软件服务费', '基础服务费', '平台服务费', '技术服务费', '佣金', '交易手续费',
    'platform_fee', 'service_fee', 'commission'
  ],
  expressName: [
    '快递公司', '物流公司', '承运商', '发货物流公司',
    'express_name', 'carrier', 'logistics_company'
  ],
  waybillNo: [
    '运单号', '快递单号', '物流单号', '发货单号',
    'waybill_no', 'tracking_no', 'express_no'
  ]
};

const COMPLETED_STATUS_KEYWORDS = [
  '22',
  '交易成功',
  '已确认收货',
  '买家已确认收货',
  '已完成',
  '已结算',
  '已完结',
  '订单完成',
  'success',
  'completed',
  'settled',
  'finished'
];

const EXCLUDED_STATUS_KEYWORDS = [
  '关闭',
  '取消',
  '待付款',
  '未付款',
  '待发货',
  '待收货',
  '已发货',
  '退款成功',
  '全额退款',
  'closed',
  'cancelled',
  'canceled',
  'pending',
  'unpaid',
  'shipped'
];

/**
 * Decode raw CSV bytes with automatic UTF-8 / GB18030 detection.
 * @param {Uint8Array | ArrayBuffer | string} input
 * @returns {{ text: string, encoding: string }}
 */
export function decodeCsvBuffer(input) {
  if (typeof input === 'string') {
    const cleaned = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
    return { text: cleaned, encoding: 'utf-8' };
  }
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    const dec = new TextDecoder('utf-8');
    return { text: dec.decode(bytes.subarray(3)), encoding: 'utf-8-bom' };
  }
  try {
    const utf8 = new TextDecoder('utf-8', { fatal: true });
    return { text: utf8.decode(bytes), encoding: 'utf-8' };
  } catch {
    const gbk = new TextDecoder('gb18030');
    return { text: gbk.decode(bytes), encoding: 'gb18030' };
  }
}

/**
 * Strip Excel export wrappers such as ="2026...", \t2026..., or '2026...
 * @param {string} raw
 * @returns {string}
 */
export function cleanCellText(raw) {
  if (raw == null) return '';
  let s = String(raw).trim();
  if (s.startsWith('="') && s.endsWith('"')) {
    s = s.slice(2, -1);
  } else if (s.startsWith('"') && s.endsWith('"') && s.length >= 2) {
    s = s.slice(1, -1).replace(/""/g, '"');
  }
  if (s.startsWith('\t')) s = s.slice(1);
  if (s.startsWith("'") && /^'\d/.test(s)) s = s.slice(1);
  return s.trim();
}

/**
 * Parse RFC-4180 CSV or TSV text into 2D string rows.
 * @param {string} text
 * @returns {{ rows: string[][], delimiter: string }}
 */
export function parseDelimitedRows(text) {
  const firstNewline = text.indexOf('\n');
  const firstLine = firstNewline === -1 ? text : text.slice(0, firstNewline);
  const commaCount = (firstLine.match(/,/g) || []).length;
  const tabCount = (firstLine.match(/\t/g) || []).length;
  const delimiter = tabCount > commaCount && tabCount >= 2 ? '\t' : ',';

  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      // Handle Excel ="..." formula cells seamlessly
      if (field === '=') {
        field = '';
        inQuotes = true;
      } else if (field.length === 0) {
        inQuotes = true;
      } else {
        field += ch;
      }
    } else if (ch === delimiter) {
      row.push(cleanCellText(field));
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(cleanCellText(field));
      field = '';
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
    } else if (ch === '\n') {
      row.push(cleanCellText(field));
      field = '';
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(cleanCellText(field));
    if (row.some((c) => c !== '')) rows.push(row);
  }

  return { rows, delimiter };
}

/**
 * Parse currency text into integer cents without floating-point drift.
 * @param {string | number} raw
 * @returns {number}
 */
export function parseMoneyToCents(raw) {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? Math.round(raw * 100) : 0;
  }
  const s = cleanCellText(raw);
  if (!s || s === '-' || s === '--' || s === '无') return 0;
  const normalized = s.replace(/[¥￥$,，元\s]/g, '');
  if (!normalized) return 0;
  const sign = normalized.startsWith('-') ? -1 : 1;
  const unsigned = normalized.replace(/^[+-]/, '');
  if (!/^\d+(?:\.\d+)?$/.test(unsigned)) {
    const num = Number(normalized);
    return Number.isFinite(num) ? Math.round(num * 100) : 0;
  }
  const [intPart, fracPart = ''] = unsigned.split('.');
  const paddedFrac = (fracPart + '000').slice(0, 3);
  const cents = Number(intPart) * 100 + Math.round(Number(paddedFrac) / 10);
  return sign * cents;
}

/**
 * Parse date/time text or Unix epoch into standardized China Standard Time (UTC+8) date components.
 * Using explicit string extraction when possible guarantees identical calendar dates across timezones.
 * @param {string | number} raw
 * @returns {{ isoDate: string, isoDateTime: string, epochMs: number, quarter: string, year: number, month: number } | null}
 */
export function parseChinaDateTime(raw) {
  const s = cleanCellText(raw);
  if (!s || s === '-' || s === '--' || s === '0') return null;

  // Unix timestamp (seconds or milliseconds)
  if (/^\d{10}$/.test(s) || /^\d{13}$/.test(s)) {
    const ms = s.length === 10 ? Number(s) * 1000 : Number(s);
    if (ms <= 0) return null;
    // Shift to UTC+8 to read exact Beijing calendar day regardless of host OS timezone
    const cst = new Date(ms + 8 * 3600 * 1000);
    const y = cst.getUTCFullYear();
    const m = cst.getUTCMonth() + 1;
    const d = cst.getUTCDate();
    const hh = String(cst.getUTCHours()).padStart(2, '0');
    const mm = String(cst.getUTCMinutes()).padStart(2, '0');
    const ss = String(cst.getUTCSeconds()).padStart(2, '0');
    const isoDate = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const q = Math.floor((m - 1) / 3) + 1;
    return {
      isoDate,
      isoDateTime: `${isoDate} ${hh}:${mm}:${ss}`,
      epochMs: ms,
      quarter: `${y}-Q${q}`,
      year: y,
      month: m
    };
  }

  // Standard date strings: 2026-10-13 14:22:05, 2026/10/13 14:22, 2026年10月13日, etc.
  const match = s.match(
    /^(\d{4})[-/年.](\d{1,2})[-/月.](\d{1,2})日?(?:[T\s]+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/
  );
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = match[4] != null ? Number(match[4]) : 12;
  const minute = match[5] != null ? Number(match[5]) : 0;
  const second = match[6] != null ? Number(match[6]) : 0;

  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const isoDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const isoDateTime = `${isoDate} ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`;
  const epochMs = Date.UTC(year, month - 1, day, hour - 8, minute, second);
  const q = Math.floor((month - 1) / 3) + 1;

  return {
    isoDate,
    isoDateTime,
    epochMs,
    quarter: `${year}-Q${q}`,
    year,
    month
  };
}

/**
 * Detect column mapping from header row.
 * @param {string[]} headers
 * @param {Record<string, string>} [customMap]
 */
export function mapHeaders(headers, customMap = {}) {
  const normalizedHeaders = headers.map((h) =>
    cleanCellText(h)
      .replace(/\s+/g, '')
      .replace(/（.*?）|\(.*?\)/g, (m) => m)
  );
  const lowerHeaders = normalizedHeaders.map((h) => h.toLowerCase());
  const mapping = {};

  for (const [field, candidates] of Object.entries(HEADER_RULES)) {
    if (customMap[field]) {
      const idx = headers.findIndex((h) => cleanCellText(h) === customMap[field]);
      if (idx !== -1) {
        mapping[field] = idx;
        continue;
      }
    }

    let foundIdx = -1;
    // Exact match first
    for (const cand of candidates) {
      const target = cand.toLowerCase();
      foundIdx = lowerHeaders.findIndex((h) => h === target);
      if (foundIdx !== -1) break;
    }
    // Substring match fallback
    if (foundIdx === -1) {
      for (const cand of candidates) {
        if (cand.length < 2) continue;
        const target = cand.toLowerCase();
        foundIdx = lowerHeaders.findIndex((h) => h.includes(target));
        if (foundIdx !== -1) break;
      }
    }
    mapping[field] = foundIdx;
  }

  return mapping;
}

function classifyOrderStatus(statusText, hasStatusCol, confirmDt, netCents) {
  if (!hasStatusCol) {
    return netCents > 0 && confirmDt !== null;
  }
  const s = cleanCellText(statusText).toLowerCase();
  if (!s) return confirmDt !== null && netCents > 0;

  for (const ex of EXCLUDED_STATUS_KEYWORDS) {
    if (s === ex || (ex.length >= 2 && s.includes(ex))) {
      // Guard against "部分退款，交易成功" where the order is partially refunded yet completed
      if (s.includes('交易成功') || s.includes('已完成') || s.includes('确认收货')) {
        break;
      }
      return false;
    }
  }
  for (const ok of COMPLETED_STATUS_KEYWORDS) {
    if (s === ok || (ok.length >= 2 && s.includes(ok))) {
      return true;
    }
  }
  return false;
}

/**
 * Parse an e-commerce CSV buffer or string into normalized order records.
 * @param {Uint8Array | ArrayBuffer | string} rawInput
 * @param {{ fallbackOrderTimeAsConfirm?: boolean, customHeaderMap?: Record<string, string> }} [options]
 */
export function parseOrderCsv(rawInput, options = {}) {
  const { fallbackOrderTimeAsConfirm = false, customHeaderMap = {} } = options;
  const { text, encoding } = decodeCsvBuffer(rawInput);
  const { rows, delimiter } = parseDelimitedRows(text);

  if (rows.length === 0) {
    throw new Error('CSV 文件为空，未检测到表头或订单数据。');
  }

  // Locate header row (skip optional top summary banner lines exported by Qianniu/Alipay)
  let headerRowIdx = 0;
  let mapping = mapHeaders(rows[0], customHeaderMap);
  for (let i = 0; i < Math.min(rows.length, 10); i++) {
    const candidateMap = mapHeaders(rows[i], customHeaderMap);
    const hitCount = Object.values(candidateMap).filter((v) => v !== -1).length;
    if (hitCount >= 2 && (candidateMap.grossAmount !== -1 || candidateMap.netAmount !== -1)) {
      headerRowIdx = i;
      mapping = candidateMap;
      break;
    }
  }

  if (mapping.grossAmount === -1 && mapping.netAmount === -1) {
    throw new Error(
      '未能识别订单金额列（支持：实付金额 / 买家实付金额 / 净收入 / 结算金额 / pay_amount / net_amount 等）。'
    );
  }
  if (mapping.confirmTime === -1 && mapping.orderTime === -1) {
    throw new Error(
      '未能识别订单时间列（支持：确认收货时间 / 交易成功时间 / 完成时间 / 下单时间 / confirm_time 等）。'
    );
  }

  const hasStatusCol = mapping.status !== -1;
  const hasConfirmCol = mapping.confirmTime !== -1;
  const orders = [];
  const excludedReasons = {
    notCompletedStatus: 0,
    missingConfirmTime: 0,
    zeroOrFullRefund: 0
  };

  for (let r = headerRowIdx + 1; r < rows.length; r++) {
    const cols = rows[r];
    if (!cols || cols.every((c) => !c)) continue;

    const getCol = (idx) => (idx !== -1 && idx < cols.length ? cols[idx] : '');
    const orderNo = getCol(mapping.orderNo) || `ROW-${r}`;
    // Skip trailing summary/footer rows such as "合计" or "总计"
    if (/^(合计|总计|汇总|total|summary)$/i.test(orderNo)) continue;

    const shopName = getCol(mapping.shopName) || '默认店铺';
    const itemTitle = getCol(mapping.itemTitle) || '';
    const statusRaw = getCol(mapping.status);

    const orderDt = parseChinaDateTime(getCol(mapping.orderTime));
    let confirmDt = parseChinaDateTime(getCol(mapping.confirmTime));
    let usedFallbackConfirm = false;
    if (!confirmDt && (!hasConfirmCol || fallbackOrderTimeAsConfirm) && orderDt) {
      confirmDt = orderDt;
      usedFallbackConfirm = true;
    }

    const hasGross = mapping.grossAmount !== -1 && getCol(mapping.grossAmount) !== '';
    const hasNet = mapping.netAmount !== -1 && getCol(mapping.netAmount) !== '';
    const refundCents = Math.max(0, parseMoneyToCents(getCol(mapping.refundAmount)));
    let grossCents = hasGross ? parseMoneyToCents(getCol(mapping.grossAmount)) : 0;
    let netCents = hasNet ? parseMoneyToCents(getCol(mapping.netAmount)) : 0;

    if (hasGross && !hasNet) {
      netCents = Math.max(0, grossCents - refundCents);
    } else if (!hasGross && hasNet) {
      grossCents = netCents + refundCents;
    }

    const platformFeeRaw = getCol(mapping.platformFee);
    const hasExplicitPlatformFee = platformFeeRaw !== '';
    const platformFeeCents = hasExplicitPlatformFee ? Math.abs(parseMoneyToCents(platformFeeRaw)) : null;

    const expressName = getCol(mapping.expressName);
    const waybillNo = getCol(mapping.waybillNo);

    const statusOk = classifyOrderStatus(statusRaw, hasStatusCol, confirmDt, netCents);
    let isTaxableCompleted = true;
    if (!statusOk) {
      isTaxableCompleted = false;
      excludedReasons.notCompletedStatus++;
    } else if (!confirmDt) {
      isTaxableCompleted = false;
      excludedReasons.missingConfirmTime++;
    } else if (netCents <= 0) {
      isTaxableCompleted = false;
      excludedReasons.zeroOrFullRefund++;
    }

    orders.push({
      rowIndex: r + 1,
      orderNo,
      shopName,
      itemTitle,
      statusRaw,
      isCompleted: isTaxableCompleted,
      usedFallbackConfirm,
      orderTime: orderDt,
      confirmTime: confirmDt,
      grossCents,
      refundCents,
      netCents,
      platformFeeCents,
      expressName,
      waybillNo
    });
  }

  const recognizedFields = Object.entries(mapping)
    .filter(([, idx]) => idx !== -1)
    .map(([field, idx]) => ({ field, columnIndex: idx, headerName: rows[headerRowIdx][idx] }));

  return {
    encoding,
    delimiter,
    headerRowIndex: headerRowIdx + 1,
    recognizedFields,
    hasConfirmColumn: hasConfirmCol,
    totalRowsParsed: orders.length,
    completedCount: orders.filter((o) => o.isCompleted).length,
    excludedCount: orders.filter((o) => !o.isCompleted).length,
    excludedReasons,
    orders
  };
}
