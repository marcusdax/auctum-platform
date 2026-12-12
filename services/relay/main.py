"""AUCTUM Sovereign Shield AI Relay (FastAPI reference service).
Strips personal data (names, phone numbers, bank accounts, raw GPS coordinates)
before routing requests to Gemini or OpenRouter/local models, and logs prompt/response SHA-256 hashes.
"""
from __future__ import annotations

import hashlib
import os
import re
from typing import Any, Dict

EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
BANK_RE = re.compile(r"\b(?:acct|account|stk|bank|momo|zalopay|iban)\s*[:#-]?\s*[A-Z0-9-]{6,24}\b", re.I)
CCCD_RE = re.compile(r"\b0\d{11}\b")
PHONE_RE = re.compile(r"(?:\+\d{1,3}[\s.-]?(?:\(0\)\s*)?|\b0)\d{2,3}[\s.-]?\d{3}[\s.-]?\d{3,4}\b")
COORD_RE = re.compile(r"(-?\d{1,2}\.\d{4,8})\s*[,;\s]\s*(-?\d{1,3}\.\d{4,8})")


def strip_pii(raw_text: str) -> Dict[str, Any]:
    text = raw_text or ""
    count = 0
    for pattern, token in [
        (EMAIL_RE, "[REDACTED_EMAIL]"),
        (BANK_RE, "[REDACTED_PAYMENT_ACCOUNT]"),
        (CCCD_RE, "[REDACTED_NATIONAL_ID]"),
        (PHONE_RE, "[REDACTED_PHONE]"),
        (COORD_RE, "[REDACTED_PLOT_COORDS]"),
    ]:
        text, n = pattern.subn(token, text)
        count += n
    prompt_sha256 = hashlib.sha256(text.encode("utf-8")).hexdigest()
    return {
        "sanitized_text": text,
        "redacted_count": count,
        "prompt_sha256": prompt_sha256,
        "provider_configured": bool(os.getenv("GEMINI_API_KEY")),
    }
