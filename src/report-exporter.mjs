/**
 * Working Paper Exporter (UTF-8-BOM CSV & Structured Markdown Summary)
 * Generates clean local audit-ready working papers for tax filing archives.
 */

import { centsToYuan } from './tax-engine.mjs';

function escapeCsvCell(val) {
  if (val == null) return '';
  const s = String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function toCsvText(rows, withBom = true) {
  const body = rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n') + '\r\n';
  return (withBom ? '\uFEFF' : '') + body;
}

/**
 * Generate CSV working paper 1: Summary & Filing Parameter Sheet
 */
export function buildSummaryCsv(report) {
  const { meta, splitSummary, vatComparison, operatingReconciliation, deductionOptimization, invoiceAudit } = report;
  const rows = [
    ['模块分类', '指标项目', '精算数值', '口径与法规说明'],
    ['基础信息', '纳税年度', String(meta.taxYear), '按确认收货时间(confirm_time)归属年度'],
    ['基础信息', '个体户换照分界日', meta.cutoffDate || '未设置(全期同一身份)', '分界日23:59:59前归自然人，次日00:00:00起归新个体户'],
    ['一、身份切分', '亮照前·自然人确认收货笔数', String(splitSummary.preCutoff.orderCount), splitSummary.preCutoff.dateRange],
    ['一、身份切分', '亮照前·自然人净销售额(元)', splitSummary.preCutoff.netSales.toFixed(2), '扣除售后退款后的含税确认收货净额'],
    ['一、身份切分', '亮照后·新个体户确认收货笔数', String(splitSummary.postCutoff.orderCount), splitSummary.postCutoff.dateRange],
    ['一、身份切分', '亮照后·新个体户净销售额(元)', splitSummary.postCutoff.netSales.toFixed(2), '转入新营业执照主体按季申报'],
    ['二、2026增值税', '自然人有成交总天数', String(vatComparison.preCutoffNaturalPerson.activeDays), '按日汇总不含税销售额判定1000元起征点'],
    ['二、2026增值税', '自然人单日<1000元免税天数', String(vatComparison.preCutoffNaturalPerson.exemptDays), `免税日销售额合计 ¥${vatComparison.preCutoffNaturalPerson.exemptNetSales.toFixed(2)}`],
    ['二、2026增值税', '其中:含税过千但价税分离后免税天数', String(vatComparison.preCutoffNaturalPerson.marginalExemptDays), '1%征收率下含税1000.00~1009.99元折算不含税<1000元免征'],
    ['二、2026增值税', '自然人达标应税天数', String(vatComparison.preCutoffNaturalPerson.taxableDays), `应税日不含税销售额 ¥${vatComparison.preCutoffNaturalPerson.taxableExTaxSales.toFixed(2)}`],
    ['二、2026增值税', '自然人待清缴增值税及附加(元)', vatComparison.preCutoffNaturalPerson.remainingUnpaidVatAndSurtax.toFixed(2), `法定申报期限至 ${meta.naturalPersonVatDeadline} 前(期内0滞纳金)`],
    ['二、2026增值税', '亮照后新个体户应纳增值税(元)', vatComparison.postCutoffSoleProprietor.totalVatAndSurtax.toFixed(2), '小规模季度不含税<=30万元免征增值税及附加'],
    ['二、2026增值税', '办照后已省增值税及附加(元)', vatComparison.fullYearCounterfactual.vatSavedSinceCutoff.toFixed(2), '对比亮照后订单若仍按自然人按日计税'],
    ['二、2026增值税', '若年初即办照全年可省增值税(元)', vatComparison.fullYearCounterfactual.vatWouldSaveIfLicensedFullYear.toFixed(2), '全年自然人按日计税 vs 全年个体户按季30万免税差额'],
    ['三、个税A/B表', 'A表所属期', operatingReconciliation.taxPeriod, '本年01月起滚雪球累计预缴'],
    ['三、个税A/B表', '平台销售货物收入(元)', operatingReconciliation.platformSyncedIncome.toFixed(2), `前${operatingReconciliation.syncedQuarterCount}个完整季度同步值`],
    ['三、个税A/B表', '其他收入_手工栏唯一应填值(元)', operatingReconciliation.correctOtherIncomeToFill.toFixed(2), '填报前必先清空上期残留旧值防重复计税'],
    ['三、个税A/B表', '核验收入总额(元)', operatingReconciliation.verifiedTotalRevenue.toFixed(2), '平台销售货物收入 + 其他收入'],
    ['三、个税A/B表', '累计成本费用(元)', operatingReconciliation.cumulativeCost.toFixed(2), '采购货本 + 快递物流包材 + 平台基础服务费'],
    ['三、个税A/B表', '6万基本减除额最优归属', deductionOptimization.asNaturalPerson.recommendedPlan === 'COMPREHENSIVE_SIDE' ? '放综合所得(工资侧)' : '放经营所得(网店侧)', deductionOptimization.asNaturalPerson.explanation],
    ['四、发票风控', '单均运费指标(元/单)', invoiceAudit.freightPerOrder.toFixed(2), `正常参考区间 ¥${invoiceAudit.normalFreightRange[0]}~¥${invoiceAudit.normalFreightRange[1]}/单 (${invoiceAudit.freightStatus})`],
    ['四、发票风控', '票面进销毛利率(%)', invoiceAudit.documentedMarginPercent.toFixed(2) + '%', `状态: ${invoiceAudit.marginStatus}`]
  ];
  return toCsvText(rows, true);
}

/**
 * Generate CSV working paper 2: Daily 1,000 CNY VAT Threshold Ledger
 */
export function buildDailyVatCsv(report) {
  const rows = [
    ['日期', '所属季度', '确认收货单数', '含税净销售额(元)', '折算不含税销售额(元)', '是否达1000元起征点', '是否临界免税日', '应纳增值税(元)', '减半附加税费(元)', '当日税费合计(元)']
  ];
  for (const d of report.vatComparison.preCutoffNaturalPerson.dailyBreakdown) {
    rows.push([
      d.date,
      d.quarter,
      String(d.orderCount),
      d.netSales.toFixed(2),
      d.exTaxSales.toFixed(2),
      d.isTaxable ? '应税(>=1000)' : '免征(<1000)',
      d.isMarginalExempt ? '是(价税分离省税)' : '否',
      d.vat.toFixed(2),
      d.surtax.toFixed(2),
      d.totalTax.toFixed(2)
    ]);
  }
  return toCsvText(rows, true);
}

/**
 * Generate CSV working paper 3: Order-by-Order Audit Trail
 */
export function buildOrderDetailCsv(report) {
  const cutoff = report.meta.cutoffDate;
  const rows = [
    ['序号', '归属主体阶段', '确认收货时间', '下单时间', '订单编号', '店铺账号', '商品名称', '实付金额(元)', '退款金额(元)', '净成交额(元)', '快递公司', '物流运单号']
  ];
  const list = report._completedOrders || [];
  list.forEach((o, idx) => {
    const stage = cutoff && o.confirmTime.isoDate > cutoff ? '新个体工商户阶段' : '自然人阶段';
    rows.push([
      String(idx + 1),
      stage,
      o.confirmTime.isoDateTime,
      o.orderTime ? o.orderTime.isoDateTime : '',
      `\t${o.orderNo}`,
      o.shopName,
      o.itemTitle,
      centsToYuan(o.grossCents).toFixed(2),
      centsToYuan(o.refundCents).toFixed(2),
      centsToYuan(o.netCents).toFixed(2),
      o.expressName || '',
      o.waybillNo ? `\t${o.waybillNo}` : ''
    ]);
  });
  return toCsvText(rows, true);
}

/**
 * Format clean console / Markdown summary report
 */
export function formatMarkdownReport(report) {
  const { meta, splitSummary, quarterlyDualCaliber, vatComparison, operatingReconciliation, deductionOptimization, invoiceAudit } = report;
  const lines = [];

  lines.push(`# ${meta.taxYear} 中国个人电商与个体工商户新规税务精算报告`);
  lines.push('');
  lines.push(`- **核算口径**：确认收货结算时间（对齐《国家税务总局公告2025年第15号》平台报送口径）`);
  lines.push(`- **有效完结订单**：${meta.yearCompletedOrders} 笔（自动剔除未收货/关闭/全额退款 ${meta.excludedRows} 笔）`);
  lines.push(`- **换照分界日**：${meta.cutoffDate ? `\`${meta.cutoffDate} 23:59:59\`（次日起转入新个体工商户）` : '未指定（按全期自然人测算并对比办照收益）'}`);
  lines.push('');

  lines.push('## 一、 个人身份段 vs 新个体户段分界总表');
  lines.push('');
  lines.push('| 阶段 | 覆盖区间 | 确认收货单数 | 含税实付总额 | 售后退款 | 确认收货净销售额 |');
  lines.push('| :--- | :--- | ---: | ---: | ---: | ---: |');
  for (const seg of [splitSummary.preCutoff, splitSummary.postCutoff]) {
    lines.push(
      `| ${seg.stageLabel} | ${seg.dateRange} | ${seg.orderCount} | ¥${seg.grossSales.toFixed(2)} | ¥${seg.refundAmount.toFixed(2)} | **¥${seg.netSales.toFixed(2)}** |`
    );
  }
  lines.push('');

  lines.push('## 二、 季度双口径核对（确认收货口径 vs 下单付款口径）');
  lines.push('');
  lines.push('| 季度 | 确认收货笔数 | 确认收货净额(税局预填口径) | 下单时间净额 | 口径跨期差额 |');
  lines.push('| :--- | ---: | ---: | ---: | ---: |');
  for (const q of quarterlyDualCaliber) {
    lines.push(
      `| ${q.quarter} | ${q.confirmOrderCount} | ¥${q.confirmNetSales.toFixed(2)} | ¥${q.orderTimeNetSales.toFixed(2)} | ¥${q.caliberDiffYuan.toFixed(2)} |`
    );
  }
  lines.push('');

  const pv = vatComparison.preCutoffNaturalPerson;
  const cf = vatComparison.fullYearCounterfactual;
  lines.push('## 三、 2026 新《增值税法》按日 1,000 元剔除与办照省税对比');
  lines.push('');
  lines.push(`- **亮照前自然人阶段（《2026年第10号公告》第一条按次/日 1,000 元不含税起征点、第三条第三项第6目减按 1% 征收率）**：`);
  lines.push(`  - 有成交总天数：**${pv.activeDays} 天** = 免税日 **${pv.exemptDays} 天**（剔除免税销售额 ¥${pv.exemptNetSales.toFixed(2)}，含价税分离临界省税 **${pv.marginalExemptDays} 天**） + 达标应税日 **${pv.taxableDays} 天**`);
  lines.push(`  - 达标日应纳增值税（1%）：¥${pv.vatPayable.toFixed(2)} ｜ 减半附加税费（${Math.round(meta.surtaxRate * 100)}%）：¥${pv.surtaxPayable.toFixed(2)}`);
  lines.push(`  - 扣除已完税季度后待清缴合计：**¥${pv.remainingUnpaidVatAndSurtax.toFixed(2)}**（《增值税法实施条例》第44条法定申报期至 **${meta.naturalPersonVatDeadline}** 前，期内 0 滞纳金）`);
  lines.push(`- **亮照后新个体户阶段（小规模按季 30 万元免税额）**：`);
  lines.push(`  - 本期应纳增值税及附加：**¥${vatComparison.postCutoffSoleProprietor.totalVatAndSurtax.toFixed(2)}**（换照后已直接省下增值税 **¥${cf.vatSavedSinceCutoff.toFixed(2)}**）`);
  lines.push(`- **办照前后全年度对比结论**：若年初即持有个体户执照，全年增值税为 **¥${cf.ifLicensedAllYearVat.toFixed(2)}**，相比全年无照按日计税（¥${cf.ifUnlicensedAllYearVat.toFixed(2)}）可合法省税 **¥${cf.vatWouldSaveIfLicensedFullYear.toFixed(2)}**。`);
  lines.push('');

  const op = operatingReconciliation;
  const optNP = deductionOptimization.asNaturalPerson;
  lines.push('## 四、 个税《其他经营所得 A/B 表》防重计与 6 万免征额最优分配');
  lines.push('');
  lines.push(`- **A 表填报精确值（所属期 ${op.taxPeriod}）**：`);
  lines.push(`  - 平台销售货物收入（前 ${op.syncedQuarterCount} 季同步）：**¥${op.platformSyncedIncome.toFixed(2)}**（与本地确认收货尾差 ${op.syncVariancePercent}%）`);
  lines.push(`  - **其他收入（手工栏唯一正确值）**：**¥${op.correctOtherIncomeToFill.toFixed(2)}**（未同步收尾段 ${op.tailOrderCount} 笔）`);
  lines.push(`  - 核验收入总额：**¥${op.verifiedTotalRevenue.toFixed(2)}** ｜ 累计成本费用：**¥${op.cumulativeCost.toFixed(2)}** ｜ 经营利润：**¥${op.operatingProfit.toFixed(2)}**`);
  if (op.hasResidualDoubleCountRisk) {
    lines.push(`  - **[高危防重计预警]**：检测到上期残留「其他收入」¥${op.previousResidualInput.toFixed(2)}！若填表时不手动清空，将重复虚增收入 ¥${op.overReportedIfNotCleared.toFixed(2)}，多交冤枉个税 **¥${op.potentialOverpaidTaxIfNotCleared.toFixed(2)}**！`);
  }
  lines.push(`  - **B 表年度汇算备忘**：${op.formBCleanupReminder}`);
  lines.push(`- **60,000 元基本减除额跨税目最优方案**：`);
  lines.push(`  - 放「综合所得（工资侧）」年度总个税：¥${optNP.planComprehensiveSide.totalCombinedTax.toFixed(2)}`);
  lines.push(`  - 放「经营所得（网店侧）」年度总个税：¥${optNP.planOperatingSide.totalCombinedTax.toFixed(2)}`);
  lines.push(`  - **最优决策**：${optNP.explanation}（若已转登记为个体工商户享受 200 万内个税减半，还可额外再省 **¥${deductionOptimization.iitHalfReductionSavings.toFixed(2)}**）`);
  lines.push('');

  lines.push('## 五、 多店进货票 / 运费票合规自检');
  lines.push('');
  lines.push(`- **单均运费核验**：**¥${invoiceAudit.freightPerOrder.toFixed(2)} / 单**（正常区间 ¥${invoiceAudit.normalFreightRange[0].toFixed(2)} ~ ¥${invoiceAudit.normalFreightRange[1].toFixed(2)} / 单，状态：\`${invoiceAudit.freightStatus}\`）`);
  lines.push(`- **进销毛利率核验**：**${invoiceAudit.documentedMarginPercent.toFixed(2)}%**（状态：\`${invoiceAudit.marginStatus}\`）`);
  for (const a of invoiceAudit.alerts) {
    lines.push(`  - [${a.level}] ${a.message}`);
  }

  return lines.join('\n');
}
