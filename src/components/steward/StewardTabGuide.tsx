import DeskTabGuide from "@/components/shared/DeskTabGuide";
import TermExplain from "@/components/shared/TermExplain";
import ScienceCitationDrawer from "@/components/shared/ScienceCitationDrawer";

export type StewardTabKey =
  | "queue"
  | "seal"
  | "logistics"
  | "science"
  | "passthrough"
  | "offer"
  | "commercial";

/**
 * Plain-language "Start Here" strip with underlined TermExplain popouts for each of the
 * 7 Steward Desk tabs. Keeps the 116 KB StewardDesk page clean and modular.
 */
export default function StewardTabGuide({ activeTab }: { activeTab: StewardTabKey }) {
  switch (activeTab) {
    case "queue":
      return (
        <DeskTabGuide
          title="Exception-First Ship / Hold Queue & Network"
          whatItDoes={
            <>
              Lists every inbound or spot lot by <TermExplain id="lot_state_machine">lot state</TermExplain>, showing which shipments are cleared for release and which are held.
            </>
          }
          nextStep={
            <>
              Work top-down on held lots first so your partner warehouse stays inside its{" "}
              <TermExplain id="release_48h_clock">48-hour release clock</TermExplain>.
            </>
          }
          whyItMatters={
            <>
              Protects buyer delivery promises while honoring <TermExplain id="partner_opt_in_waiver">pilot billing waivers</TermExplain> across partner warehouses.
            </>
          }
        />
      );

    case "seal":
      return (
        <DeskTabGuide
          title="Seal & Logistics OCR"
          whatItDoes={
            <>
              Turns Bills of Lading and Warehouse Receipts into confirmed shipment fields via{" "}
              <TermExplain id="paper_reader_advisory">Advisory Paper Reader (OCR)</TermExplain> and{" "}
              <TermExplain id="iso_6346_check">ISO 6346 check-digit validation</TermExplain>.
            </>
          }
          nextStep="Verify every extracted container number, seal ID, and bag count against the source scan before sealing."
          whyItMatters={
            <>
              Seals an immutable <TermExplain id="rfc_6962_merkle_receipt">RFC 6962 Merkle receipt</TermExplain> that catches paperwork errors before customs or terminal gates.
            </>
          }
        />
      );

    case "logistics":
      return (
        <DeskTabGuide
          title="Logistics Control Tower"
          whatItDoes={
            <>
              Tracks ocean vessels, terminal free time, <TermExplain id="incoterms_risk_transfer">Incoterms 2020 risk transfer</TermExplain>, and{" "}
              <TermExplain id="edi_940_945_shadow">shadow EDI 940/945</TermExplain> warehouse handoffs.
            </>
          }
          nextStep={
            <>
              Check containers nearing free-time expiration under the{" "}
              <TermExplain id="demurrage_coupled_clock">Demurrage-Coupled Clock</TermExplain> and issue release instructions early.
            </>
          }
          whyItMatters="Prevents daily port demurrage penalties and eliminates confusion over which party holds transit risk."
        />
      );

    case "science":
      return (
        <DeskTabGuide
          title="Science Lab, Storage Physics & VaR"
          whatItDoes={
            <>
              Models green coffee shelf life (<TermExplain id="erh_75_ceiling">75% ERH quality ceiling</TermExplain>,{" "}
              <TermExplain id="water_activity_aw">water activity &lt;= 0.70</TermExplain>) alongside{" "}
              <TermExplain id="value_at_risk_var">Portfolio Value at Risk (VaR)</TermExplain>.
            </>
          }
          nextStep="Review any lot flagged for moisture risk or high dollar drawdown and pair physical holds with commercial hedge coverage."
          whyItMatters="Connects green coffee storage science directly to working-capital protection."
          extraAction={<ScienceCitationDrawer buttonLabel="Scientific Evidence" />}
        />
      );

    case "passthrough":
      return (
        <DeskTabGuide
          title="Pass-Through & Origin Collectors"
          whatItDoes={
            <>
              Reconciles origin collector receipts and farm pass-through payments using{" "}
              <TermExplain id="eudr_four_rings">Four-Ring Data Isolation</TermExplain>.
            </>
          }
          nextStep="Verify integer-gram weights and decimal-USD totals before approving settlement statements."
          whyItMatters={
            <>
              Provides auditable farm-gate proof backed by an{" "}
              <TermExplain id="rfc_6962_merkle_receipt">RFC 6962 Merkle receipt</TermExplain> without exposing confidential margins.
            </>
          }
        />
      );

    case "offer":
      return (
        <DeskTabGuide
          title="Sealed Offer & Price Forecast"
          whatItDoes={
            <>
              Builds a <TermExplain id="sealed_offer_proof">Signed Sealed Offer Proof</TermExplain> and{" "}
              <TermExplain id="traces_nt_dds">EUDR TRACES-NT DDS</TermExplain> summary so buyers and lenders can verify compliance without seeing Ring 4 prices.
            </>
          }
          nextStep="Select the lot, confirm compliance rings 1-3 are green, and export the signed offer payload."
          whyItMatters="Speeds up buyer commitments and embedded trade credit while keeping supplier costs private."
        />
      );

    case "commercial":
      return (
        <DeskTabGuide
          title="Commercial Covenants & Regulatory Boundaries"
          whatItDoes={
            <>
              Checks <TermExplain id="soluble_mass_balance_2_6">2.6:1 soluble mass balance</TermExplain>,{" "}
              <TermExplain id="traces_nt_dds">EUDR DDS readiness</TermExplain>, and California 2027 SaaS compliance boundaries.
            </>
          }
          nextStep="Confirm mass-balance ratios and billing-waiver boundaries before exporting partner or auditor packages."
          whyItMatters="Keeps importers and partner warehouses ahead of EU deforestation and California 2027 SaaS rules with deterministic audit trails."
          extraAction={
            <ScienceCitationDrawer
              buttonLabel="Standards & Citations"
              filterIds={["soluble-mass-balance", "sca-moisture-aw", "erh-mold-ladder"]}
            />
          }
        />
      );
  }
}
