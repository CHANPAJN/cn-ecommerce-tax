#!/usr/bin/env node
/**
 * xianyu-tax — Deterministic CLI for 2026 China E-commerce Seller Tax Calculation
 * Zero external dependencies. 100% local offline execution.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseOrderCsv } from '../src/csv-parser.mjs';
import {
  analyzeEcommerceTax,
  optimizeBasicDeduction,
  auditInvoiceCompliance,
  yuanToCents
} from '../src/tax-engine.mjs';
import {
  buildSummaryCsv,
  buildDailyVatCsv,
  buildOrderDetailCsv,
  formatMarkdownReport
} from '../src/report-exporter.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function parseCliArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const eqIdx = token.indexOf('=');
      if (eqIdx !== -1) {
        flags[token.slice(2, eqIdx)] = token.slice(eqIdx + 1);
      } else {
        const key = token.slice(2);
        const next = argv[i + 1];
        if (next != null && !next.startsWith('--')) {
          flags[key] = next;
          i++;
        } else {
          flags[key] = true;
        }
      }
    } else if (token === '-h' || token === '-v') {
      flags[token.slice(1)] = true;
    } else {
      positional.push(token);
    }
  }
  return { positional, flags };
}

function printHelp() {
  console.log(`xianyu-tax-skill — 2026 中国个人网店 / 个体户新规税务精算命令行工具 (100% 本地离线)

用法:
  node cli/xianyu-tax.mjs analyze <订单表.csv> [选项]
  node cli/xianyu-tax.mjs optimize-deduction --profit <经营毛利> --wage <年税前工资> [选项]
  node cli/xianyu-tax.mjs check-invoices --orders <净单数> --sales <净销额> --purchase-inv <进货票> --freight-inv <运费票>
  node cli/xianyu-tax.mjs demo [--json]

analyze 核心选项:
  --cutoff <YYYY-MM-DD>          换办个体工商户营业执照前的最后一天 (按确认收货时间切分)
  --year <YYYY>                  指定核算年度 (默认自动识别主年度)
  --shop <店名1,店名2>            仅核算指定店铺账号 (多店逗号分隔)
  --plat-income <Q1,Q2,Q3>       税局端「平台销售货物收入」已同步各季实数
  --prev-other-residual <金额>    个税 App 上期「其他收入」框残留金额 (检测重复交税风险)
  --cost-rate <0~1>              综合成本费用率 (默认 0.90, 如 0.92 表示 92% 综合成本)
  --cost <金额>                   直接指定精确累计成本费用总额 (优先于 --cost-rate)
  --prepaid-tax <金额>            本年已预缴经营所得个税金额
  --paid-vat-quarters <季度列表>  已完税的自然人增值税季度 (如 2026-Q1)
  --surtax <county|urban|rural>  附加税地区减半档位: county=5%(县镇默认), urban=6%(市区), rural=3%
  --wage <金额>                   全年外部单位税前工资综合所得 (用于6万免征额最优分配)
  --social <金额>                 全年个人承担三险一金专项扣除
  --special <金额>                全年专项附加扣除总额 (租房/房贷/子女教育/赡养老人等)
  --purchase-inv <金额>           已取得采购进货发票总额 (元)
  --freight-inv <金额>            已取得快递物流发票总额 (元)
  --min-freight <金额>            单均运费合理下限 (默认 3.5 元/单)
  --max-freight <金额>            单均运费合理上限 (默认 15.0 元/单)
  --fallback-order-time          无确认收货时间列时允许按下单时间回退估算
  --export-dir <目录路径>         导出 3 份 UTF-8-BOM 税务备查 CSV 底稿与 Markdown 报告
  --json                         输出结构化 JSON (供 AI Agent 精确调用)
`);
}

function stripInternalFields(report) {
  const copy = { ...report };
  delete copy._completedOrders;
  return copy;
}

function runAnalyze(csvPath, flags) {
  const resolvedCsv = path.resolve(csvPath);
  if (!fs.existsSync(resolvedCsv)) {
    throw new Error(`找不到订单 CSV 文件: ${resolvedCsv}`);
  }

  const rawBytes = fs.readFileSync(resolvedCsv);
  const parsed = parseOrderCsv(rawBytes, {
    fallbackOrderTimeAsConfirm: Boolean(flags['fallback-order-time'])
  });

  const config = {
    shopFilter: flags.shop ? String(flags.shop).split(',').map((s) => s.trim()).filter(Boolean) : null,
    taxYear: flags.year ? Number(flags.year) : null,
    cutoffDate: flags.cutoff ? String(flags.cutoff).trim() : null,
    vatRate: flags['vat-rate'] != null ? Number(flags['vat-rate']) : 0.01,
    surtaxRegion: flags.surtax ? String(flags.surtax) : 'county',
    paidVatQuarters: flags['paid-vat-quarters']
      ? String(flags['paid-vat-quarters']).split(',').map((s) => s.trim()).filter(Boolean)
      : [],
    platformReportedQuarters: flags['plat-income']
      ? String(flags['plat-income']).split(',').map((s) => Number(s.trim()))
      : null,
    previousOtherIncomeResidual: flags['prev-other-residual'] ? Number(flags['prev-other-residual']) : 0,
    costRate: flags['cost-rate'] != null ? Number(flags['cost-rate']) : 0.90,
    explicitCostYuan: flags.cost != null ? Number(flags.cost) : null,
    alreadyPrepaidTaxYuan: flags['prepaid-tax'] != null ? Number(flags['prepaid-tax']) : 0,
    annualWageGross: flags.wage != null ? Number(flags.wage) : 0,
    annualSocialInsurance: flags.social != null ? Number(flags.social) : 0,
    annualSpecialAdditional: flags.special != null ? Number(flags.special) : 0,
    purchaseInvoiceYuan: flags['purchase-inv'] != null ? Number(flags['purchase-inv']) : 0,
    freightInvoiceYuan: flags['freight-inv'] != null ? Number(flags['freight-inv']) : 0,
    minFreightPerOrder: flags['min-freight'] != null ? Number(flags['min-freight']) : 3.5,
    maxFreightPerOrder: flags['max-freight'] != null ? Number(flags['max-freight']) : 15.0
  };

  const report = analyzeEcommerceTax(parsed, config);

  let exportedFiles = null;
  if (flags['export-dir']) {
    const outDir = path.resolve(String(flags['export-dir']));
    fs.mkdirSync(outDir, { recursive: true });
    const f1 = path.join(outDir, '01_税务精算汇总底稿.csv');
    const f2 = path.join(outDir, '02_按日1000元增值税筛查台账.csv');
    const f3 = path.join(outDir, '03_逐笔完结订单备查明细.csv');
    const f4 = path.join(outDir, '04_新规税务精算报告.md');

    fs.writeFileSync(f1, buildSummaryCsv(report), 'utf8');
    fs.writeFileSync(f2, buildDailyVatCsv(report), 'utf8');
    fs.writeFileSync(f3, buildOrderDetailCsv(report), 'utf8');
    fs.writeFileSync(f4, formatMarkdownReport(report) + '\n', 'utf8');
    exportedFiles = [f1, f2, f3, f4];
  }

  if (flags.json) {
    const payload = stripInternalFields(report);
    if (exportedFiles) payload.exportedFiles = exportedFiles;
    console.log(JSON.stringify(payload, null, 2));
  } else {
    console.log(formatMarkdownReport(report));
    if (exportedFiles) {
      console.log('\n---\n已导出本地备查底稿:');
      for (const f of exportedFiles) console.log(`  - ${f}`);
    }
  }
}

function main() {
  const { positional, flags } = parseCliArgs(process.argv.slice(2));
  const cmd = positional[0];

  if (!cmd || cmd === 'help' || flags.help || flags.h) {
    printHelp();
    return;
  }

  if (cmd === 'demo') {
    const sampleCsv = path.join(__dirname, '..', 'examples', 'sample-orders-2026.csv');
    const sampleCfgPath = path.join(__dirname, '..', 'examples', 'sample-config.json');
    const sampleCfg = fs.existsSync(sampleCfgPath)
      ? JSON.parse(fs.readFileSync(sampleCfgPath, 'utf8'))
      : {};
    runAnalyze(sampleCsv, {
      cutoff: sampleCfg.cutoffDate || '2026-10-15',
      'plat-income': (sampleCfg.platformReportedQuarters || []).join(','),
      'prev-other-residual': sampleCfg.previousOtherIncomeResidual || 0,
      'cost-rate': sampleCfg.costRate ?? 0.91,
      wage: sampleCfg.annualWageGross ?? 144000,
      social: sampleCfg.annualSocialInsurance ?? 21600,
      special: sampleCfg.annualSpecialAdditional ?? 18000,
      'purchase-inv': sampleCfg.purchaseInvoiceYuan ?? 0,
      'freight-inv': sampleCfg.freightInvoiceYuan ?? 0,
      ...flags
    });
    return;
  }

  if (cmd === 'analyze') {
    const csvFile = positional[1];
    if (!csvFile) {
      throw new Error('请指定订单 CSV 文件路径，例如: node cli/xianyu-tax.mjs analyze orders.csv --cutoff 2026-10-15');
    }
    runAnalyze(csvFile, flags);
    return;
  }

  if (cmd === 'optimize-deduction') {
    const res = optimizeBasicDeduction({
      operatingProfit: Number(flags.profit || 0),
      annualWageGross: Number(flags.wage || 0),
      annualSocialInsurance: Number(flags.social || 0),
      annualSpecialAdditional: Number(flags.special || 0),
      soleProprietorHalfReduction: Boolean(flags['sole-proprietor'])
    });
    if (flags.json) {
      console.log(JSON.stringify(res, null, 2));
    } else {
      console.log(`=== 60,000 元基本减除额全局最优分配测算 ===`);
      console.log(`1. ${res.planComprehensiveSide.label}: 综合个税 ¥${res.planComprehensiveSide.comprehensiveTax.toFixed(2)} + 经营个税 ¥${res.planComprehensiveSide.operatingTax.toFixed(2)} = 合计 ¥${res.planComprehensiveSide.totalCombinedTax.toFixed(2)}`);
      console.log(`2. ${res.planOperatingSide.label}: 综合个税 ¥${res.planOperatingSide.comprehensiveTax.toFixed(2)} + 经营个税 ¥${res.planOperatingSide.operatingTax.toFixed(2)} = 合计 ¥${res.planOperatingSide.totalCombinedTax.toFixed(2)}`);
      console.log(`结论: ${res.explanation}`);
    }
    return;
  }

  if (cmd === 'check-invoices') {
    const count = Math.max(0, Math.round(Number(flags.orders || 0)));
    const salesYuan = Number(flags.sales || 0);
    const perOrderCents = count > 0 ? Math.round(yuanToCents(salesYuan) / count) : 0;
    const syntheticOrders = Array.from({ length: count }, (_, idx) => ({
      shopName: '核算主体',
      netCents: idx === 0 ? yuanToCents(salesYuan) - perOrderCents * (count - 1) : perOrderCents,
      expressName: '标准快递',
      waybillNo: `WB${idx + 1}`
    }));
    const res = auditInvoiceCompliance(syntheticOrders, {
      purchaseInvoiceYuan: Number(flags['purchase-inv'] || 0),
      freightInvoiceYuan: Number(flags['freight-inv'] || 0),
      minFreightPerOrder: flags['min-freight'] != null ? Number(flags['min-freight']) : 3.5,
      maxFreightPerOrder: flags['max-freight'] != null ? Number(flags['max-freight']) : 15.0
    });
    if (flags.json) {
      console.log(JSON.stringify(res, null, 2));
    } else {
      console.log(`=== 进货票与运费票合规体检 ===`);
      console.log(`单均运费: ¥${res.freightPerOrder.toFixed(2)}/单 [状态: ${res.freightStatus}]`);
      console.log(`票面毛利率: ${res.documentedMarginPercent.toFixed(2)}% [状态: ${res.marginStatus}]`);
      for (const a of res.alerts) console.log(`  [${a.level}] ${a.message}`);
    }
    return;
  }

  // Convenience: if first arg is an existing .csv file directly, run analyze
  if (cmd.toLowerCase().endsWith('.csv') && fs.existsSync(path.resolve(cmd))) {
    runAnalyze(cmd, flags);
    return;
  }

  throw new Error(`未知子命令: ${cmd} (运行 --help 查看帮助)`);
}

try {
  main();
} catch (err) {
  console.error(`[ERROR] ${err.message || err}`);
  process.exitCode = 1;
}
