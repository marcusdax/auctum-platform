import type { PartnerEvent } from "./bridge.ts";
import type { ValueReceipt } from "./receipt.ts";

/**
 * Open-format exports, so a partner's evidence stays readable without AUCTUM.
 * Shaped to GS1 EPCIS 2.0 and W3C Verifiable Credentials 2.0. Not yet run against
 * either body's conformance suite; do not describe as conformant until it is.
 */
export function toEpcisEvent(e: PartnerEvent, opts: { eventTime: string; offset: string; locationUri: string; productUri: (id: string) => string }) {
  const received = e.kind === "stock.received";
  return {
    "@context": ["https://ref.gs1.org/standards/epcis/2.0.0/epcis-context.jsonld"],
    type: "EPCISDocument",
    schemaVersion: "2.0",
    creationDate: opts.eventTime,
    epcisBody: {
      eventList: [{
        type: "ObjectEvent",
        eventTime: opts.eventTime,
        eventTimeZoneOffset: opts.offset,
        action: "OBSERVE",
        bizStep: received ? "receiving" : "shipping",
        disposition: received ? "in_progress" : "in_transit",
        bizLocation: { id: opts.locationUri },
        quantityList: e.items.map((i) => ({ epcClass: opts.productUri(i.productId), quantity: i.units })),
      }],
    },
  };
}

export interface UnsignedCredential {
  "@context": string[];
  type: string[];
  issuer: string;
  validFrom: string;
  credentialSubject: Record<string, unknown>;
}
export function toReceiptCredential(r: ValueReceipt, issuer: string): UnsignedCredential {
  if (r.status !== "READY" || !r.leafHash) throw new Error("A blocked receipt cannot be exported as a credential");
  const i = r.working.inputs;
  return {
    "@context": ["https://www.w3.org/ns/credentials/v2"],
    type: ["VerifiableCredential"],
    issuer,
    validFrom: i.occurredAt,
    credentialSubject: {
      id: `urn:auctum:${i.lotId ? "lot" : "container"}:${i.lotId ?? i.containerId}`,
      receiptId: i.receiptId,
      action: i.action,
      receiptLeafHash: r.leafHash,
      totals: r.totals,
      evidence: i.evidence.map((e) => ({ id: e.id, sourceClass: e.sourceClass, sha256: e.sha256 })),
    },
  };
}
