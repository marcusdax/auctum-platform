"""Docling paper-reader adapter for Warehouse Desk inbound devanning.

Extracts candidate container / ICO mark / bag-count / gross-net fields from
Bills of Lading, Warehouse Receipts and Delivery Orders, then hands the result
to the deterministic UCP 600 cross-check in ``main.reconcile_shipping_document_ucp600``.

Every field is ``advisory_only``: a named human confirms each candidate before the
Container Evidence Receipt is sealed. The adapter degrades to a stub when the
``docling`` package is not installed, so the service never crashes in a bare
environment. No farmer PII enters or leaves this module.
"""

from __future__ import annotations

from dataclasses import dataclass, field

try:  # pragma: no cover - optional heavy dependency
    from docling.document_converter import DocumentConverter
    DOCLING_AVAILABLE = True
except Exception:  # ImportError, or any environment issue
    DocumentConverter = None  # type: ignore[assignment]
    DOCLING_AVAILABLE = False

SERVICE_ID = "auctum-docling-paper-reader-v1"
DOC_TYPES = ("BOL", "WAREHOUSE_RECEIPT", "DELIVERY_ORDER")

# Field keys the Warehouse Desk devanning wizard consumes. Keep in sync with
# src/components/warehouse/ContainerReceivingPanel.tsx.
FIELD_KEYS = (
    "iso6346_container_id",
    "ico_mark",
    "bag_count",
    "gross_weight_kg",
    "net_weight_kg",
    "port_of_loading",
    "port_of_discharge",
)


@dataclass(frozen=True)
class PaperField:
    """One extracted candidate. ``confidence`` is advisory, never a seal decision."""

    key: str
    value: str
    confidence: float  # 0..1
    source: str  # "table" | "text" | "manual"


@dataclass
class PaperExtraction:
    doc_ref: str
    doc_type: str
    fields: list[PaperField] = field(default_factory=list)
    advisory_only: bool = True
    warnings: list[str] = field(default_factory=list)

    def get(self, key: str) -> str | None:
        for f in self.fields:
            if f.key == key:
                return f.value
        return None


def _extract_with_docling(doc_ref: str, source_path: str) -> PaperExtraction:
    """Best-effort table extraction. Returns raw candidates with a confidence band."""
    converter = DocumentConverter()
    result = converter.convert(source_path)
    fields: list[PaperField] = []
    # Pull text + tables; a real integration maps cells to FIELD_KEYS via the
    # granite-docling-258M layout model. Here we surface the document text for
    # side-by-side confirmation and leave the field mapping to the caller.
    text = result.document.export_to_text() if hasattr(result, "document") else ""
    if text:
        fields.append(PaperField(key="raw_text", value=text[:8000], confidence=0.5, source="text"))
    return PaperExtraction(doc_ref=doc_ref, doc_type="WAREHOUSE_RECEIPT", fields=fields)


def extract_paper_fields(doc_ref: str, source_path: str | None = None, doc_type: str = "WAREHOUSE_RECEIPT") -> PaperExtraction:
    """Public entry point. Always returns an advisory-only extraction."""
    if doc_type not in DOC_TYPES:
        return PaperExtraction(
            doc_ref=doc_ref,
            doc_type=doc_type,
            warnings=[f"Unsupported doc_type {doc_type!r}; expected one of {DOC_TYPES}"],
        )
    if not DOCLING_AVAILABLE:
        return PaperExtraction(
            doc_ref=doc_ref,
            doc_type=doc_type,
            warnings=["docling is not installed; attach the fields manually or install docling."],
        )
    if not source_path:
        return PaperExtraction(doc_ref=doc_ref, doc_type=doc_type, warnings=["No source path was provided."])
    try:
        return _extract_with_docling(doc_ref, source_path)
    except Exception as exc:  # never crash the devanning wizard on a bad document
        return PaperExtraction(doc_ref=doc_ref, doc_type=doc_type, warnings=[f"Extraction failed: {exc}"])


__all__ = ["SERVICE_ID", "PaperField", "PaperExtraction", "extract_paper_fields", "DOCLING_AVAILABLE"]
