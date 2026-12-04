/**
 * Deterministic 2026 China E-commerce Seller Tax Calculation Engine
 *
 * Covers:
 * 1. Individual (Natural Person) vs. Newly Registered Sole Proprietor cutoff splitting (by confirm_time)
 * 2. 2026 VAT Law daily 1,000 CNY (tax-exclusive) threshold filter vs. quarterly 300,000 CNY exemption comparison
 * 3. Individual Income Tax Form A/B anti-double-counting check & 60,000 CNY basic deduction global optimizer
 * 4. Multi-shop purchase & freight invoice compliance self-audit (freight-per-order & margin inversion checks)
 *
 * Legal references:
 * - PRC Value-Added Tax Law (effective 2026-01-01) & Implementation Regulations Art. 44
 * - MOF & STA Announcement [2026] No. 10 (1,000 CNY daily per-occurrence threshold; 1% reduced VAT rate through 2027)
 * - STA Announcement [2026] No. 4 (Natural person VAT administration)
 * - State Council Decree No. 810 & STA Announcement [2025] No. 15 (Platform quarterly tax data reporting)
 * - MOF & STA Announcement [2023] No. 12 (50% IIT reduction on sole proprietor taxable income <= 2,000,000 CNY through 2027)
 */

// 5-bracket progressive tax table for Operating Income (经营所得年度五级超额累进税率表)
// [upperLimitYuan, rate, quickDeductionYuan]
export const OPERATING_IIT_BRACKETS = [
  [30000, 0.05, 0],
  [90000, 0.10, 1500],
  [300000, 0.20, 10500],
  [500000, 0.30, 40500],
  [Infinity, 0.35, 65500]
];

// 7-bracket progressive tax table for Comprehensive Income (综合所得年度七级超额累进税率表)
export const COMPREHENSIVE_IIT_BRACKETS = [
  [36000, 0.03, 0],
  [144000, 0.10, 2520],
  [300000, 0.20, 16920],
  [420000, 0.25, 31920],
  [660000, 0.30, 52920],
  [960000, 0.35, 85920],
  [Infinity, 0.45, 181920]
];

// Half-rate local surtax multipliers on VAT (六税两费减半后占增值税比例)
export const SURTAX_RATES = {
  urban: 0.06,  // 市区: (城建7% + 教附3% + 地教2%) * 50% = 6%
  county: 0.05, // 县城/镇: (城建5% + 教附3% + 地教2%) * 50% = 5%
  rural: 0.03   // 不在市县镇: (城建1% + 教附3% + 地教2%) * 50% = 3%
};

export function centsToYuan(cents) {
  return Number((Math.round(cents) / 100).toFixed(2));
}

export function yuanToCents(yuan) {
  return Math.round(Number(yuan || 0) * 100);
}

export function formatYuan(cents) {
  const val = centsToYuan(cents);
  const sign = val < 0 ? '-' : '';
  const abs = Math.abs(val).toFixed(2);
  const [intPart, decPart] = abs.split('.');
  const withCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}¥${withCommas}.${decPart}`;
}

/**
 * Calculate annual Operating Income IIT (经营所得个人所得税).
 * Supports sole proprietor 50% reduction on taxable income <= 2,000,000 CNY.
 * @param {number} taxableIncomeYuan
 * @param {{ soleProprietorHalfReduction?: boolean }} [opts]
 */
export function calcOperatingIIT(taxableIncomeYuan, opts = {}) {
  const { soleProprietorHalfReduction = false } = opts;
  const income = Math.max(0, Number(taxableIncomeYuan) || 0);
  if (income <= 0) {
    return {
      taxableIncome: 0,
      grossTax: 0,
      reductionAmount: 0,
      netTax: 0,
      marginalRate: 0.05,
      quickDeduction: 0
    };
  }

  let marginalRate = 0.35;
  let quickDeduction = 65500;
  for (const [limit, rate, qd] of OPERATING_IIT_BRACKETS) {
    if (income <= limit) {
      marginalRate = rate;
      quickDeduction = qd;
      break;
    }
  }

  const grossTaxCents = Math.max(0, Math.round((income * marginalRate - quickDeduction) * 100));
  let reductionCents = 0;

  if (soleProprietorHalfReduction) {
    // 财政部 税务总局公告2023年第12号: 个体工商户年应纳税所得额不超过200万元部分减半征收
    if (income <= 2000000) {
      reductionCents = Math.round(grossTaxCents * 0.5);
    } else {
      const cap200TaxCents = Math.round((2000000 * 0.35 - 65500) * 100);
      reductionCents = Math.round(cap200TaxCents * 0.5);
    }
  }

  const netTaxCents = Math.max(0, grossTaxCents - reductionCents);
  return {
    taxableIncome: Number(income.toFixed(2)),
    grossTax: centsToYuan(grossTaxCents),
    reductionAmount: centsToYuan(reductionCents),
    netTax: centsToYuan(netTaxCents),
    marginalRate,
    quickDeduction
  };
}

/**
 * Calculate annual Comprehensive Income IIT (综合所得年度个人所得税).
 * @param {number} taxableIncomeYuan
 */
export function calcComprehensiveIIT(taxableIncomeYuan) {
  const income = Math.max(0, Number(taxableIncomeYuan) || 0);
  if (income <= 0) {
    return {
      taxableIncome: 0,
      netTax: 0,
      marginalRate: 0.03,
      quickDeduction: 0
    };
  }

  let marginalRate = 0.45;
  let quickDeduction = 181920;
  for (const [limit, rate, qd] of COMPREHENSIVE_IIT_BRACKETS) {
    if (income <= limit) {
      marginalRate = rate;
      quickDeduction = qd;
      break;
    }
  }

  const netTaxCents = Math.max(0, Math.round((income * marginalRate - quickDeduction) * 100));
  return {
    taxableIncome: Number(income.toFixed(2)),
    netTax: centsToYuan(netTaxCents),
    marginalRate,
    quickDeduction
  };
}

/**
 * Compute daily natural-person VAT under 2026 VAT Law (1,000 CNY daily tax-exclusive threshold).
 * @param {Array} completedOrders
 * @param {{ vatRate?: number, surtaxRate?: number, dailyThresholdYuan?: number, paidVatQuarters?: string[] }} [opts]
 */
export function computeDailyNaturalPersonVat(completedOrders, opts = {}) {
  const vatRate = opts.vatRate ?? 0.01;
  const surtaxRate = opts.surtaxRate ?? SURTAX_RATES.county;
  const thresholdCents = yuanToCents(opts.dailyThresholdYuan ?? 1000);
  const paidQuarters = new Set(opts.paidVatQuarters || []);

  const dayMap = new Map();
  for (const ord of completedOrders) {
    const dateKey = ord.confirmTime.isoDate;
    let bucket = dayMap.get(dateKey);
    if (!bucket) {
      bucket = {
        date: dateKey,
        quarter: ord.confirmTime.quarter,
        orderCount: 0,
        grossCents: 0,
        refundCents: 0,
        netCents: 0
      };
      dayMap.set(dateKey, bucket);
    }
    bucket.orderCount += 1;
    bucket.grossCents += ord.grossCents;
    bucket.refundCents += ord.refundCents;
    bucket.netCents += ord.netCents;
  }

  const sortedDays = Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  let activeDays = 0;
  let exemptDays = 0;
  let marginalExemptDays = 0; // 含税 >= 1000 元但价税分离后不含税 < 1000 元的临界免税日
  let taxableDays = 0;

  let totalNetCents = 0;
  let exemptNetCents = 0;
  let taxableNetCents = 0;
  let taxableExTaxCents = 0;
  let totalVatCents = 0;
  let totalSurtaxCents = 0;
  let paidQuarterVatAndSurtaxCents = 0;

  const dailyBreakdown = sortedDays.map((d) => {
    activeDays += 1;
    totalNetCents += d.netCents;
    const exTaxCents = Math.round(d.netCents / (1 + vatRate));
    const isTaxable = exTaxCents >= thresholdCents;
    const isMarginalExempt = !isTaxable && d.netCents >= thresholdCents;
    const isQuarterAlreadyPaid = paidQuarters.has(d.quarter);

    let vatCents = 0;
    let surtaxCents = 0;
    if (isTaxable) {
      taxableDays += 1;
      taxableNetCents += d.netCents;
      taxableExTaxCents += exTaxCents;
      vatCents = Math.round(exTaxCents * vatRate);
      surtaxCents = Math.round(vatCents * surtaxRate);
      totalVatCents += vatCents;
      totalSurtaxCents += surtaxCents;
      if (isQuarterAlreadyPaid) {
        paidQuarterVatAndSurtaxCents += vatCents + surtaxCents;
      }
    } else {
      exemptDays += 1;
      exemptNetCents += d.netCents;
      if (isMarginalExempt) marginalExemptDays += 1;
    }

    return {
      date: d.date,
      quarter: d.quarter,
      orderCount: d.orderCount,
      netSales: centsToYuan(d.netCents),
      exTaxSales: centsToYuan(exTaxCents),
      isTaxable,
      isMarginalExempt,
      isQuarterAlreadyPaid,
      vat: centsToYuan(vatCents),
      surtax: centsToYuan(surtaxCents),
      totalTax: centsToYuan(vatCents + surtaxCents)
    };
  });

  const totalCombinedCents = totalVatCents + totalSurtaxCents;
  const unpaidCombinedCents = Math.max(0, totalCombinedCents - paidQuarterVatAndSurtaxCents);

  return {
    vatRate,
    surtaxRate,
    dailyThresholdYuan: centsToYuan(thresholdCents),
    activeDays,
    exemptDays,
    marginalExemptDays,
    taxableDays,
    totalNetSales: centsToYuan(totalNetCents),
    exemptNetSales: centsToYuan(exemptNetCents),
    taxableNetSales: centsToYuan(taxableNetCents),
    taxableExTaxSales: centsToYuan(taxableExTaxCents),
    vatPayable: centsToYuan(totalVatCents),
    surtaxPayable: centsToYuan(totalSurtaxCents),
    totalVatAndSurtax: centsToYuan(totalCombinedCents),
    alreadyPaidVatAndSurtax: centsToYuan(paidQuarterVatAndSurtaxCents),
    remainingUnpaidVatAndSurtax: centsToYuan(unpaidCombinedCents),
    dailyBreakdown
  };
}

/**
 * Compute quarterly small-scale taxpayer VAT (个体工商户季度 30 万免税额规则).
 * @param {Array} completedOrders
 * @param {{ vatRate?: number, surtaxRate?: number, quarterlyExemptionYuan?: number }} [opts]
 */
export function computeQuarterlySoleProprietorVat(completedOrders, opts = {}) {
  const vatRate = opts.vatRate ?? 0.01;
  const surtaxRate = opts.surtaxRate ?? SURTAX_RATES.county;
  const qLimitExTaxCents = yuanToCents(opts.quarterlyExemptionYuan ?? 300000);

  const qMap = new Map();
  for (const ord of completedOrders) {
    const qKey = ord.confirmTime.quarter;
    let bucket = qMap.get(qKey);
    if (!bucket) {
      bucket = { quarter: qKey, orderCount: 0, netCents: 0 };
      qMap.set(qKey, bucket);
    }
    bucket.orderCount += 1;
    bucket.netCents += ord.netCents;
  }

  const quarters = Array.from(qMap.values()).sort((a, b) => a.quarter.localeCompare(b.quarter));
  let totalVatCents = 0;
  let totalSurtaxCents = 0;

  const quarterBreakdown = quarters.map((q) => {
    const exTaxCents = Math.round(q.netCents / (1 + vatRate));
    const isExempt = exTaxCents <= qLimitExTaxCents;
    const vatCents = isExempt ? 0 : Math.round(exTaxCents * vatRate);
    const surtaxCents = isExempt ? 0 : Math.round(vatCents * surtaxRate);
    totalVatCents += vatCents;
    totalSurtaxCents += surtaxCents;

    return {
      quarter: q.quarter,
      orderCount: q.orderCount,
      netSales: centsToYuan(q.netCents),
      exTaxSales: centsToYuan(exTaxCents),
      isExempt,
      headroomExTax: centsToYuan(Math.max(0, qLimitExTaxCents - exTaxCents)),
      vat: centsToYuan(vatCents),
      surtax: centsToYuan(surtaxCents),
      totalTax: centsToYuan(vatCents + surtaxCents)
    };
  });

  return {
    quarterlyExemptionYuan: centsToYuan(qLimitExTaxCents),
    vatPayable: centsToYuan(totalVatCents),
    surtaxPayable: centsToYuan(totalSurtaxCents),
    totalVatAndSurtax: centsToYuan(totalVatCents + totalSurtaxCents),
    quarterBreakdown
  };
}

/**
 * Module 3A: Operating Income Form A/B Anti-Double-Counting Reconciler
 */
export function reconcileOperatingFiling(preCutoffOrders, opts = {}) {
  const {
    taxYear,
    endMonth,
    cutoffDate = null,
    platformReportedQuarters = null, // e.g. [q1Yuan, q2Yuan, q3Yuan]
    previousOtherIncomeResidual = 0, // 上期「其他收入」残留金额
    costRate = 0.90,
    explicitCostYuan = null,
    alreadyPrepaidTaxYuan = 0
  } = opts;

  const targetOrders = preCutoffOrders.filter((o) => o.confirmTime.year === taxYear);
  const effectiveEndMonth =
    endMonth ||
    (cutoffDate
      ? Number(cutoffDate.split('-')[1])
      : targetOrders.reduce((m, o) => Math.max(m, o.confirmTime.month), 12));

  // Platform syncs completed full quarters (e.g. when filing for Oct/Q4 cutoff, Q1..Q3 i.e. months 1..9 are synced)
  const syncedQuarterCount = Array.isArray(platformReportedQuarters)
    ? platformReportedQuarters.length
    : Math.floor((effectiveEndMonth - 1) / 3);
  const syncedEndMonth = syncedQuarterCount * 3;

  const localSyncedOrders = targetOrders.filter((o) => o.confirmTime.month <= syncedEndMonth);
  const localTailOrders = targetOrders.filter(
    (o) => o.confirmTime.month > syncedEndMonth && o.confirmTime.month <= effectiveEndMonth
  );

  const localSyncedNetCents = localSyncedOrders.reduce((s, o) => s + o.netCents, 0);
  const localTailNetCents = localTailOrders.reduce((s, o) => s + o.netCents, 0);

  const platformSyncedCents = Array.isArray(platformReportedQuarters)
    ? platformReportedQuarters.reduce((s, v) => s + yuanToCents(v), 0)
    : localSyncedNetCents;

  const syncVarianceCents = platformSyncedCents - localSyncedNetCents;
  const syncVarianceRatio =
    localSyncedNetCents > 0 ? Math.abs(syncVarianceCents) / localSyncedNetCents : 0;

  // Correct "Other Income" (其他收入) to enter on Form A
  const correctOtherIncomeCents = localTailNetCents;
  const correctTotalRevenueCents = platformSyncedCents + correctOtherIncomeCents;

  const totalCostCents =
    explicitCostYuan != null
      ? yuanToCents(explicitCostYuan)
      : Math.round(correctTotalRevenueCents * costRate);

  const netProfitCents = Math.max(0, correctTotalRevenueCents - totalCostCents);
  const residualCents = yuanToCents(previousOtherIncomeResidual);

  // Simulate overpayment risk if the user forgets to clear previous "Other Income" residual
  // Case 1: User leaves old residual untouched when synced quarters already cover it
  const wrongOtherIncomeCents =
    correctOtherIncomeCents === 0 ? residualCents : residualCents + correctOtherIncomeCents;
  const overReportedRevenueCents = Math.max(0, wrongOtherIncomeCents - correctOtherIncomeCents);

  const cumulativeDeductionYuan = effectiveEndMonth * 5000;
  const deductUsedOnWageSide = Boolean(opts.deductionUsedOnComprehensiveSide);
  const appliedOpDeduction = deductUsedOnWageSide ? 0 : cumulativeDeductionYuan;

  const correctTaxWithDeduct = calcOperatingIIT(
    Math.max(0, centsToYuan(netProfitCents) - cumulativeDeductionYuan),
    { soleProprietorHalfReduction: false }
  );
  const correctTaxNoDeduct = calcOperatingIIT(centsToYuan(netProfitCents), {
    soleProprietorHalfReduction: false
  });
  const activeCorrectTax = deductUsedOnWageSide ? correctTaxNoDeduct : correctTaxWithDeduct;

  const inflatedTaxActive = calcOperatingIIT(
    Math.max(0, centsToYuan(netProfitCents + overReportedRevenueCents) - appliedOpDeduction),
    { soleProprietorHalfReduction: false }
  );
  const inflatedTaxNoDeduct = calcOperatingIIT(
    centsToYuan(netProfitCents + overReportedRevenueCents),
    { soleProprietorHalfReduction: false }
  );
  const potentialOverpaidTaxYuan = Number(
    Math.max(
      inflatedTaxActive.netTax - activeCorrectTax.netTax,
      inflatedTaxNoDeduct.netTax - correctTaxNoDeduct.netTax
    ).toFixed(2)
  );

  return {
    taxPeriod: `${taxYear}-01 至 ${taxYear}-${String(effectiveEndMonth).padStart(2, '0')}`,
    syncedQuarterCount,
    syncedEndMonth,
    localSyncedNet: centsToYuan(localSyncedNetCents),
    platformSyncedIncome: centsToYuan(platformSyncedCents),
    syncVarianceYuan: centsToYuan(syncVarianceCents),
    syncVariancePercent: Number((syncVarianceRatio * 100).toFixed(4)),
    withinSafeTolerance: syncVarianceRatio <= 0.002, // <= 0.2% normal cross-quarter refund/subsidy drift
    tailOrderCount: localTailOrders.length,
    correctOtherIncomeToFill: centsToYuan(correctOtherIncomeCents),
    verifiedTotalRevenue: centsToYuan(correctTotalRevenueCents),
    cumulativeCost: centsToYuan(totalCostCents),
    operatingProfit: centsToYuan(netProfitCents),
    previousResidualInput: centsToYuan(residualCents),
    hasResidualDoubleCountRisk: residualCents > 0,
    overReportedIfNotCleared: centsToYuan(overReportedRevenueCents),
    potentialOverpaidTaxIfNotCleared: potentialOverpaidTaxYuan,
    estimatedTaxWithDeduction: Number(
      Math.max(0, correctTaxWithDeduct.netTax - Number(alreadyPrepaidTaxYuan || 0)).toFixed(2)
    ),
    estimatedTaxWithoutDeduction: Number(
      Math.max(0, correctTaxNoDeduct.netTax - Number(alreadyPrepaidTaxYuan || 0)).toFixed(2)
    ),
    formBCleanupReminder:
      correctOtherIncomeCents > 0
        ? `次年 1~3 月办理《其他经营所得 B表》年度汇算时，待平台同步 Q4 数据后，务必将手工「其他收入」栏（¥${centsToYuan(correctOtherIncomeCents).toFixed(2)}）清零，防止尾段收入重复计税。`
        : '本期未含跨季手工收尾收入；填报时确保「其他收入」栏严格为 0.00 即可。'
  };
}

/**
 * Module 3B: Global 60,000 CNY Basic Deduction Optimizer (Wage Comprehensive Income vs. Shop Operating Income)
 */
export function optimizeBasicDeduction(params = {}) {
  const wageGross = Math.max(0, Number(params.annualWageGross) || 0);
  const socialInsurance = Math.max(0, Number(params.annualSocialInsurance) || 0);
  const specialAdditional = Math.max(0, Number(params.annualSpecialAdditional) || 0);
  const operatingProfit = Math.max(0, Number(params.operatingProfit) || 0);
  const soleProprietorHalfReduction = Boolean(params.soleProprietorHalfReduction);

  // Plan A: Claim 60,000 CNY basic deduction on Comprehensive Income (Salary side)
  // (Standard when salaried; special additional deductions also apply on comprehensive income)
  const compTaxableA = Math.max(0, wageGross - 60000 - socialInsurance - specialAdditional);
  const opTaxableA = Math.max(0, operatingProfit);
  const compTaxA = calcComprehensiveIIT(compTaxableA);
  const opTaxA = calcOperatingIIT(opTaxableA, { soleProprietorHalfReduction });
  const totalTaxA = Number((compTaxA.netTax + opTaxA.netTax).toFixed(2));

  // Plan B: Claim 60,000 CNY basic deduction on Operating Income (Shop side)
  // Note: If wageGross === 0, investor's eligible specialAdditional can also be deducted from Operating Income at annual settlement
  const compTaxableB = Math.max(0, wageGross - socialInsurance - (wageGross > 0 ? specialAdditional : 0));
  const opExtraSpecialB = wageGross === 0 ? specialAdditional : 0;
  const opTaxableB = Math.max(0, operatingProfit - 60000 - opExtraSpecialB);
  const compTaxB = calcComprehensiveIIT(compTaxableB);
  const opTaxB = calcOperatingIIT(opTaxableB, { soleProprietorHalfReduction });
  const totalTaxB = Number((compTaxB.netTax + opTaxB.netTax).toFixed(2));

  const recommendedPlan = totalTaxA < totalTaxB ? 'COMPREHENSIVE_SIDE' : 'OPERATING_SIDE';
  const taxSaved = Number(Math.abs(totalTaxA - totalTaxB).toFixed(2));

  let explanation = '';
  if (wageGross === 0) {
    explanation = '无外部工资综合所得，必须选择「在经营所得扣除」60,000 元基本减除费用，避免白白放弃免征额。';
  } else if (totalTaxA === totalTaxB) {
    explanation = '两种分配方案年度总个税完全相同；实务中优先保留在「综合所得（工资侧）」扣除，无需额外调整预扣。';
  } else if (recommendedPlan === 'COMPREHENSIVE_SIDE') {
    explanation = `外部工资边际税率较高（${Math.round(compTaxB.marginalRate * 100)}%），将 60,000 元基本减除额留在「综合所得（工资侧）」可比放经营所得侧少缴 ¥${taxSaved.toFixed(2)}。`;
  } else {
    explanation = `经营所得边际有效税率高于工资侧，将 60,000 元基本减除额放入「经营所得（网店侧）」可比放工资侧全年合法少缴 ¥${taxSaved.toFixed(2)}。`;
  }

  return {
    inputs: {
      annualWageGross: wageGross,
      annualSocialInsurance: socialInsurance,
      annualSpecialAdditional: specialAdditional,
      operatingProfit,
      soleProprietorHalfReduction
    },
    planComprehensiveSide: {
      label: '6万减除额放「综合所得（工资侧）」',
      comprehensiveTaxable: compTaxA.taxableIncome,
      comprehensiveMarginalRate: compTaxA.marginalRate,
      comprehensiveTax: compTaxA.netTax,
      operatingTaxable: opTaxA.taxableIncome,
      operatingMarginalRate: opTaxA.marginalRate,
      operatingTax: opTaxA.netTax,
      totalCombinedTax: totalTaxA
    },
    planOperatingSide: {
      label: '6万减除额放「经营所得（网店侧）」',
      comprehensiveTaxable: compTaxB.taxableIncome,
      comprehensiveMarginalRate: compTaxB.marginalRate,
      comprehensiveTax: compTaxB.netTax,
      operatingTaxable: opTaxB.taxableIncome,
      operatingMarginalRate: opTaxB.marginalRate,
      operatingTax: opTaxB.netTax,
      totalCombinedTax: totalTaxB
    },
    recommendedPlan,
    taxSaved,
    explanation
  };
}

/**
 * Module 4: Multi-Shop Purchase & Freight Invoice Compliance Auditor
 */
export function auditInvoiceCompliance(completedOrders, params = {}) {
  const purchaseInvoiceYuan = Math.max(0, Number(params.purchaseInvoiceYuan) || 0);
  const freightInvoiceYuan = Math.max(0, Number(params.freightInvoiceYuan) || 0);
  const platformFeeRate = params.platformFeeRate ?? 0.006;
  const minFreightPerOrder = params.minFreightPerOrder ?? 3.5;
  const maxFreightPerOrder = params.maxFreightPerOrder ?? 15.0;

  const orderCount = completedOrders.length;
  const shippedOrders = completedOrders.filter((o) => Boolean(o.waybillNo || o.expressName)).length;
  const netSalesCents = completedOrders.reduce((s, o) => s + o.netCents, 0);
  const netSalesYuan = centsToYuan(netSalesCents);

  const explicitPlatFeeCents = completedOrders.reduce(
    (s, o) => s + (o.platformFeeCents != null ? o.platformFeeCents : Math.round(o.netCents * platformFeeRate)),
    0
  );
  const platformFeeYuan =
    params.platformFeeInvoiceYuan != null
      ? Number(params.platformFeeInvoiceYuan)
      : centsToYuan(explicitPlatFeeCents);

  const totalDocumentedCostYuan = Number(
    (purchaseInvoiceYuan + freightInvoiceYuan + platformFeeYuan).toFixed(2)
  );
  const documentedProfitYuan = Number((netSalesYuan - totalDocumentedCostYuan).toFixed(2));
  const documentedMarginRate = netSalesYuan > 0 ? documentedProfitYuan / netSalesYuan : 0;
  const freightPerOrder = orderCount > 0 ? Number((freightInvoiceYuan / orderCount).toFixed(2)) : 0;

  const alerts = [];
  let freightStatus = 'PASS';

  if (orderCount > 0 && freightInvoiceYuan > 0) {
    if (freightPerOrder > maxFreightPerOrder) {
      freightStatus = 'HIGH_RISK_CROSS_BILLING';
      alerts.push({
        level: 'HIGH',
        code: 'FREIGHT_PER_ORDER_TOO_HIGH',
        message: `单均运费 ¥${freightPerOrder.toFixed(2)}/单 超出合理上限（¥${maxFreightPerOrder.toFixed(2)}/单）。请排查是否误将其他店铺/定期定额大店的快递发票串开到本主体抬头下。`
      });
    } else if (freightPerOrder < minFreightPerOrder && shippedOrders > orderCount * 0.5) {
      freightStatus = 'UNDER_DOCUMENTED';
      alerts.push({
        level: 'INFO',
        code: 'FREIGHT_INVOICE_LOW',
        message: `单均运费仅 ¥${freightPerOrder.toFixed(2)}/单（共 ${shippedOrders} 笔含物流记录）。建议在顺丰/京东/通达系小程序按月补开电子普通发票作为合法成本凭证。`
      });
    }
  } else if (shippedOrders > 0 && freightInvoiceYuan === 0) {
    freightStatus = 'MISSING_INVOICE';
    alerts.push({
      level: 'WARN',
      code: 'FREIGHT_INVOICE_ZERO',
      message: `检测到 ${shippedOrders} 笔实物物流发运订单，但当前录入运费发票为 ¥0.00，建议及时归集月度物流电子普通发票。`
    });
  }

  let marginStatus = 'PASS';
  if (netSalesYuan > 0 && documentedProfitYuan < 0) {
    marginStatus = 'INVERTED_LOSS';
    alerts.push({
      level: 'HIGH',
      code: 'REVENUE_COST_INVERSION',
      message: `进销成本合计（¥${totalDocumentedCostYuan.toFixed(2)}）大于净销售额（¥${netSalesYuan.toFixed(2)}），毛利率为 ${(documentedMarginRate * 100).toFixed(2)}%。若无真实期末压货库存或清仓证明，易触发进销倒挂风控预警。`
    });
  } else if (netSalesYuan > 0 && documentedMarginRate > 0.35 && purchaseInvoiceYuan === 0) {
    marginStatus = 'MISSING_PURCHASE_INVOICE';
    alerts.push({
      level: 'WARN',
      code: 'PURCHASE_INVOICE_ZERO',
      message: '当前录入采购进货发票为 ¥0.00，查账征收下若缺乏上游进货普通发票或结算凭证，账面虚高利润将面临高额个税负担。'
    });
  }

  // Per-shop breakdown to help multi-shop sellers keep entities cleanly separated
  const shopMap = new Map();
  for (const o of completedOrders) {
    let s = shopMap.get(o.shopName);
    if (!s) {
      s = { shopName: o.shopName, orderCount: 0, shippedCount: 0, netCents: 0 };
      shopMap.set(o.shopName, s);
    }
    s.orderCount += 1;
    if (o.waybillNo || o.expressName) s.shippedCount += 1;
    s.netCents += o.netCents;
  }

  const shopBreakdown = Array.from(shopMap.values())
    .sort((a, b) => b.netCents - a.netCents)
    .map((s) => ({
      shopName: s.shopName,
      orderCount: s.orderCount,
      shippedCount: s.shippedCount,
      netSales: centsToYuan(s.netCents),
      revenueSharePercent:
        netSalesCents > 0 ? Number(((s.netCents / netSalesCents) * 100).toFixed(2)) : 0
    }));

  if (shopBreakdown.length > 1) {
    alerts.push({
      level: 'INFO',
      code: 'MULTI_SHOP_DETECTED',
      message: `当前表格包含 ${shopBreakdown.length} 个店铺账号（${shopBreakdown.map((s) => s.shopName).join('、')}）。请确认各店是否归属同一纳税主体；不同营业执照主体严禁混用同一张进货票或快递票。`
    });
  }

  return {
    orderCount,
    shippedOrders,
    netSalesYuan,
    purchaseInvoiceYuan,
    freightInvoiceYuan,
    platformFeeYuan,
    totalDocumentedCostYuan,
    documentedProfitYuan,
    documentedMarginPercent: Number((documentedMarginRate * 100).toFixed(2)),
    freightPerOrder,
    normalFreightRange: [minFreightPerOrder, maxFreightPerOrder],
    freightStatus,
    marginStatus,
    alerts,
    shopBreakdown
  };
}

/**
 * Full End-to-End Pipeline: Run all 4 deterministic modules on parsed orders.
 */
export function analyzeEcommerceTax(parsedCsv, config = {}) {
  const {
    shopFilter = null, // string[] or null
    taxYear = null,
    cutoffDate = null, // 'YYYY-MM-DD' (last day as unregistered natural person)
    vatRate = 0.01,
    surtaxRegion = 'county', // 'urban' (6%) | 'county' (5%) | 'rural' (3%)
    paidVatQuarters = [],
    platformReportedQuarters = null,
    previousOtherIncomeResidual = 0,
    costRate = 0.90,
    explicitCostYuan = null,
    alreadyPrepaidTaxYuan = 0,
    annualWageGross = 0,
    annualSocialInsurance = 0,
    annualSpecialAdditional = 0,
    purchaseInvoiceYuan = 0,
    freightInvoiceYuan = 0,
    minFreightPerOrder = 3.5,
    maxFreightPerOrder = 15.0
  } = config;

  const surtaxRate = SURTAX_RATES[surtaxRegion] ?? SURTAX_RATES.county;

  let completed = parsedCsv.orders.filter((o) => o.isCompleted);
  if (Array.isArray(shopFilter) && shopFilter.length > 0) {
    const allowed = new Set(shopFilter.map((s) => s.trim()));
    completed = completed.filter((o) => allowed.has(o.shopName));
  }

  // Determine primary tax year
  let resolvedYear = taxYear;
  if (!resolvedYear) {
    const yearCounts = new Map();
    for (const o of completed) {
      const y = o.confirmTime.year;
      yearCounts.set(y, (yearCounts.get(y) || 0) + 1);
    }
    resolvedYear =
      Array.from(yearCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ||
      new Date().getFullYear();
  }

  const yearCompleted = completed.filter((o) => o.confirmTime.year === resolvedYear);

  // Dual-caliber quarterly comparison (confirm_time vs order_time)
  const allValidForOrderTime = parsedCsv.orders.filter((o) => {
    if (Array.isArray(shopFilter) && shopFilter.length > 0 && !shopFilter.includes(o.shopName)) {
      return false;
    }
    return o.isCompleted && o.orderTime && o.orderTime.year === resolvedYear;
  });

  const quarterlyDualCaliber = [1, 2, 3, 4].map((qNum) => {
    const qKey = `${resolvedYear}-Q${qNum}`;
    const confOrders = yearCompleted.filter((o) => o.confirmTime.quarter === qKey);
    const ordOrders = allValidForOrderTime.filter((o) => o.orderTime.quarter === qKey);
    const confNetCents = confOrders.reduce((s, o) => s + o.netCents, 0);
    const ordNetCents = ordOrders.reduce((s, o) => s + o.netCents, 0);
    return {
      quarter: qKey,
      confirmOrderCount: confOrders.length,
      confirmNetSales: centsToYuan(confNetCents),
      orderTimeCount: ordOrders.length,
      orderTimeNetSales: centsToYuan(ordNetCents),
      caliberDiffYuan: centsToYuan(confNetCents - ordNetCents)
    };
  });

  // Split by cutoffDate (inclusive for Natural Person stage, strictly after for Sole Proprietor stage)
  const preCutoffOrders = cutoffDate
    ? yearCompleted.filter((o) => o.confirmTime.isoDate <= cutoffDate)
    : yearCompleted;
  const postCutoffOrders = cutoffDate
    ? yearCompleted.filter((o) => o.confirmTime.isoDate > cutoffDate)
    : [];

  // Module 2: VAT comparisons
  const preCutoffDailyVat = computeDailyNaturalPersonVat(preCutoffOrders, {
    vatRate,
    surtaxRate,
    paidVatQuarters
  });
  const postCutoffQuarterlyVat = computeQuarterlySoleProprietorVat(postCutoffOrders, {
    vatRate,
    surtaxRate
  });

  // Counterfactual 1: What if post-cutoff orders were ALSO taxed as an unlicensed natural person?
  const postCutoffIfUnlicensedVat = computeDailyNaturalPersonVat(postCutoffOrders, {
    vatRate,
    surtaxRate
  });
  // Counterfactual 2: What if ALL year orders were under a licensed Sole Proprietorship from Jan 1?
  const fullYearIfUnlicensedVat = computeDailyNaturalPersonVat(yearCompleted, {
    vatRate,
    surtaxRate
  });
  const fullYearIfLicensedVat = computeQuarterlySoleProprietorVat(yearCompleted, {
    vatRate,
    surtaxRate
  });

  const vatSavedSinceCutoff = Number(
    Math.max(0, postCutoffIfUnlicensedVat.totalVatAndSurtax - postCutoffQuarterlyVat.totalVatAndSurtax).toFixed(2)
  );
  const vatWouldSaveIfLicensedFullYear = Number(
    Math.max(0, fullYearIfUnlicensedVat.totalVatAndSurtax - fullYearIfLicensedVat.totalVatAndSurtax).toFixed(2)
  );

  // Also compare IIT half-reduction benefit (Natural Person no 50% cut vs Sole Proprietor 50% cut)
  const fullYearNetCents = yearCompleted.reduce((s, o) => s + o.netCents, 0);
  const fullYearEstProfitYuan = centsToYuan(Math.round(fullYearNetCents * (1 - costRate)));

  // Module 3A: Operating Form A/B anti-double-counting
  const operatingReconciliation = reconcileOperatingFiling(preCutoffOrders, {
    taxYear: resolvedYear,
    cutoffDate,
    platformReportedQuarters,
    previousOtherIncomeResidual,
    costRate,
    explicitCostYuan,
    alreadyPrepaidTaxYuan,
    deductionUsedOnComprehensiveSide: annualWageGross >= 60000
  });

  // Module 3B: 60,000 CNY basic deduction optimizer
  const profitForOptimizer =
    operatingReconciliation.operatingProfit > 0
      ? operatingReconciliation.operatingProfit
      : fullYearEstProfitYuan;

  const deductionOptimizerNaturalPerson = optimizeBasicDeduction({
    annualWageGross,
    annualSocialInsurance,
    annualSpecialAdditional,
    operatingProfit: profitForOptimizer,
    soleProprietorHalfReduction: false
  });

  const deductionOptimizerSoleProprietor = optimizeBasicDeduction({
    annualWageGross,
    annualSocialInsurance,
    annualSpecialAdditional,
    operatingProfit: profitForOptimizer,
    soleProprietorHalfReduction: true
  });

  // Module 4: Invoice compliance audit
  const invoiceAudit = auditInvoiceCompliance(yearCompleted, {
    purchaseInvoiceYuan:
      purchaseInvoiceYuan > 0
        ? purchaseInvoiceYuan
        : Number((centsToYuan(fullYearNetCents) * costRate * 0.92).toFixed(2)),
    freightInvoiceYuan:
      freightInvoiceYuan > 0 ? freightInvoiceYuan : Number((yearCompleted.length * 6.2).toFixed(2)),
    minFreightPerOrder,
    maxFreightPerOrder
  });
  invoiceAudit.usedEstimatedInvoices = purchaseInvoiceYuan === 0 && freightInvoiceYuan === 0;

  return {
    meta: {
      taxYear: resolvedYear,
      cutoffDate: cutoffDate || null,
      vatRate,
      surtaxRegion,
      surtaxRate,
      naturalPersonVatDeadline: `${resolvedYear + 1}-06-30`,
      totalParsedRows: parsedCsv.totalRowsParsed,
      yearCompletedOrders: yearCompleted.length,
      excludedRows: parsedCsv.excludedCount
    },
    splitSummary: {
      preCutoff: {
        stageLabel: '亮照前 · 未登记自然人阶段',
        dateRange: cutoffDate ? `${resolvedYear}-01-01 ~ ${cutoffDate}` : `${resolvedYear} 全年`,
        orderCount: preCutoffOrders.length,
        grossSales: centsToYuan(preCutoffOrders.reduce((s, o) => s + o.grossCents, 0)),
        refundAmount: centsToYuan(preCutoffOrders.reduce((s, o) => s + o.refundCents, 0)),
        netSales: centsToYuan(preCutoffOrders.reduce((s, o) => s + o.netCents, 0))
      },
      postCutoff: {
        stageLabel: '亮照后 · 新个体工商户阶段',
        dateRange: cutoffDate ? `${cutoffDate} 次日起 ~ ${resolvedYear}-12-31` : '未设置换照分界日',
        orderCount: postCutoffOrders.length,
        grossSales: centsToYuan(postCutoffOrders.reduce((s, o) => s + o.grossCents, 0)),
        refundAmount: centsToYuan(postCutoffOrders.reduce((s, o) => s + o.refundCents, 0)),
        netSales: centsToYuan(postCutoffOrders.reduce((s, o) => s + o.netCents, 0))
      }
    },
    quarterlyDualCaliber,
    vatComparison: {
      preCutoffNaturalPerson: preCutoffDailyVat,
      postCutoffSoleProprietor: postCutoffQuarterlyVat,
      postCutoffIfUnlicensed: {
        taxableDays: postCutoffIfUnlicensedVat.taxableDays,
        totalVatAndSurtax: postCutoffIfUnlicensedVat.totalVatAndSurtax
      },
      fullYearCounterfactual: {
        ifUnlicensedAllYearVat: fullYearIfUnlicensedVat.totalVatAndSurtax,
        ifLicensedAllYearVat: fullYearIfLicensedVat.totalVatAndSurtax,
        vatSavedSinceCutoff,
        vatWouldSaveIfLicensedFullYear
      }
    },
    operatingReconciliation,
    deductionOptimization: {
      asNaturalPerson: deductionOptimizerNaturalPerson,
      asSoleProprietor: deductionOptimizerSoleProprietor,
      iitHalfReductionSavings: Number(
        Math.max(
          0,
          Math.min(
            deductionOptimizerNaturalPerson.planComprehensiveSide.totalCombinedTax,
            deductionOptimizerNaturalPerson.planOperatingSide.totalCombinedTax
          ) -
            Math.min(
              deductionOptimizerSoleProprietor.planComprehensiveSide.totalCombinedTax,
              deductionOptimizerSoleProprietor.planOperatingSide.totalCombinedTax
            )
        ).toFixed(2)
      )
    },
    invoiceAudit,
    _completedOrders: yearCompleted
  };
}
