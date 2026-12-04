# xianyu-tax-skill

**English** | [简体中文](./README.zh-CN.md)

Zero-dependency, 100% offline **2026 China Individual Online Shop & Sole Proprietor Tax Calculator, CLI, Single-File Web Workbench, and AI Agent Skill** for domestic e-commerce sellers (Xianyu / Goofish Pro / Taobao Qianniu / Pinduoduo / Douyin E-commerce).

Import raw platform order CSV exports (UTF-8 or Windows GBK/GB18030) to deterministically split **unlicensed natural-person stages vs. newly registered sole proprietorships (`个体工商户`)**, filter out exempt days under China's **2026 VAT Law `1,000 CNY` daily threshold**, prevent Individual Income Tax Form A/B (`其他经营所得`) double-counting, optimize the annual `60,000 CNY` basic deduction across salary and shop income, and audit purchase/freight invoices.

---

## Why This Exists

With the enforcement of China's **Internet Platform Tax Information Reporting Rules** (*State Council Decree No. 810* & *STA Announcement [2025] No. 15*) and the **PRC Value-Added Tax Law** (effective January 1, 2026), individual online sellers on Xianyu, Taobao, and Douyin face four concrete calculation traps that generic accounting prompts fail to handle deterministically:

1. **Mid-Year Entity Transition (`Natural Person -> Sole Proprietor`)**:
   Platforms report quarterly revenue to tax authorities strictly by **buyer confirmation / settlement timestamp (`confirm_time`)**, not order creation time (`order_time`). Splitting mid-quarter transitions on the wrong timestamp produces mismatches against pre-filled tax bureau records.
2. **2026 VAT Law `1,000 CNY` Daily Threshold vs. `300,000 CNY` Quarterly Exemption**:
   Under *MOF & STA Announcement [2026] No. 10*, unregistered natural persons selling goods are taxed per occurrence (aggregated by calendar day) with a **tax-exclusive daily threshold of `1,000 CNY`** (days below `¥1,000.00` tax-exclusive—including marginal days between `¥1,000.00` and `¥1,009.99` tax-inclusive at the 1% VAT rate—are 100% exempt, and taxable days enjoy a statutory interest-free filing window until **June 30 of the following year** under Art. 44 of the *VAT Implementation Regulations*). Once registered as a Sole Proprietor, small-scale taxpayers enjoy a **`300,000 CNY` quarterly VAT exemption**.
3. **IIT Form A/B (`其他经营所得`) Carry-Over Double-Counting & `60,000 CNY` Deduction Split**:
   When platforms sync Q1–Q3 sales into `平台销售货物收入`, the official Individual Income Tax App still carries forward previous manual entries in `其他收入`, causing sellers to accidentally pay tax twice on earlier quarters if left uncleared. Meanwhile, part-time sellers with day-job salaries need exact multi-bracket math to decide whether claiming the annual `60,000 CNY` basic deduction on **Comprehensive Income (Salary)** or **Operating Income (Shop)** yields lower combined tax.
4. **Cross-Entity Freight & Purchase Invoice Distortion**:
   Accidentally billing courier or purchase invoices from a lump-sum (`定期定额`) store to a book-audited (`查账征收`) store inflates `freight invoice ÷ net order count` or creates negative gross margins that trigger tax risk alerts.

---

## Core Capabilities

- **Adaptive Multi-Platform CSV/TSV Parser (`src/csv-parser.mjs`)**: Auto-detects UTF-8, UTF-8-BOM, and Windows `GB18030/GBK` byte streams; strips Excel `="123"` / `\t` anti-scientific wrappers; maps headers from Xianyu, Goofish Pro, Taobao/Qianniu, Pinduoduo, and Douyin; filters out unconfirmed, cancelled, and fully refunded orders.
- **2026 VAT Daily Threshold & Counterfactual Engine (`src/tax-engine.mjs`)**: Computes cent-exact daily tax-exclusive revenue, isolates `< 1,000 CNY` exempt days (highlighting marginal tax-separation saves), applies 1% reduced VAT + half-rate local surtaxes (`6%` urban / `5%` county / `3%` rural), and quantifies exact VAT saved after registering a business license.
- **Form A/B Reconciler & `60,000 CNY` Optimizer**: Computes the exact unsynced tail revenue for `其他收入`, flags residual double-counting risks, and compares 7-bracket Comprehensive IIT against 5-bracket Operating IIT (with/without the 50% Sole Proprietor IIT reduction under *Announcement [2023] No. 12*).
- **Invoice Compliance Self-Auditor**: Validates `Freight Invoice ÷ Completed Orders` and revenue-to-cost gross margins across single or multiple shop accounts.
- **Single-File Offline Web Workbench (`web/index.html`)**: Open directly via `file://` in any browser—drag & drop CSVs locally, inspect daily ledgers, switch between Chinese and English UI, and export 3 UTF-8-BOM CSV audit working papers.

---

## Quick Start

### 1. Offline Browser Workbench (Zero Install)

Double-click `web/index.html` in any modern browser:
- Click **Load 2026 Synthetic Demo** (`体验仿真示例账本`) to explore a realistic mid-year license transition dataset immediately;
- Or drag and drop your exported platform `.csv` file to calculate and export 3 local CSV working papers.

### 2. Command-Line Interface (Node.js >= 18, Zero Dependencies)

```bash
git clone https://github.com/CHANPAJN/xianyu-tax-skill.git
cd xianyu-tax-skill

# Run built-in 2026 synthetic demo report
node cli/xianyu-tax.mjs demo

# Analyze an exported order CSV and export 3 UTF-8-BOM working paper CSVs
node cli/xianyu-tax.mjs analyze ./orders-2026.csv \
  --cutoff 2026-10-15 \
  --plat-income "16660.00,16776.00,18370.00" \
  --prev-other-residual 12500 \
  --cost-rate 0.90 \
  --wage 144000 \
  --social 21600 \
  --special 18000 \
  --purchase-inv 82800 \
  --freight-inv 238 \
  --export-dir ./working-papers

# Standalone 60,000 CNY basic deduction optimizer (Salary vs. Shop)
node cli/xianyu-tax.mjs optimize-deduction --profit 85000 --wage 150000 --social 24000 --special 12000 --sole-proprietor

# Standalone purchase & freight invoice compliance check
node cli/xianyu-tax.mjs check-invoices --orders 1200 --sales 260000 --purchase-inv 225000 --freight-inv 9600
```

### 3. Install as an AI Agent Skill (Opt-In Only)

Copy this repository into your preferred coding agent's `skills` directory so the agent invokes deterministic `--json` calculations instead of guessing tax math:

```bash
# Google Antigravity
cp -r ../xianyu-tax-skill ~/.gemini/config/skills/xianyu-tax-skill

# Claude Code
cp -r ../xianyu-tax-skill ~/.claude/skills/xianyu-tax-skill
```

---

## How It Works & Operational Transparency

- **Strict Zero-Network Architecture**: Neither the CLI nor `web/index.html` makes any external HTTP requests, loads remote fonts/CDNs, or collects telemetry. Financial CSVs never leave local memory.
- **Zero Third-Party Dependencies**: Built exclusively on Node.js standard built-ins (`node:fs`, `node:path`, `node:test`, `TextDecoder`). No `node_modules` supply-chain surface.
- **Integer-Cent Arithmetic**: All monetary inputs are converted to integer cents at parse time before aggregation and tax-separation rounding, preventing IEEE-754 floating-point drift.
- **Isomorphic Web Build**: `web/index.html` is generated deterministically from `src/` via `npm run build:web` and verified by automated unit tests to guarantee cent-for-cent parity between Web and CLI outputs.
- **Compliance Scope**: This project provides deterministic local accounting calculations based on publicly enacted Chinese tax regulations (listed in [`references/cn-tax-rules-2026.md`](./references/cn-tax-rules-2026.md)). It does not constitute formal legal or CPA advice; always verify final filings inside your local Electronic Tax Bureau (`电子税务局`) and Official IIT App (`个人所得税 App`).

---

## Verification & Testing

```bash
npm test
npm run build:web
```

## License

Licensed under the [MIT License](./LICENSE).
