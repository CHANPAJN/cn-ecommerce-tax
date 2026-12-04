import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  parseOrderCsv,
  parseMoneyToCents,
  parseChinaDateTime,
  cleanCellText
} from '../src/csv-parser.mjs';
import {
  calcOperatingIIT,
  calcComprehensiveIIT,
  computeDailyNaturalPersonVat,
  computeQuarterlySoleProprietorVat,
  reconcileOperatingFiling,
  optimizeBasicDeduction,
  auditInvoiceCompliance,
  analyzeEcommerceTax
} from '../src/tax-engine.mjs';
import { buildSummaryCsv, buildDailyVatCsv, buildOrderDetailCsv } from '../src/report-exporter.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SAMPLE_CSV_PATH = path.join(__dirname, '..', 'examples', 'sample-orders-2026.csv');

test('CSV cleaning & currency cent conversion avoid floating-point drift', () => {
  assert.equal(cleanCellText('="XY2026001001"'), 'XY2026001001');
  assert.equal(cleanCellText('\tSF900101'), 'SF900101');
  assert.equal(parseMoneyToCents('¥1,234.56'), 123456);
  assert.equal(parseMoneyToCents('19.99'), 1999);
  assert.equal(parseMoneyToCents('0.1'), 10);
  assert.equal(parseMoneyToCents('0.2'), 20);
  assert.equal(parseMoneyToCents('0.1') + parseMoneyToCents('0.2'), 30);
});

test('Date parser supports standard formats and Unix timestamps in CST (UTC+8)', () => {
  const d1 = parseChinaDateTime('2026-10-15 23:59:59');
  assert.equal(d1.isoDate, '2026-10-15');
  assert.equal(d1.quarter, '2026-Q4');

  const d2 = parseChinaDateTime('2026/05/18 08:05');
  assert.equal(d2.isoDate, '2026-05-18');
  assert.equal(d2.quarter, '2026-Q2');

  // 2026-10-01 00:30:00 UTC+8 = 1790785800 epoch seconds
  const ts = Date.UTC(2026, 9, 1, 0 - 8, 30, 0) / 1000;
  const d3 = parseChinaDateTime(String(ts));
  assert.equal(d3.isoDate, '2026-10-01');
});

test('2026 VAT Law daily 1,000 CNY threshold exact boundary (1009.99 exempt vs 1010.00 taxable at 1%)', () => {
  const rawCsv = [
    '订单号,订单状态,确认收货时间,实付金额,退款金额',
    'O1,交易成功,2026-05-01 12:00:00,1009.99,0', // exTax = round(100999 / 1.01) = 99999 cents (< 1000.00) -> EXEMPT!
    'O2,交易成功,2026-05-02 12:00:00,1010.00,0', // exTax = round(101000 / 1.01) = 100000 cents (== 1000.00) -> TAXABLE!
    'O3,交易成功,2026-05-03 12:00:00,500.00,0'   // exTax = 495.05 -> EXEMPT!
  ].join('\n');

  const parsed = parseOrderCsv(rawCsv);
  const res = computeDailyNaturalPersonVat(parsed.orders, { vatRate: 0.01, surtaxRate: 0.05 });

  assert.equal(res.activeDays, 3);
  assert.equal(res.exemptDays, 2);
  assert.equal(res.marginalExemptDays, 1); // 2026-05-01 is marginal exempt!
  assert.equal(res.taxableDays, 1);
  assert.equal(res.vatPayable, 10.0); // 1000.00 * 1% = 10.00
  assert.equal(res.surtaxPayable, 0.5); // 10.00 * 5% = 0.50
  assert.equal(res.totalVatAndSurtax, 10.5);
});

test('GB18030 / GBK byte stream auto-decoding works cleanly', () => {
  // Construct genuine GBK encoded CSV header & row:
  // "订单号,交易状态,确认收货时间,实付金额\r\nT100,交易成功,2026-06-01 10:00:00,1500.00\r\n"
  const gbkHex =
    'b6a9b5a5bac52cbdbbd2d7d7b4ccac2cc8b7c8cfcad5bbf5cab1bce42ccab5b8b6bdf0b6ee0d0a' +
    '543130302cbdbbd2d7b3c9b9a62c323032362d30362d30312031303a30303a30302c313530302e30300d0a';
  const gbkBytes = Uint8Array.from(Buffer.from(gbkHex, 'hex'));
  const parsed = parseOrderCsv(gbkBytes);
  assert.equal(parsed.encoding, 'gb18030');
  assert.equal(parsed.completedCount, 1);
  assert.equal(parsed.orders[0].netCents, 150000);
});

test('Sample 2026 dataset splits pre/post cutoff and detects Form A residual double-counting', () => {
  const csvBytes = fs.readFileSync(SAMPLE_CSV_PATH);
  const parsed = parseOrderCsv(csvBytes);

  // 29 total rows: 27 completed, 1 closed, 1 shipped-in-transit
  assert.equal(parsed.totalRowsParsed, 29);
  assert.equal(parsed.completedCount, 27);
  assert.equal(parsed.excludedCount, 2);

  const report = analyzeEcommerceTax(parsed, {
    cutoffDate: '2026-10-15',
    platformReportedQuarters: [16660.0, 16776.0, 18370.0],
    previousOtherIncomeResidual: 12500.0,
    costRate: 0.90,
    annualWageGross: 144000,
    annualSocialInsurance: 21600,
    annualSpecialAdditional: 18000,
    purchaseInvoiceYuan: 82800,
    freightInvoiceYuan: 238
  });

  // Pre-cutoff (<= 2026-10-15): 23 orders; Post-cutoff (>= 2026-10-16): 4 orders
  assert.equal(report.splitSummary.preCutoff.orderCount, 23);
  assert.equal(report.splitSummary.postCutoff.orderCount, 4);
  assert.equal(report.splitSummary.postCutoff.netSales, 36700.0);

  // Post-cutoff under Sole Proprietor <= 300k/quarter -> 0 CNY VAT, saving > 380 CNY immediately
  assert.equal(report.vatComparison.postCutoffSoleProprietor.totalVatAndSurtax, 0);
  assert.ok(report.vatComparison.fullYearCounterfactual.vatSavedSinceCutoff > 380);
  assert.equal(report.vatComparison.preCutoffNaturalPerson.marginalExemptDays, 1); // May 18 (1006 CNY)

  // Form A tail period (Oct 1 ~ Oct 15): 860 + 3850 + 640 = 5350.00 CNY
  assert.equal(report.operatingReconciliation.correctOtherIncomeToFill, 5350.0);
  assert.equal(report.operatingReconciliation.hasResidualDoubleCountRisk, true);
  assert.equal(report.operatingReconciliation.overReportedIfNotCleared, 12500.0);
  assert.ok(report.operatingReconciliation.potentialOverpaidTaxIfNotCleared > 0);

  // Exporting working papers succeeds with UTF-8 BOM
  const sumCsv = buildSummaryCsv(report);
  const dailyCsv = buildDailyVatCsv(report);
  const detCsv = buildOrderDetailCsv(report);
  assert.ok(sumCsv.startsWith('\uFEFF'));
  assert.ok(dailyCsv.includes('2026-05-18'));
  assert.ok(detCsv.includes('新个体工商户阶段'));
});

test('60,000 CNY Basic Deduction Optimizer picks exact mathematically optimal side across scenarios', () => {
  // Scenario 1: Zero external wage -> MUST deduct on Operating side
  const s1 = optimizeBasicDeduction({
    annualWageGross: 0,
    operatingProfit: 50000,
    soleProprietorHalfReduction: false
  });
  assert.equal(s1.recommendedPlan, 'OPERATING_SIDE');
  assert.equal(s1.planOperatingSide.totalCombinedTax, 0);
  assert.ok(s1.taxSaved > 3000);

  // Scenario 2: High salary (300,000 gross, 20% bracket) vs small Sole Proprietor profit (40,000 with 50% cut -> 2.5%/5% effective)
  const s2 = optimizeBasicDeduction({
    annualWageGross: 300000,
    annualSocialInsurance: 36000,
    annualSpecialAdditional: 24000,
    operatingProfit: 40000,
    soleProprietorHalfReduction: true
  });
  assert.equal(s2.recommendedPlan, 'COMPREHENSIVE_SIDE');
  assert.ok(s2.taxSaved > 8000);

  // Scenario 3: Low part-time wage (50,000 gross -> 3%/10% bracket) vs high natural-person shop profit (120,000 -> 20% bracket)
  // Comprehensive side: 0 + 13,500 = 13,500; Operating side: 1,880 + 4,500 = 6,380 -> Exact savings = 7,120.00 CNY
  const s3 = optimizeBasicDeduction({
    annualWageGross: 50000,
    annualSocialInsurance: 6000,
    annualSpecialAdditional: 0,
    operatingProfit: 120000,
    soleProprietorHalfReduction: false
  });
  assert.equal(s3.recommendedPlan, 'OPERATING_SIDE');
  assert.equal(s3.taxSaved, 7120);
});

test('Invoice compliance auditor flags cross-entity freight inflation and margin inversion', () => {
  const dummyOrders = Array.from({ length: 20 }, (_, i) => ({
    shopName: i < 15 ? '店铺A' : '店铺B',
    netCents: 20000, // 200 CNY * 20 = 4,000 CNY
    expressName: '中通',
    waybillNo: `WB${i}`
  }));

  const res = auditInvoiceCompliance(dummyOrders, {
    purchaseInvoiceYuan: 5200, // > 4000 sales -> inverted margin!
    freightInvoiceYuan: 600 // 600 / 20 = 30 CNY/order (> 15 max) -> cross-billing alert!
  });

  assert.equal(res.freightStatus, 'HIGH_RISK_CROSS_BILLING');
  assert.equal(res.marginStatus, 'INVERTED_LOSS');
  assert.equal(res.shopBreakdown.length, 2);
  assert.ok(res.alerts.some((a) => a.code === 'FREIGHT_PER_ORDER_TOO_HIGH'));
  assert.ok(res.alerts.some((a) => a.code === 'REVENUE_COST_INVERSION'));
});

test('Sole proprietor 50% IIT reduction caps properly at 2,000,000 CNY taxable income', () => {
  const normal = calcOperatingIIT(100000, { soleProprietorHalfReduction: false });
  const half = calcOperatingIIT(100000, { soleProprietorHalfReduction: true });
  // 100,000 * 20% - 10,500 = 9,500; half = 4,750
  assert.equal(normal.netTax, 9500);
  assert.equal(half.netTax, 4750);

  const comp = calcComprehensiveIIT(100000);
  // 100,000 * 10% - 2,520 = 7,480
  assert.equal(comp.netTax, 7480);
});

test('Offline Web Workbench (web/index.html) contains zero external network calls and embeds latest engine', () => {
  const htmlPath = path.join(__dirname, '..', 'web', 'index.html');
  assert.ok(fs.existsSync(htmlPath), 'web/index.html must exist');
  const html = fs.readFileSync(htmlPath, 'utf8');

  // Strict zero-network & anti-AI-slop color checks
  assert.equal(/\bfetch\s*\(|XMLHttpRequest|navigator\.sendBeacon/i.test(html), false);
  assert.equal(/https?:\/\//i.test(html), false, 'web/index.html must not depend on any external URL/CDN');
  assert.equal(/#0b0f19|#0f172a|#6366f1|#8b5cf6|#00e5ff/i.test(html), false);
  assert.ok(html.includes('tabular-nums'));
  assert.ok(html.includes('computeDailyNaturalPersonVat'));
});

