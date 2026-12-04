---
name: xianyu-tax-skill
description: 2026 China individual online shop & sole proprietor deterministic tax calculator and compliance auditor (Xianyu / Goofish / Taobao / Pinduoduo / Douyin CSV). Use when the user asks about personal e-commerce tax filing, splitting orders before/after registering a business license, 2026 VAT Law 1,000 CNY daily threshold vs. 300,000 CNY quarterly exemption, Individual Income Tax Form A/B double-counting prevention, optimizing the 60,000 CNY basic deduction between salary and shop income, or auditing purchase/freight invoices.
---

# China Individual Shop & Sole Proprietor 2026 Tax Skill (`xianyu-tax-skill`)

Deterministic, zero-dependency local calculation engine for Chinese individual online sellers (闲鱼 / 闲管家 / 淘宝千牛 / 拼多多 / 抖店) navigating the **2026 PRC Value-Added Tax Law** and **Platform Quarterly Tax Reporting Rules (Announcement [2025] No. 15)**.

## Mandatory Agent Execution Rules

1. **Never rely on mental math or pre-2026 legacy thresholds**:
   - Do **NOT** hallucinate the legacy 500 CNY per-occurrence VAT threshold. Effective January 1, 2026 (`MOF & STA Announcement [2026] No. 10`), the daily per-occurrence VAT threshold for unregistered natural persons is **1,000 CNY (tax-exclusive)**.
   - Always run `cli/xianyu-tax.mjs` with `--json` to obtain cent-accurate numbers before presenting figures to the user.
2. **Use `confirm_time` (settlement / buyer confirmation time) as the statutory revenue timestamp**:
   - Under `STA Announcement [2025] No. 15`, domestic e-commerce platforms report quarterly seller net revenue based on **order confirmation/settlement time (`confirm_time`)**, not order placement time (`order_time`).
   - Only fall back to `--fallback-order-time` if the user's exported CSV lacks a confirmation timestamp column, and explicitly note the caliber difference.
3. **100% Local Privacy Boundary**:
   - Process all order CSVs locally via `cli/xianyu-tax.mjs`. Never upload user financial ledgers to external endpoints.
4. **Legal Reference Baseline**:
   - Read `references/cn-tax-rules-2026.md` whenever citing specific statutory filing windows, progressive IIT brackets, or invoice compliance rules.

---

## Deterministic CLI Commands

Resolve `<skill_root>` to the directory containing this `SKILL.md`. Requires Node.js `>= 18` (zero npm packages required).

### 1. Full Order CSV Analysis & Cutoff Split (`analyze`)

Splits completed orders into **Pre-License Natural Person Stage** (`<= cutoff`) and **Post-License Sole Proprietor Stage** (`> cutoff`), filters out daily `< 1,000 CNY` (tax-exclusive) exempt days, reconciles Operating IIT Form A/B fields, optimizes the `60,000 CNY` basic deduction, and audits freight/purchase invoices:

```bash
node "<skill_root>/cli/xianyu-tax.mjs" analyze "<path/to/orders.csv>" \
  --cutoff 2026-10-15 \
  --plat-income "16660.00,16776.00,18370.00" \
  --prev-other-residual 12500 \
  --cost-rate 0.90 \
  --surtax county \
  --wage 144000 \
  --social 21600 \
  --special 18000 \
  --purchase-inv 82800 \
  --freight-inv 238 \
  --export-dir "<output/working-papers>" \
  --json
```

Key flags:
- `--cutoff <YYYY-MM-DD>`: Last calendar day before registering the Sole Proprietorship (`个体工商户`) license. Omit to compare full-year unlicensed vs. full-year licensed scenarios.
- `--plat-income <Q1,Q2,Q3>`: Exact quarterly net revenue pre-filled by the platform in the Individual Income Tax App (`个人所得税 App -> 平台销售货物收入`). Omit to estimate from local `confirm_time` quarters.
- `--prev-other-residual <CNY>`: Previous period amount inherited in the manual `其他收入` input box on Form A, used to detect and quantify double-counting overpayment risk.
- `--paid-vat-quarters <2026-Q1,...>`: Deduct quarters whose natural-person VAT has already been settled.
- `--surtax <county|urban|rural>`: Half-rate local surtax multiplier on VAT (`county` = 5% for county/town, `urban` = 6% for city districts, `rural` = 3%).
- `--shop <shopA,shopB>`: Filter specific shop accounts from a multi-shop CSV export.
- `--export-dir <dir>`: Export 3 UTF-8-BOM CSV working papers (`01_税务精算汇总底稿.csv`, `02_按日1000元增值税筛查台账.csv`, `03_逐笔完结订单备查明细.csv`) plus a Markdown report.

### 2. Standalone 60,000 CNY Basic Deduction Optimizer (`optimize-deduction`)

When the user has no CSV handy and simply wants to know whether to claim the annual `60,000 CNY` basic deduction on their **day-job salary (`综合所得`)** or **online shop (`经营所得`)**:

```bash
node "<skill_root>/cli/xianyu-tax.mjs" optimize-deduction \
  --profit 85000 \
  --wage 150000 \
  --social 24000 \
  --special 12000 \
  --sole-proprietor \
  --json
```
*(Omit `--sole-proprietor` for unregistered natural person `其他经营所得`, which does not receive the 50% sole-proprietor IIT reduction.)*

### 3. Standalone Multi-Shop Invoice Self-Audit (`check-invoices`)

Checks `Freight Invoice Total ÷ Completed Net Orders` against normal logistics benchmarks and flags revenue-cost margin inversions caused by cross-entity misbilling:

```bash
node "<skill_root>/cli/xianyu-tax.mjs" check-invoices \
  --orders 1200 \
  --sales 260000 \
  --purchase-inv 225000 \
  --freight-inv 9600 \
  --json
```

---

## Four Core Pitfalls to Highlight in User Explanations

1. **Tax-Inclusive vs. Tax-Exclusive 1,000 CNY Daily Threshold**:
   At the 1% reduced VAT rate, a day with `¥1,006.00` in tax-inclusive net sales converts to `1006 / 1.01 = ¥996.04` tax-exclusive (`< ¥1,000.00`), making that entire day **100% exempt from VAT**. Always report `marginalExemptDays` when `> 0`.
2. **Statutory Filing Window for Natural Person Per-Occurrence VAT**:
   Under Article 44 of the *VAT Law Implementation Regulations*, natural-person per-occurrence VAT incurred during calendar year `Y` may be filed and settled anytime up to **`June 30 of Year Y+1`** with **zero late fees (`0` 滞纳金)** within that window.
3. **Form A Cumulative Roll-Forward & `其他收入` Cleanup**:
   `其他经营所得 (A表)` always starts from January (`YYYY-01`) on a cumulative basis. Once a platform syncs Q1–Q3 revenue into `平台销售货物收入`, the tax app still carries over last quarter's manual `其他收入` entry. Users **must clear old manual entries first** and enter *only* unsynced tail days (or `0.00`), then clear the manual box again during next year's Jan–Mar `B表` annual settlement after Q4 syncs.
4. **Never Mix Invoices Across Separate Tax Entities**:
   Do not bill purchase or courier invoices belonging to a high-volume lump-sum (`定期定额`) shop under a separate book-audited (`查账征收`) shop's tax ID; doing so distorts `freight per order` and triggers negative-margin tax alerts.
