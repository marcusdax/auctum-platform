"""AUCTUM Ask the Ledger Service — AG-UI SSE Contract with Read-Only RLS Guard."""
from __future__ import annotations

import hashlib


def build_readonly_ledger_query(tenant_id: str, question: str) -> dict[str, str]:
    digest = hashlib.sha256(f"{tenant_id}:{question}".encode("utf-8")).hexdigest()
    return {
        "role": "desk_reader_rls",
        "tenant_id": tenant_id,
        "question_sha256": digest,
        "sql": "SELECT lot_code, province, cup_score, net_g, paid_usd FROM lot WHERE tenant_id = current_setting('app.tenant_id')::uuid;",
    }
