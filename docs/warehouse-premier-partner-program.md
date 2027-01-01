# AUCTUM.COFFEE — Premier Storage Partner Program (Warehouse Opt-In & Fractional Group-Buy Playbook)

> **Governance Notice:** Commercial, operational, and California 2027 regulatory playbook for onboarding specialty coffee warehouses into the **AUCTUM Premier Storage Partner** network. All California affiliate-nexus, bailment, and Marketplace Facilitator determinations must be signed off by licensed California SALT counsel / CPA before activating Track 2 cash referral payouts.

---

## 1. Category Positioning: Why Warehouses Opt In

Specialty green-coffee warehouses (Oakland, San Francisco, Los Angeles/Long Beach, San Diego, Seattle, Portland, Houston, and New York/New Jersey) face two structural margin limits:
1. **Commoditized pallet storage** (\$3–\$6/bag/month) with low differentiation and minimal switching cost.
2. **Manual split-lot friction:** Micro-roasters, cafes, and community cupping circles want 5 kg–15 kg splits of high-scoring micro-lots, not full 69 kg jute/GrainPro bags. Splitting bags manually creates paperwork, broken provenance, and small-buyer accounts-receivable risk.

**The AUCTUM Premier Value Proposition:**
- **\$0 Software Cost to Opt In:** Warehouses receive the AUCTUM Premier Warehouse Desk (`demurrageGuard`, `shelfLife` moisture/water-activity log, consolidated split-release pick tickets, and automated FSMA 204 Transformation KDE exports).
- **Pre-Funded Fractional Group-Buy Revenue (Track 3):** Importers open Fractional Spot Pools on stored bags (`order_cycles`); micro-roasters and shops reserve shares until 100% of the bag is pre-funded via Stripe Connect direct charges. The warehouse receives **one consolidated pick-and-split ticket** with pre-generated **Ed25519 Scan-to-Story QR labels** and earns **\$10–\$25 per split share** (lifting per-bag revenue from \$4.50/mo passive storage to \$64.50–\$154.50/bag with zero bad debt).
- **Opt-In Vendor Subscription Incentives (Tracks 1 & 2):** Warehouses embed their unique AUCTUM referral code (`partners.kind = 'warehouse'`) on digital Warehouse Receipts (`WR#`), Delivery Orders (`DO#`), and storage statements, earning rewards when stored importers, roasters, and shops subscribe (while giving referred vendors **15% off Month 1**).
- **Retention Moat for Stored Clients:** Every AUCTUM.COFFEE feature—4-Ring Sovereign Shield, EUDR Art. 9 inheritance, `.alog` roast versioning, shop margin/QR tools, and consumer Scan-to-Story—rides directly on stored lots, turning the warehouse into an irreplaceable logistics partner.

---

## 2. Opt-In Incentive Tracks & California 2027 Compliance Guardrails

| Track | Incentive Structure | Qualification & Payout Base | California 2027 Regulatory Posture |
| :--- | :--- | :--- | :--- |
| **Track 1 · SaaS Credits & Directory Placement (Default CA Opt-In)** | 1 month of referred vendor's base SaaS plan (up to \$399/vendor, up to 12/yr) credited toward AUCTUM Enterprise Warehouse Analytics / WMS connectors + Priority Directory placement. | Qualifies on vendor's **2nd paid invoice**. Calculated strictly on **net base SaaS** (never on SB 122 sales tax). | **Lowest CA nexus friction** (non-cash credits + 100% of warehouse's own split-handling fees). Still document with SALT CPA. |
| **Track 2 · Cash Vendor Bounty & Premier Volume Rev-Share (Opt-In, Gated)** | 1 month base SaaS bounty (up to \$399 for Roaster/Shop; up to \$1,000 for Door 06 Steward Importers). At **13+ active retained tenants**, adds **10% net monthly SaaS rev-share** for 12 months. | Qualifies on **2nd paid invoice**; W-9 & 1099-NEC required; strictly net of discounts and SB 122 sales tax. | **Gated in California** by `CA_WAREHOUSE_AFFILIATE_NEXUS_REVIEW` until CPA signs off `us_ca_warehouse_affiliate_nexus` or AUCTUM is CDTFA-registered at M4 (April 1, 2027). |
| **Track 3 · Fractional Split-Handling Fees (All Opt-In Warehouses)** | Warehouse sets its own per-share split/repacking fee (\$10–\$25/share), collected directly by the warehouse when a pooled bag reaches 100% funding. | Paid directly on warehouse's own Merchant-of-Record rail before physical bag split begins. | **0% California sales tax** when separately stated as bailment / warehousing / fulfillment services (never bundled with AUCTUM SaaS). |

---

## 3. California 2027 Four-Rail Unbundled Settlement Firewall

Under California SB 122 (effective January 1, 2027, CDTFA Emergency Regs. `1502.2`, `1600`–`1600.3`), bundling taxable SaaS with nontaxable storage or exempt coffee risks contaminating the entire invoice with 7.25%–11.75% sales tax. AUCTUM enforces four isolated settlement rails:

1. **Rail 1 — Warehouse Storage & Split-Handling Fee (0% CA Sales Tax):** Real-property bailment and fulfillment labor invoiced directly by the warehouse as Merchant of Record.
2. **Rail 2 — Wholesale Green Coffee to Roasters/Shops (0% CA Sales Tax):** Exempt sale for resale when buyer submits a valid **California Resale Certificate (`CDTFA-230`)** stored in `public.tax_exemption_certificates` (`certificate_type = 'resale'`).
3. **Rail 3 — Unprepared Whole-Bean Coffee to Consumer Circles (0% CA Sales Tax):** Exempt food for home consumption under **CA RTC § 6359** (prepared hot cafe drinks remain taxable at retail by the shop). Default fulfillment routes **Warehouse -> Licensed Roaster/Shop -> Consumer Circle** (`b2b_roaster_shop`) to keep food-repackaging liability with licensed roasters.
4. **Rail 4 — AUCTUM SaaS Subscription (SB 122 Taxable):** Billed directly by AUCTUM, sourced billing-address-first (Reg. `1600`), with Blanket MPU (Reg. `1600.2`), Out-of-State Safe Harbor, and \$5M Direct-Pay (Reg. `1600.1`) support.

---

## 4. Warehouse Onboarding Sequence (4 Steps)

1. **Explicit Opt-In & Facility Verification:** Warehouse operator signs into AUCTUM, reviews the Bailment & Title Boundary (`AUCTUM` never takes title to stored coffee), enters its FDA Food Facility Registration or California CDPH Processed Food Registration number, and selects Track 1 (default) or Track 2.
2. **QR & Referral Code Placement:** Warehouse receives its unique `partners` code (`kind = 'warehouse'`) and embeds the scannable QR block onto digital Warehouse Receipts (`WR#`), Delivery Orders (`DO#`), and monthly storage statements.
3. **First Importer Fractional Spot Pool:** A stored Door 06 Importer lists a 69 kg specialty micro-lot in `warehouse_split_pools` (4-Ring Sovereign Shield keeps upstream farm/exporter details private while exposing verified cupping scores, moisture, and EUDR Art. 9 readiness).
4. **Consolidated Pick-and-Split Release:** Once roasters and shops reserve 100% of the bag (`reserved_grams = parent_net_grams`), direct charges settle across isolated rails, the warehouse prints pre-generated Ed25519 Scan-to-Story QR bag labels, and AUCTUM emits append-only FSMA 204 Transformation KDE records for every split share.

---

## 5. California Warehouse Owner & CPA FAQ

- **Does AUCTUM take title to our stored coffee or act as a bailee?** No. AUCTUM provides software and provenance record keeping only (`Legal.tsx` §1). The warehouse remains bailee and Merchant of Record for storage and split-handling fees.
- **Will California SB 122 tax our storage or bag-splitting fees?** No, provided storage and split-handling fees are invoiced separately by the warehouse and never bundled into AUCTUM's SaaS subscription invoice.
- **Does opting into Track 1 create California sales tax nexus for our warehouse?** A California warehouse already has physical presence in California; its bailment storage fees remain nontaxable. For AUCTUM (if operating remotely), Track 2 cash payouts to a California warehouse are gated behind `us_ca_warehouse_affiliate_nexus` CPA sign-off so affiliate nexus is never triggered inadvertently.
- **How are consumer group buys handled safely?** By default (`b2b_roaster_shop`), warehouses release green splits strictly to licensed roasters and shops (with `CDTFA-230` resale certificates), who roast, package, and fulfill local Consumer Circles under their existing retail food permits.
