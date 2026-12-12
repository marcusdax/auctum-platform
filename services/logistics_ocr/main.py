"""AUCTUM Logistics Vision-OCR & UCP 600 Discrepancy Service.

Adapted from `marcusdax/vision-ocr-ai-agent-logistics` (CMR, Master/House B/L,
Air Waybill, Packing List, and Commercial Invoice extraction) with
`dataset-curator` provenance metadata envelopes and AUCTUM house rules:
- Weights in integer grams, money as Decimal strings (4 decimal places).
- advisory_only = True (licensed customs broker / trade operator approves filings).
- Zero farmer PII leaves the origin vault.
"""
from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP
from typing import Any


SERVICE_MANIFEST = {
    "service_id": "auctum-logistics-vision-ocr-v1",
    "upstream_reference": "https://github.com/marcusdax/vision-ocr-ai-agent-logistics",
    "supported_doc_types": ["BOL", "CMR", "AWB", "COMMERCIAL_INVOICE", "PACKING_LIST", "PHYTOSANITARY", "COA"],
    "advisory_only": True,
    "ucp_600_rules_version": "ICC-UCP-600-2007",
}


@dataclass(frozen=True)
class LogisticsDocumentExtraction:
    doc_type: str
    iso6346_container_id: str | None
    net_weight_g: int
    declared_value_usd: str
    port_of_loading: str
    port_of_discharge: str
    discrepancies: list[str]
    verdict: str
    advisory_only: bool
    provenance: dict[str, Any]


def reconcile_shipping_document_ucp600(
    *,
    doc_type: str,
    source_file_ref: str,
    extracted_iso6346: str | None,
    extracted_net_weight_kg: Decimal,
    extracted_value_usd: Decimal,
    port_of_loading: str,
    port_of_discharge: str,
    expected_net_weight_kg: Decimal,
    expected_port_of_loading: str,
    expected_port_of_discharge: str,
    page_number: int = 1,
) -> LogisticsDocumentExtraction:
    """Deterministic UCP 600 documentary cross-check with dataset-curator provenance."""
    net_g = int((extracted_net_weight_kg * Decimal("1000")).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
    expected_g = int((expected_net_weight_kg * Decimal("1000")).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
    val_str = str(extracted_value_usd.quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP))

    discrepancies: list[str] = []
    if expected_g > 0:
        variance_pct = abs(net_g - expected_g) / expected_g * 100.0
        if variance_pct > 0.5:
            discrepancies.append(
                f"WEIGHT_VARIANCE_EXCEEDS_0_5_PCT: {doc_type} net weight {net_g}g differs from manifest {expected_g}g ({variance_pct:.2f}%)."
            )

    if port_of_loading.strip().upper() != expected_port_of_loading.strip().upper():
        discrepancies.append(
            f"UCP600_POL_MISMATCH: Document POL '{port_of_loading}' != L/C POL '{expected_port_of_loading}'."
        )

    if port_of_discharge.strip().upper() != expected_port_of_discharge.strip().upper():
        discrepancies.append(
            f"UCP600_POD_MISMATCH: Document POD '{port_of_discharge}' != L/C POD '{expected_port_of_discharge}'."
        )

    canonical_payload = json.dumps(
        {
            "doc_type": doc_type,
            "iso6346": extracted_iso6346,
            "net_weight_g": net_g,
            "declared_value_usd": val_str,
            "pol": port_of_loading,
            "pod": port_of_discharge,
        },
        sort_keys=True,
    )
    digest = hashlib.sha256(canonical_payload.encode("utf-8")).hexdigest()

    provenance = {
        "id": f"prov-log-{digest[:12]}",
        "source_type": "pdf_text",
        "file_path": source_file_ref,
        "page_number": max(1, int(page_number)),
        "payload_sha256": digest,
        "fields": {
            "net_weight_g": {"target_text": f"{extracted_net_weight_kg} kg", "normalized": net_g},
            "declared_value_usd": {"target_text": f"${val_str}", "normalized": val_str},
            "port_of_loading": {"target_text": port_of_loading, "normalized": port_of_loading.strip().upper()},
            "port_of_discharge": {"target_text": port_of_discharge, "normalized": port_of_discharge.strip().upper()},
        },
    }

    return LogisticsDocumentExtraction(
        doc_type=doc_type,
        iso6346_container_id=extracted_iso6346.strip().upper() if extracted_iso6346 else None,
        net_weight_g=net_g,
        declared_value_usd=val_str,
        port_of_loading=port_of_loading.strip().upper(),
        port_of_discharge=port_of_discharge.strip().upper(),
        discrepancies=discrepancies,
        verdict="DISCREPANCY_HOLD" if discrepancies else "UCP600_COMPLIANT",
        advisory_only=True,
        provenance=provenance,
    )
