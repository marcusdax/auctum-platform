# AUCTUM Operational Compliance, Insurance & Deployment Governance Manual

> **Notice:** This manual operationalizes SaaS, trade-compliance, insurance underwriting, and DevSecOps controls for AUCTUM (`AUCTUM.COFFEE`) across the United States, the European Union / UK / Switzerland, and coffee-producing origin countries. It is an engineering and operations governance specification, not formal legal or insurance advice. Licensed counsel and a commercial insurance broker must review final policy wording and customer agreements before activating live payments (`PAYMENTS_ENABLED=true`) or lot funding (`LOT_FUNDING_ENABLED=true`).

---

## 1. Insurance Coverage Stack (US & International)

AUCTUM operates as a **software, traceability, and verification platform**. It never takes physical title to coffee, never acts as a customs broker or freight forwarder, and uses Stripe Connect **direct charges** so each seller remains merchant of record.

| Policy | Scope & Risk Covered | Recommended Minimums | Platform Underwriting Controls |
| :--- | :--- | :--- | :--- |
| **Tech E&O + Cyber Liability** *(Primary)* | Software errors, EUDR/TRACES-NT data formatting claims, AI advisory claims, cloud outages, data breaches, GDPR/CCPA defense and breach notification. | \$1M–\$2M per occurrence / \$2M–\$5M aggregate (worldwide territory) | Append-only EU AI Act Art. 12 `ai_audit_receipts`, human `RISK_REVIEWER` & `AIHumanOverride`, Supabase Vault encrypted secrets, RLS tenant isolation. |
| **Commercial General Liability (CGL)** | Third-party bodily injury / property damage, cupping or tasting events, enterprise COI requirements. | \$1M occurrence / \$2M aggregate | Required for B2B vendor onboarding with US/EU roasters and retailers. |
| **Directors & Officers (D&O)** | Governance, investor, patron, or regulatory claims against officers and directors. | \$1M–\$2M aggregate | Immutable `admin_audit` log, dual-signoff switches (`LOT_FUNDING_LEGAL_SIGNOFF`, `LOT_FUNDING_STRIPE_SIGNOFF`). |
| **Crime / Social Engineering Rider** | Account takeover, fraudulent payout redirection, insider fraud. | \$250K–\$1M | Direct charges via Stripe Connect (AUCTUM never holds customer funds), admin MFA. |
| **Marine Cargo / Transit** *(Boundary)* | Physical coffee transit loss, moisture damage, war-risk rerouting. | **Carried by Exporter / Importer** | Terms of Service explicitly exclude cargo title, brokerage, and freight liability. |

Active policies and renewal dates are tracked in **Admin → Settings → Operational Compliance** (`public.compliance_policies`), with automatic 30-day renewal alerts.

---

## 2. Legal & Regulatory Matrix

### United States
- **Entity & Contracts:** US operating entity (Delaware C-Corp / LLC) publishing [Terms of Service](/legal/terms) (limitation of liability, arbitration/venue, AI advisory disclaimer, no cargo title) and [Privacy Policy](/legal/privacy).
- **Privacy (CCPA/CPRA & Multi-State):** Data Subject Access Requests (export and account deletion), zero third-party advertising trackers, account-scoped RLS.
- **Trade, Sanctions & Food Safety:**
  - **OFAC / SDN Screening:** International sellers and payees undergo KYC/AML and sanctions screening via Stripe Connect before payout activation.
  - **FDA FSMA 204 & Prior Notice:** `lot_provenance_events` captures Critical Tracking Events (CTEs) and Key Data Elements (KDEs); legal FDA filing remains the US importer's responsibility.
  - **FTC Green Guides:** Sustainability and deforestation-free claims on `/scan/:lot` must trace to recorded evidence (`plot_risk_checks`, `eudr_supplier_declarations`).
- **Payments & Tax:** Stripe Connect direct charges (avoids FinCEN MSB / state money-transmitter scope) paired with Stripe Tax for US sales tax nexus, W-9 / W-8BEN-E collection, and 1099-K reporting.

### European Union / UK / Switzerland
- **GDPR & UK GDPR:** Lawful basis documentation, Standard Contractual Clauses (SCCs) for US↔EU transfers, published [Subprocessor Register](/legal/subprocessors), and a 72-hour breach notification workflow.
- **EUDR (EU 2023/1115):** Software provider vs. legal Operator boundary — AUCTUM supplies geolocation validation, supplier attestation tracking, and TRACES-NT formatting; the EU-based Roaster/Importer remains the legal Operator submitting and signing the DDS.
- **EU AI Act (Reg. 2024/1689):**
  - **Art. 12 (Record-Keeping):** Append-only `ai_audit_receipts` written for AI-assisted Biz tool decisions.
  - **Art. 14 (Human Oversight):** Mandatory human `RISK_REVIEWER` credential for deforestation/attestation checks and `AIHumanOverride` logging.
  - **Art. 50 (Transparency):** Clear labeling of AI-generated copy, forecasts, and screening briefs.
- **VAT:** EU/UK B2B reverse-charge SaaS invoicing via Stripe Tax.

### Coffee-Producing Origin Countries (Vietnam, Colombia, Ethiopia, Brazil)
- **Origin Privacy (e.g., Vietnam PDPD Decree 13/2023/ND-CP):** Plain-language, localized consent before capturing farmer plot GPS coordinates and contact details. Farmer-facing surfaces avoid regulatory jargon.
- **Export Documentation Boundary:** Phytosanitary certificates, ICO Certificates of Origin, and customs filings are uploaded by exporters as evidence; AUCTUM records tamper-evident hashes without assuming exporter liability.

---

## 3. Compliant Deployment Pipeline (CI/CD)

The deployment pipeline is codified in `.github/workflows/ci-release.yml`:

1. **Pull Request / Push (`verify` job):**
   - Runs the full automated test suite (`npm test`, covering schema RLS, plan parity, voice/terminology, wiring audit, and operational compliance).
   - Generates third-party open-source license notices (`scripts/gen-notices.mjs`).
   - Runs strict TypeScript typecheck and Vite production build (`npm run build`).
   - Scans `src/` for hardcoded secret patterns before merge.
2. **Staging Verification:**
   - Apply migrations against an isolated staging Supabase project (`supabase db push`), verify `platform-check` and `kdense-proxy` health probes.
3. **Production Release (`deploy-production` job):**
   - Protected by the GitHub `production` Environment requiring human approval.
   - Before approving, the release operator confirms in **Admin → Operational Compliance** that Tech E&O / Cyber coverage is active and required jurisdiction signoffs are current.
   - Deploys Cloudflare Worker (`auctum.coffee`) and Supabase migrations/functions when `CLOUDFLARE_API_TOKEN` / `SUPABASE_ACCESS_TOKEN` are configured.

---

## 4. 72-Hour Incident Response & Breach Notification Runbook

1. **Hour 0–2 (Contain & Preserve):** Revoke compromised Vault keys via **Settings → Platform Keys** (or `supabase secrets unset`), rotate Supabase/Cloudflare tokens, preserve `admin_audit` and `ai_audit_receipts` logs.
2. **Hour 2–24 (Assess Scope):** Identify affected accounts/tables, determine whether personal data or payment credentials were exposed (Stripe Connect isolates card PANs from AUCTUM).
3. **Hour 24–48 (Counsel & Cyber Carrier):** Notify Cyber Liability insurance carrier's breach coach and US/EU privacy counsel.
4. **Hour 48–72 (Regulatory & Customer Notice):** File GDPR supervisory authority notice within 72 hours if required, notify affected US state authorities/members under applicable state timelines, and publish a post-incident record.
5. **Rollback:** Roll back Cloudflare Worker via `wrangler rollback` and restore Supabase Point-in-Time Recovery (PITR) snapshot if database corruption occurred.
