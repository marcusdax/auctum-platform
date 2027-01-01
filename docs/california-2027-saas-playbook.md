# AUCTUM.COFFEE — California 2027 SaaS Regulatory & Commercial Playbook

> **Governance Notice:** Prepared for AUCTUM commercial, engineering, and finance leaders. Final tax filing positions, affiliate nexus determinations, and contract clauses must be reviewed and signed off by licensed California SALT tax counsel / CPA before activating paid billing at **M4 (April 1, 2027)**.

---

## 1. Executive Summary & 2027 Timing Convergence

Three regulatory and commercial milestones converge for **AUCTUM.COFFEE** in California during 2027:

1. **January 1, 2027 — California SB 122 (Stats. 2026, Ch. 23) & CDTFA Emergency Regulations Take Effect:**
   - California expands "tangible personal property" to cover **digital products** (prewritten computer software transferred on tangible storage media, transferred electronically, or accessed remotely — including **SaaS and AI-enabled software**).
   - OAL approved CDTFA's emergency package on **December 10, 2026**, adopting new Regulations `1502.2`, `1600`, `1600.1`, `1600.2`, and `1600.3` and amending `1502`, `1507`, `1699.6`, and `1802`.
   - **Volatility Warning:** Emergency regulations expire **January 2, 2029** unless readopted or superseded by permanent rulemaking. AUCTUM's deterministic rule engine ([`packages/domain/src/caTax2027.ts`](../packages/domain/src/caTax2027.ts)) versions every quote with `formulaVersion: "ca-sb122-emergency-2027.1"` so permanent rulemaking updates can be deployed without rewriting historical ledgers.
2. **April 1, 2027 — M4 Billing Launch Coincides with California Coffee-Hub District Tax Hikes:**
   - AUCTUM activates paid subscriptions on **April 1, 2027 (M4)** (`DOOR06_BILLING_START` in `src/lib/plans.ts`).
   - On the same day, voter-approved California district tax increases raise combined rates across California's highest-density specialty coffee markets: **City of Los Angeles (10.75%)**, **San Francisco (9.625%)**, and **+0.50%** across **Alameda (Oakland/Berkeley), Contra Costa, San Mateo, Santa Clara, and San Diego counties** (on top of the 7.25% statewide base rate; statewide combined rates span 7.25%–11.75%).
3. **2027 Non-Tax SaaS Compliance Convergence:**
   - **California Automatic Renewal Law (ARL — AB 2863, Bus. & Prof. Code §§ 17600–17606):** Separate affirmative renewal consent, 3-year+ proof retention, 7–30 day fee/tax-change notices, 15–45 day annual renewal notices, and unobstructed 1-click online cancellation.
   - **CPPA CCPA/CPRA 2027 Regulations:** Preexisting high-risk processing privacy risk assessments due **December 31, 2027** (CPPA submissions April 1, 2028); cybersecurity audit periods begin **January 1, 2027** for top-tier covered businesses.
   - **California AI Transparency Act (SB 942 / AB 853):** Hosting platform provenance display rules effective **January 1, 2027**.

---

## 2. California SB 122 Operational Playbook

### 2.1 Nexus vs. Taxability Decoupling

Never conflate **nexus** with **taxability**:

- **Physical Presence Nexus:** Any California office, employee, W-2/1099 field rep, inventory, trade-show booth, or potentially compensated California referral affiliates (`partner_referrals`) creates immediate nexus requiring CDTFA seller's permit registration on Day 1 of M4 billing.
- **Economic Nexus (AB 147 / RTC § 6203):** Remote out-of-state sellers cross nexus upon exceeding **$500,000** in California gross receipts (current or prior calendar year; no transaction-count safe harbor).
- **Merchant-of-Record Firewall (`Legal.tsx` §3):** Coffee GMV processed between buyers and roasters/shops via **Stripe Connect direct charges** belongs to each connected seller as Merchant of Record — not AUCTUM. Keep AUCTUM's SaaS and platform-fee receipts strictly isolated from third-party seller coffee GMV in [`ca_nexus_and_threshold_ledger`](../supabase/migrations/20261243000000_ca_2027_compliance_ledgers.sql).

### 2.2 Billing-Address-First Sourcing Hierarchy (CDTFA Reg. 1600)

For remotely accessed SaaS, CDTFA Reg. `1600` mandates a strict sourcing waterfall:
1. **Billing address** (enforced via `billing_address_collection: "required"` in `supabase/functions/create-checkout-session/index.ts`)
2. **Shipping or delivery address**
3. **Payment-instrument mailing address**
4. **Mailing address**
5. If none reveal a California address, the transaction is sourced **outside California**.

**Out-of-State Use Safe Harbor:** Sellers are relieved of California collection upon receiving a purchaser certificate certifying the digital product is purchased solely for use outside California or in interstate/foreign commerce. Sellers may rely on the current transaction's out-of-state address without auditing historical records; subsequent use in California creates a purchaser use tax obligation.

### 2.3 Product Scope & Unbundling Architecture

| AUCTUM SKU / Line Item | SB 122 Treatment | Commercial Structuring Action |
| :--- | :--- | :--- |
| `farmer_free`, `consumer_free`, Collector Desk | **Exempt ($0)** | No tax; $0 contribution to $500k nexus numerator. |
| `cupper_pro` ($19/mo) | **Mixed Bundle Risk** | Unbundle physical coffee sample packages (exempt CA food for home consumption, RTC § 6359) from SaaS features on invoice, or obtain CPA sign-off on tax-inclusive allocation. Apply full AB 2863 ARL flow. |
| `roaster_pro` ($79), `roaster_business` ($199), `roaster_scale` ($399), `roaster_founding` ($99.50) | **Taxable Prewritten SaaS** | Tax-exclusive pass-through. Accept Blanket MPU certificates (Reg. 1600.2) for multi-facility roasters with non-CA users. |
| `shop_pro` ($69/loc), `shop_business` ($179/loc), `shop_scale` ($349/loc), `shop_founding` ($89.50/loc) | **Taxable Prewritten SaaS** | Tax-exclusive pass-through. Multi-state cafe groups (`shop_scale`) use exact location-count MPU ratio (`caLocations / totalLocations`). |
| `steward_exporter` ($499/mo + 1.25–2.0% trade fee) | **Origin / Safe Harbor + Separate Trade Fee** | Collect Out-of-State Use Safe Harbor certificate for origin/foreign export houses. Invoice `tradeFeePct` on a separate non-software trade-facilitation line item. |
| `steward_import_house` ($1,499/mo + 1.25–2.0% trade fee) | **Taxable SaaS + MPU + Separate Trade Fee** | Include MSA Tax-Gross-Up Clause; accept Blanket MPU certificates for US/EU multi-office teams; separate onboarding and trade-facilitation fees. |
| `steward_masternex_enterprise` ($2,000/mo+) & Sovereign Enclave | **4-SKU Unbundled Structure** | Separately state: (1) Core Desk SaaS (taxable, MPU-eligible), (2) Dedicated Enclave Infrastructure (exempt digital infrastructure), (3) Custom WORM/ERP/TRACES-NT Engineering (exempt Reg. 1502.2 custom software), and (4) Optional Human Support/Onboarding (exempt Reg. 1502/1600). |

### 2.4 Multi-Point-Use (Reg. 1600.2) & $5M Mandatory Direct-Pay (Reg. 1600.1)

- **Blanket MPU Certificates (Reg. 1600.2):** Multi-state enterprise accounts submit a Blanket MPU Certificate stored in `public.tax_exemption_certificates` (`certificate_type = 'mpu_blanket'`). Applies across all purchases while allocation percentages do not materially change.
- **$5,000,000 Single-Purchaser Direct-Pay Shift (Reg. 1600.1):** Measured per **single legal entity** (never combined across affiliated entities). When AUCTUM's annual taxable digital-product sales to one purchaser exceed **$5,000,000** (current calendar year in 2027; current or prior year in 2028–2031; CPI-indexed beginning Oct 1, 2031), seller collection shifts to the purchaser starting on the **entire threshold-crossing transaction**. `evaluateDirectPayThreshold()` blocks invoice release (`CA_DIRECT_PAY_CERT_REQUIRED`) until a Use Tax Direct Payment Exemption Certificate or CDTFA waiver is recorded.

### 2.5 Multi-Year Contract Straddle Rule (Reg. 1600)

CDTFA focuses on **when the purchaser obtains the right to access software**:
- Fixed multi-year contracts accepted and granting software access **prior to January 1, 2027** may remain outside SB 122 for their initial non-renewed term.
- Renewals, seat expansions, or any access granted **on or after January 1, 2027** (including all M4 April 1, 2027 activations) are subject to California SB 122.

---

## 3. Multi-State SaaS Taxability & Expansion Context (2027)

| State | 2027 SaaS Status | Economic Nexus Threshold | Sourcing Rule | AUCTUM Expansion Readiness |
| :--- | :--- | :--- | :--- | :--- |
| **California** | **Taxable (Jan 1, 2027, SB 122)** | $500,000 (no txn count) | Billing-address-first (Reg. 1600) + MPU (Reg. 1600.2) | Compliance-gated via M4 Stripe Tax + `caTax2027.ts` |
| **Colorado** | **Taxable (Jan 1, 2027)** | $100,000 (no txn count) | Destination + home-rule city complexity | High admin overhead; monitor Denver/Boulder specialty roasters |
| **Washington** | **Taxable (expanded Oct 1, 2025)** | $100,000 (no txn count) | Destination / user location | Critical coffee hub (Seattle); register promptly upon nexus |
| **New York** | **Taxable (full)** | $500,000 **and** 100 txns | Where software is **used / directed** (not billing-only) | Requires user-location / MPU capture before crossing threshold |
| **Texas** | **Exempt from Jan 11, 2027 (Comptroller amendment removes hosted software from taxable data processing; confirm with CPA)** | $500,000 (no txn count) | Benefit / location of use | Verify exemption treatment with Texas CPA (prior 80% data-processing rule superseded Jan 11, 2027) |
| **Oregon** | **No statewide sales tax** | N/A | N/A | Revenue-ready today (Portland specialty coffee hub) |

---

## 4. Contract & MSA Clause Library (For Counsel Review)

### 4.1 Tax-Gross-Up & Unbundled Invoicing Clause (Enterprise MSA / Door 06)
> **Fees and Taxes.** All subscription, infrastructure, custom engineering, and trade-facilitation fees are stated exclusive of applicable sales, use, value-added, district, and similar transaction taxes. Customer is responsible for all applicable taxes assessed on taxable digital-product line items based on Customer's billing address or valid Multiple Points of Use (MPU) allocation certificate. Where Customer provides a timely, valid exemption certificate, Blanket MPU Certificate (CDTFA Reg. 1600.2), Out-of-State Use Safe Harbor Certificate, or California Use Tax Direct Payment Exemption Certificate (CDTFA Reg. 1600.1), AUCTUM will exclude or apportion tax accordingly from the effective date of receipt. If any taxing authority later assesses tax because an exemption certificate or allocation percentage was inaccurate or revoked, Customer shall reimburse AUCTUM for the assessed tax and statutory interest.

### 4.2 Unbundled Enterprise SOW Schedule (Door 06 Enterprise / Enclave)
Always state four distinct line items on SOWs and Stripe invoices:
1. `AUCTUM Core Desk SaaS Subscription` — Taxable prewritten SaaS (MPU-eligible)
2. `Dedicated Enclave Cloud Infrastructure` — Separately stated digital infrastructure (SB 122 exclusion)
3. `Custom ERP / TRACES-NT Integration Engineering` — Separately stated custom software prepared to single-customer order (CDTFA Reg. 1502.2)
4. `Implementation, Training & Advisory Support` — Separately stated optional human services (CDTFA Reg. 1502 / 1600)

---

## 5. Customer-Retention Communication Playbook (AB 2863 Compliant)

All tax-driven or fee changes to California customers must be dispatched **7–30 days prior to taking effect** (AB 2863 window) and include a direct link to unobstructed online cancellation (`Account -> Manage Billing`).

### 5.1 SMB Roasters & Cafes (`roaster_*`, `shop_*`)
- **Subject:** Notice of California SaaS Sales Tax Collection Starting [Effective Date]
- **Message:** Starting [Effective Date], California Senate Bill 122 requires software providers with California sales tax collection obligations to collect state and local district sales tax on SaaS subscriptions based on your billing address. Your AUCTUM base plan price is unchanged; applicable California sales tax will appear as a separate line item on invoices issued on or after [Effective Date]. Multi-state roasters and cafe groups with locations outside California can reduce tax to your California-only share by submitting a Blanket Multiple Points of Use (MPU) certificate in Billing Settings. You can review or cancel your subscription online at any time under Account -> Manage Billing.

### 5.2 Enterprise & Door 06 Importers (`steward_*`)
- **Subject:** California SB 122 Tax Documentation Request — MPU, Safe Harbor & Direct-Pay Options
- **Message:** Ahead of California SB 122 billing on [Effective Date], AUCTUM separates software access from dedicated enclave infrastructure, custom integration engineering, support, and trade-facilitation fees so only taxable software is assessed. If your team accesses AUCTUM from offices outside California (or exclusively outside California), submit a Blanket MPU Certificate (CDTFA Reg. 1600.2) or Out-of-State Use Safe Harbor Certificate at least 10 days before your next invoice date.

### 5.3 Consumer Subscribers (`cupper_pro` — $19/mo)
- **Subject:** Update on Your Cupper Pro Subscription Terms & Billing Transparency
- **Message:** Your Cupper Pro plan renews monthly at the disclosed rate until canceled. Any applicable California tax applies solely to the software portion of your membership, never to exempt coffee samples where unbundled. You can cancel online in one step with no delay under Account -> Manage Billing.

---

## 6. Regulatory Monitoring & Action Calendar (2027–2029)

| Date | Milestone | Owner | Required Action |
| :--- | :--- | :--- | :--- |
| **Jan 1, 2027** | CA SB 122 & CDTFA Emergency Regs operative; CO SaaS tax operative; CA AB 853 hosting provenance operative; CPPA top-tier Cyber Audit period opens | Tax Counsel / Engineering | Confirm physical/affiliate nexus status; verify `ca_nexus_and_threshold_ledger` and AI provenance tags. |
| **Mar 1, 2027** | 30-day pre-M4 Release Gate audit | Platform Admin / CPA | Sign off `us_ca_sb122_salt`, `us_ca_arl_ab2863`, and `us_ca_cppa_2027` attestations; decide `STRIPE_TAX_ENABLED` flip; dispatch 7–30 day notices. |
| **Apr 1, 2027** | **M4 Billing Activation** + LA (10.75%), SF (9.625%), and Bay Area / San Diego (+0.50%) district rate hikes | Finance / Engineering | Verify live Stripe Checkout billing-address capture, ARL consent logging, and district tax calculation. |
| **Dec 31, 2027** | CPPA deadline to complete privacy risk assessments for preexisting high-risk processing | Privacy / Legal | Deliver AUCTUM Service Provider CCPA 2027 Cooperation Pack to enterprise California customers. |
| **Apr 1, 2028** | Initial CPPA risk assessment & top-tier cybersecurity audit certifications due; Reg. 1600.1 $5M test adds prior-year lookback | Privacy / Finance | Enable prior-year lookback in `evaluateDirectPayThreshold(calendarYear: 2028)`. |
| **Jan 2, 2029** | CDTFA SB 122 Emergency Regulations sunset (2-year statutory window) | Tax Counsel / Engineering | Review CDTFA readoption or permanent regulations; bump `CA_SB122_FORMULA_VERSION`. |

---

## 7. Research Grounding (`literature-search-arxiv`)

This playbook incorporates empirical and architectural insights from peer-reviewed preprints retrieved via `literature-search-arxiv` (review arXiv API Terms of Use at https://info.arxiv.org/help/api/index.html and individual paper licenses before reuse):
- *Guardrailed Elasticity Pricing: A Churn-Aware Forecasting Playbook for Subscription Strategy* — https://arxiv.org/pdf/2512.20932v2
- *Automated Analysis of Pricings in SaaS-based Information Systems* — https://arxiv.org/pdf/2503.21444v1
- *Pricing4SaaS: Towards a pricing model to drive the operation of SaaS* — https://arxiv.org/pdf/2404.00311v1
- *From Regulation to Implementation: A Critical Evaluation of LLM-Assisted Regulatory Compliance in Industry* — https://arxiv.org/pdf/2608.21317v2
- *Transparent Where It Matters Most: Combining Interpretable and Black-Box AI for High-Stakes Decisions* — https://arxiv.org/pdf/2612.07865v1
- *When the Algorithm Becomes the Brand Crisis: A Sociotechnical Theory of Distributed Responsibility and Accountable Transparency* — https://arxiv.org/pdf/2609.00510v1
