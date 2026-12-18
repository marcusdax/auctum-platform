"""AUCTUM Vision Service — RF-DETR Dual-Sided Green Grade Calibration & Shipping OCR Reference."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any


MODEL_MANIFEST = {
    "model_id": "auctum-green-rfdetr-nano-int8-v2",
    # No trained weights are registered and no agreement study with human graders has been run,
    # so there is no weights hash, kappa or Bland-Altman figure to report yet.
    "weights_sha256": None,
    "agreement_study": "not_run",
    "cohens_kappa_min_required": 0.85,
    "inspection_protocol": "dual_sided_350g_flip_v2",
}


@dataclass(frozen=True)
class GreenGradePrediction:
    sample_code: str
    cat1_defects: float
    cat2_defects: float
    total_defect_equivalents: float
    hidden_recovered_on_flip: float
    cohens_kappa: float | None  # None until an agreement study with human graders is run
    advisory_only: bool = True


def score_green_sample(sample_code: str, cat1: int, cat2: float) -> GreenGradePrediction:
    total_eq = round(cat1 + cat2 / 5.0, 2)
    return GreenGradePrediction(
        sample_code=sample_code,
        cat1_defects=float(cat1),
        cat2_defects=float(cat2),
        total_defect_equivalents=total_eq,
        hidden_recovered_on_flip=0.0,
        cohens_kappa=None,
        advisory_only=True,
    )


def score_dual_sided_tray(
    sample_code: str,
    side_a_cat1: int,
    side_a_cat2: float,
    side_b_cat1: int,
    side_b_cat2: float,
    side_b_cbb_insect: int = 0,
    overlap_factor: float = 0.35,
) -> GreenGradePrediction:
    """Two-pass Side A + Flip Side B tray scoring (MDPI Agriculture 2026)."""
    new_share = 1.0 - max(0.1, min(0.8, overlap_factor))
    single_total = round(side_a_cat1 + side_a_cat2, 2)
    extra_cat1 = max(0, side_b_cat1 - round(side_a_cat1 * overlap_factor)) * new_share
    extra_cat2 = max(0.0, side_b_cat2 - side_a_cat2 * overlap_factor) * new_share + side_b_cbb_insect * 0.2
    dual_cat1 = round(side_a_cat1 + extra_cat1, 2)
    dual_cat2 = round(side_a_cat2 + extra_cat2, 2)
    total_eq = round(dual_cat1 + dual_cat2, 2)
    return GreenGradePrediction(
        sample_code=sample_code,
        cat1_defects=dual_cat1,
        cat2_defects=dual_cat2,
        total_defect_equivalents=total_eq,
        hidden_recovered_on_flip=round(max(0.0, total_eq - single_total), 2),
        cohens_kappa=None,
        advisory_only=True,
    )


def summarize_manifest() -> dict[str, Any]:
    return MODEL_MANIFEST
