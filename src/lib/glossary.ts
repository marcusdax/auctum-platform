/**
 * Shared plain-language glossary for underlined popout cards across AUCTUM desks.
 * Every entry explains four concrete things:
 *  - plainLabel: short plain-English label
 *  - whatItDoes: exact function in AUCTUM
 *  - nextStep: concrete operator action
 *  - whyItAddsValue: commercial, quality, or compliance payoff
 */

export type GlossaryDomain = "warehouse-quality" | "warehouse-ops" | "steward-trade";

export interface GlossaryEntry {
  id: GlossaryTermId;
  domain: GlossaryDomain;
  term: string;
  plainLabel: string;
  whatItDoes: string;
  nextStep: string;
  whyItAddsValue: string;
  guideHref?: string;
}

export type GlossaryTermId =
  // Warehouse storage & quality (9)
  | "erh_75_ceiling"
  | "water_activity_aw"
  | "moisture_10_12_band"
  | "moisture_migration"
  | "hermetic_liner"
  | "no_hooks_rule"
  | "fifo_aging"
  | "retained_sample_custody"
  | "lot_state_machine"
  // Warehouse operations & revenue (10)
  | "release_48h_clock"
  | "demurrage_coupled_clock"
  | "release_sli_attribution"
  | "cycle_count_drift"
  | "tail_lot_drag"
  | "pallet_consolidation_wave"
  | "split_pack_governance"
  | "expiring_proof_link"
  | "edi_940_945_shadow"
  | "partner_opt_in_waiver"
  // Steward desk & trade compliance (9)
  | "iso_6346_check"
  | "traces_nt_dds"
  | "eudr_four_rings"
  | "soluble_mass_balance_2_6"
  | "sealed_offer_proof"
  | "value_at_risk_var"
  | "incoterms_risk_transfer"
  | "paper_reader_advisory"
  | "rfc_6962_merkle_receipt";

export const GLOSSARY: Record<GlossaryTermId, GlossaryEntry> = {
  // ── Warehouse Storage & Quality ─────────────────────────────────────────
  erh_75_ceiling: {
    id: "erh_75_ceiling",
    domain: "warehouse-quality",
    term: "75% ERH Quality Ceiling",
    plainLabel: "Early warning before cup quality fades",
    whatItDoes:
      "Tracks the equilibrium relative humidity (ERH) inside a stored green coffee lot. At 13.0% moisture, coffee reaches about 75% ERH, where flavor stability degrades even before visible mold forms at 80%.",
    nextStep:
      "Place the lot on Tier-1 Quality Hold, inspect the rack zone for warm or damp pockets, and schedule a re-verify or downgrade review.",
    whyItAddsValue:
      "Protects cup score and prevents buyer rejections by catching quality drift weeks before mold claims happen.",
    guideHref: "/guides/warehouse.pdf",
  },
  water_activity_aw: {
    id: "water_activity_aw",
    domain: "warehouse-quality",
    term: "Water Activity (a_w <= 0.70)",
    plainLabel: "Free moisture available to microbes",
    whatItDoes:
      "Measures unbound water inside the green bean on a 0 to 1 scale. AUCTUM enforces the Specialty Coffee Association ceiling of 0.70 a_w as a hard release gate.",
    nextStep:
      "Record a calibrated water-activity reading at arrival and during long dwell; block outbound release if a_w exceeds 0.70.",
    whyItAddsValue:
      "Prevents Ochratoxin A (OTA) and fungal growth that moisture-percentage meters alone can miss.",
    guideHref: "/guides/warehouse.pdf",
  },
  moisture_10_12_band: {
    id: "moisture_10_12_band",
    domain: "warehouse-quality",
    term: "10-12% Arrival Moisture Band",
    plainLabel: "Safe import moisture target for washed coffee",
    whatItDoes:
      "Checks inbound green coffee moisture against the 10-12% safe band and the 13.0% absolute escalation ceiling.",
    nextStep:
      "Log moisture on receiving; hold lots above 12.5% and quarantine anything at 13.0% or above. A contract can set its own hold point from 11% to 13%.",
    whyItAddsValue:
      "Gives importers and roasters objective arrival proof and separates origin drying defects from warehouse storage issues.",
    guideHref: "/guides/warehouse.pdf",
  },
  moisture_migration: {
    id: "moisture_migration",
    domain: "warehouse-quality",
    term: "Moisture Migration",
    plainLabel: "Hidden condensation inside stacks",
    whatItDoes:
      "Flags temperature swings between container transit, dock doors, and rack heights that push moisture toward bag edges even when room sensors read normal.",
    nextStep:
      "Check top-rack and perimeter pallets near loading doors after cold nights or hot container discharges.",
    whyItAddsValue:
      "Stops localized mold pockets that ruin high-value micro-lots in otherwise compliant warehouses.",
    guideHref: "/guides/warehouse.pdf",
  },
  hermetic_liner: {
    id: "hermetic_liner",
    domain: "warehouse-quality",
    term: "Hermetic Liner (GrainPro / Vacuum)",
    plainLabel: "Moisture-barrier inner bag",
    whatItDoes:
      "Tracks whether a lot is packed in a sealed barrier liner or open jute so the storage engine applies the right condensation and inspection rules.",
    nextStep:
      "Confirm the liner seal is intact at devanning and log any punctures immediately.",
    whyItAddsValue:
      "Extends peak flavor shelf life by months and proves packaging integrity when a buyer disputes cup fade.",
    guideHref: "/guides/warehouse.pdf",
  },
  no_hooks_rule: {
    id: "no_hooks_rule",
    domain: "warehouse-quality",
    term: "No Hooks on Lined Jute Bags",
    plainLabel: "Mandatory physical handling check",
    whatItDoes:
      "Requires floor staff to confirm no dock hooks were used on lined jute bags before sealing a Container Evidence Receipt.",
    nextStep:
      "Verify palletized or hand-carried handling at the dock and check the No Hooks confirmation box in Step 2 of devanning.",
    whyItAddsValue:
      "A single hook puncture breaks the hermetic barrier and voids shelf-life guarantees across the entire bag.",
    guideHref: "/guides/warehouse.pdf",
  },
  fifo_aging: {
    id: "fifo_aging",
    domain: "warehouse-quality",
    term: "FIFO & Aged-Lot Exception",
    plainLabel: "First in, first out stock rotation",
    whatItDoes:
      "Enforces oldest-arrival-first picking by default and records commercial approval whenever a buyer asks to skip an older lot.",
    nextStep:
      "Pick the oldest available lot first; if an exception is needed, log the importer authorization before staging.",
    whyItAddsValue:
      "Stops green coffee from sitting past peak freshness and keeps rack space turning cleanly.",
    guideHref: "/guides/warehouse.pdf",
  },
  retained_sample_custody: {
    id: "retained_sample_custody",
    domain: "warehouse-quality",
    term: "Retained Sample Chain of Custody",
    plainLabel: "Tamper-logged reference sample archive",
    whatItDoes:
      "Logs every pull, seal, and re-seal of the warehouse's retained green sample with dual sign-off so quality attestations remain auditable.",
    nextStep:
      "Scan the sample seal ID whenever a sample leaves or returns to storage; open an incident if a seal is broken.",
    whyItAddsValue:
      "Resolves cupping disputes in minutes with an unbroken physical and digital reference from arrival.",
    guideHref: "/guides/warehouse.pdf",
  },
  lot_state_machine: {
    id: "lot_state_machine",
    domain: "warehouse-quality",
    term: "Lot State Machine",
    plainLabel: "Strict step-by-step inventory status",
    whatItDoes:
      "Moves every lot through explicit states (IN_TRANSIT to RECEIVED_PENDING_QC to AVAILABLE to RELEASED to SHIPPED) with separate hold states for claims or downgrades.",
    nextStep:
      "Check the lot's current state badge before picking; never stage a lot that is still in CLAIM_HOLD or REVERIFY.",
    whyItAddsValue:
      "Prevents accidental shipment of quarantined or unverified coffee and keeps portal records aligned with the floor.",
    guideHref: "/guides/warehouse.pdf",
  },

  // ── Warehouse Operations & Revenue ──────────────────────────────────────
  release_48h_clock: {
    id: "release_48h_clock",
    domain: "warehouse-ops",
    term: "48-Hour Release Clock",
    plainLabel: "Stage-by-stage dock turnaround timer",
    whatItDoes:
      "Measures elapsed time across requested, signed, picked, staged, and loaded milestones against the facility's 48-hour release promise.",
    nextStep:
      "Sort the queue by least time remaining and clear any open gate blocks before the clock enters AT_RISK.",
    whyItAddsValue:
      "Turns a verbal turnaround promise into a measurable service level that prevents missed roaster trucks and freight penalties.",
    guideHref: "/guides/warehouse.pdf",
  },
  demurrage_coupled_clock: {
    id: "demurrage_coupled_clock",
    domain: "warehouse-ops",
    term: "Demurrage-Coupled Release Clock",
    plainLabel: "Links late releases to port penalty dollars",
    whatItDoes:
      "Combines the 48-hour release clock with container terminal free-time tracking so the floor sees one priority flag when both are at risk.",
    nextStep:
      "Prioritize any release marked DEMURRAGE_COUPLED ahead of routine dock work to stop daily port per-diem charges.",
    whyItAddsValue:
      "Saves importers hundreds to thousands of dollars per container by ranking dock work by real cash exposure.",
    guideHref: "/guides/warehouse.pdf",
  },
  release_sli_attribution: {
    id: "release_sli_attribution",
    domain: "warehouse-ops",
    term: "Release SLI Owner Attribution",
    plainLabel: "Shows which party held up each release",
    whatItDoes:
      "Rolls up on-time, at-risk, late, and held releases by accountable owner (warehouse, importer, buyer, or quality) using deterministic rules.",
    nextStep:
      "Review the owner bar chart at shift handoff and escalate any held releases waiting on importer sign-off or QC.",
    whyItAddsValue:
      "Protects the warehouse from taking blame for external holds while pinpointing real dock bottlenecks.",
    guideHref: "/guides/warehouse.pdf",
  },
  cycle_count_drift: {
    id: "cycle_count_drift",
    domain: "warehouse-ops",
    term: "Cycle-Count Drift Ledger",
    plainLabel: "Auditable bag-count reconciliation",
    whatItDoes:
      "Compares physical floor bags against the system record using per-client tolerance bands. Variances create append-only correction rows instead of silent edits.",
    nextStep:
      "Enter the physical bag count; recount immediately on COUNT_MISMATCH or open a root-cause investigation on repeat drift.",
    whyItAddsValue:
      "Eliminates unexplained shrink and gives importers an auditable inventory ledger they trust.",
    guideHref: "/guides/warehouse.pdf",
  },
  tail_lot_drag: {
    id: "tail_lot_drag",
    domain: "warehouse-ops",
    term: "Tail-Lot Drag",
    plainLabel: "Slow-moving partial pallets taking rack space",
    whatItDoes:
      "Identifies sub-pallet remainders sitting past their dwell target and routes eligible lots into the in-warehouse spot marketplace.",
    nextStep:
      "Review aged partial pallets each week and mark importer-approved remainders for spot or split-pack clearance.",
    whyItAddsValue:
      "Frees valuable rack slots for high-turn containers while turning stagnant inventory into new handling revenue.",
    guideHref: "/guides/warehouse.pdf",
  },
  pallet_consolidation_wave: {
    id: "pallet_consolidation_wave",
    domain: "warehouse-ops",
    term: "Multi-Importer Pallet Wave",
    plainLabel: "Shared outbound freight across clients",
    whatItDoes:
      "Groups released bags from multiple importers heading to the same region onto one consolidated pallet while preserving principal-level inventory separation.",
    nextStep:
      "Verify every principal's release authorization is signed before staging the wave inside the 48-hour cutoff.",
    whyItAddsValue:
      "Lowers LTL freight costs for smaller roasters and earns the warehouse a documented consolidation handling fee.",
    guideHref: "/guides/warehouse.pdf",
  },
  split_pack_governance: {
    id: "split_pack_governance",
    domain: "warehouse-ops",
    term: "Importer-Initiated Split Packs",
    plainLabel: "Authorized small-lot repacking for group buys",
    whatItDoes:
      "Lets importers approve breaking a 69 kg jute bag into smaller roaster or shop packs with integer-gram accounting and parent-lot traceability.",
    nextStep:
      "Confirm the importer authorization and exact gram target before opening the master bag and printing split labels.",
    whyItAddsValue:
      "Opens specialty inventory to smaller buyers without breaking lot identity or warehouse custody rules.",
    guideHref: "/guides/warehouse.pdf",
  },
  expiring_proof_link: {
    id: "expiring_proof_link",
    domain: "warehouse-ops",
    term: "Expiring Proof Link",
    plainLabel: "Time-limited QR link that shows who issued a label",
    whatItDoes:
      "Gives a printed label a random code that only the approved warehouse can issue. Anyone who scans it sees the issuing warehouse, the code and the expiry, with no account needed.",
    nextStep:
      "Make a link for 24 hours, 3 days or 7 days when you print the label. Make a new one if a pickup is delayed past the expiry.",
    whyItAddsValue:
      "An invented label fails the check, a label moved to another box shows the wrong code, and a lost label stops working on its own. Importer, price and buyer are never shown.",
    guideHref: "/guides/warehouse.pdf",
  },
  edi_940_945_shadow: {
    id: "edi_940_945_shadow",
    domain: "warehouse-ops",
    term: "Shadow WMS / EDI 940 & 945 Intake",
    plainLabel: "Runs beside your current WMS with zero disruption",
    whatItDoes:
      "Accepts standard warehouse shipping orders (EDI 940) and advice records (EDI 945) through the Partner Bridge API without replacing your existing WMS.",
    nextStep:
      "Mirror one importer's release orders through the Partner Bridge first while your current dock schedule keeps running unchanged.",
    whyItAddsValue:
      "Removes rip-and-replace IT risk so a facility can go live in days rather than quarters.",
    guideHref: "/guides/warehouse.pdf",
  },
  partner_opt_in_waiver: {
    id: "partner_opt_in_waiver",
    domain: "warehouse-ops",
    term: "Premier Partner Opt-In & Pilot Waiver",
    plainLabel: "Zero billing before April 1, 2027",
    whatItDoes:
      "Records a warehouse's voluntary enrollment in AUCTUM's partner program, showing exact future revenue shares while waiving all paid billing during the pre-launch pilot.",
    nextStep:
      "Review the fee-share schedule and California tax note, then record opt-in when your team is ready to onboard client importers.",
    whyItAddsValue:
      "Aligns warehouse incentives with digital release adoption with full pricing transparency and zero upfront software cost.",
    guideHref: "/guides/warehouse.pdf",
  },

  // ── Steward Desk & Trade Compliance ─────────────────────────────────────
  iso_6346_check: {
    id: "iso_6346_check",
    domain: "steward-trade",
    term: "ISO 6346 Check Digit",
    plainLabel: "Math check on ocean container numbers",
    whatItDoes:
      "Validates the 4-letter owner code, 6 serial digits, and 1 check digit on every shipping container using the international ISO 6346 algorithm.",
    nextStep:
      "Fix any red check-digit mismatch before sealing arrival or customs records; most errors are one mistyped digit.",
    whyItAddsValue:
      "Stops port-terminal mismatches, failed customs lookups, and broken chain-of-custody records at the gate.",
    guideHref: "/guides/steward.pdf",
  },
  traces_nt_dds: {
    id: "traces_nt_dds",
    domain: "steward-trade",
    term: "EUDR TRACES-NT Due Diligence Statement",
    plainLabel: "EU deforestation compliance filing record",
    whatItDoes:
      "Prepares and validates the geolocation polygon, harvest metadata, and reference structure required for European Union Deforestation Regulation (EUDR) dossiers. Live filings stay disabled in pilot.",
    nextStep:
      "Confirm plot polygon hash, origin country, and lot weight before exporting the compliance package.",
    whyItAddsValue:
      "Keeps EU-bound green coffee audit-ready without exposing private farm pricing inside Ring 4.",
    guideHref: "/guides/steward.pdf",
  },
  eudr_four_rings: {
    id: "eudr_four_rings",
    domain: "steward-trade",
    term: "Four-Ring Data Isolation",
    plainLabel: "Separates public proofs from private prices",
    whatItDoes:
      "Divides every trade record into four access rings so origin compliance proofs (Rings 1-3) travel freely while private farm prices and margins (Ring 4) stay withheld.",
    nextStep:
      "Share only Ring 1-3 proof links with carriers and auditors; keep Ring 4 restricted to contracting principals.",
    whyItAddsValue:
      "Lets importers prove compliance and quality to buyers without revealing confidential supplier costs.",
    guideHref: "/guides/steward.pdf",
  },
  soluble_mass_balance_2_6: {
    id: "soluble_mass_balance_2_6",
    domain: "steward-trade",
    term: "2.6:1 Soluble Mass-Balance Rule",
    plainLabel: "Green-to-soluble conversion ratio check",
    whatItDoes:
      "Verifies that declared soluble or extract output weights stay within the 2.6 kg green-to-1 kg soluble conversion boundary used in compliance audits.",
    nextStep:
      "Enter integer-gram green input and soluble output weights to confirm mass-balance compliance before issuing certificates.",
    whyItAddsValue:
      "Prevents overstated certified volumes that trigger regulatory holds or certification clawbacks.",
    guideHref: "/guides/steward.pdf",
  },
  sealed_offer_proof: {
    id: "sealed_offer_proof",
    domain: "steward-trade",
    term: "Signed Sealed Offer Proof",
    plainLabel: "Verifiable trade summary with private fields withheld",
    whatItDoes:
      "Produces a signed cryptographic summary confirming lot quality, compliance status, and offer validity without exposing confidential commercial pricing.",
    nextStep:
      "Generate the signed payload when sending an offer to a buyer or lender, and let them verify the digest independently.",
    whyItAddsValue:
      "Builds buyer and trade-credit confidence faster while preserving commercial privacy.",
    guideHref: "/guides/steward.pdf",
  },
  value_at_risk_var: {
    id: "value_at_risk_var",
    domain: "steward-trade",
    term: "Portfolio Value at Risk (VaR)",
    plainLabel: "Downside price exposure estimate",
    whatItDoes:
      "Models potential dollar drawdown across open green coffee positions using historical ICE C-market volatility and lot basis differentials.",
    nextStep:
      "Review high-VaR open lots weekly and align hedge coverage or forward buyer contracts before volatility spikes.",
    whyItAddsValue:
      "Translates futures swings into plain dollar exposure so stewards protect working capital.",
    guideHref: "/guides/steward.pdf",
  },
  incoterms_risk_transfer: {
    id: "incoterms_risk_transfer",
    domain: "steward-trade",
    term: "Incoterms 2020 Risk Transfer",
    plainLabel: "Exact point where cargo risk changes hands",
    whatItDoes:
      "Maps FOB, CIF, EXW, and DDP contract terms to the physical milestone where insurance and loss liability move from seller to buyer.",
    nextStep:
      "Verify the contract's Incoterm before filing a marine or warehouse claim so the right policy responds first.",
    whyItAddsValue:
      "Eliminates finger-pointing during transit damage or port-delay disputes.",
    guideHref: "/guides/steward.pdf",
  },
  paper_reader_advisory: {
    id: "paper_reader_advisory",
    domain: "steward-trade",
    term: "Advisory Paper Reader (OCR)",
    plainLabel: "Extracts draft fields; humans always confirm",
    whatItDoes:
      "Reads Bills of Lading, Warehouse Receipts, and Delivery Orders into draft candidate fields with confidence scores. Nothing seals until a named operator confirms every value.",
    nextStep:
      "Upload or load the paper document, verify each highlighted field against the original scan, check Confirmed, and click Confirm & Seal.",
    whyItAddsValue:
      "Cuts manual dock typing in half while keeping deterministic rules and human accountability in charge.",
    guideHref: "/guides/warehouse.pdf",
  },
  rfc_6962_merkle_receipt: {
    id: "rfc_6962_merkle_receipt",
    domain: "steward-trade",
    term: "RFC 6962 Merkle Value Receipt",
    plainLabel: "Tamper-evident append-only proof hash",
    whatItDoes:
      "Hashes each sealed event (photos, moisture readings, fee splits, and timestamps) into an RFC 6962 leaf hash so any later edit breaks verification immediately.",
    nextStep:
      "Save or export the leaf hash with the lot file; if a correction is needed later, append a superseding row instead of editing history.",
    whyItAddsValue:
      "Creates court-ready and audit-ready proof of custody, condition, and fee transparency without a blockchain.",
    guideHref: "/guides/warehouse.pdf",
  },
};

export const GLOSSARY_IDS = Object.keys(GLOSSARY) as GlossaryTermId[];
