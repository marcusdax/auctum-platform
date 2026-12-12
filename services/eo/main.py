"""AUCTUM Earth Observation Service — Sentinel-2 Canopy Watch & False-Forest Appeals."""
from __future__ import annotations

from dataclasses import dataclass
from typing import List


EUDR_CUTOFF_DATE = "2020-12-31"


@dataclass(frozen=True)
class CanopyAlertAssessment:
    plot_id: str
    loss_ha: float
    scene_dates: List[str]
    confidence: float
    auto_hold: bool = False  # Canopy Watch feeds review queue only; never silent auto-hold
    classification: str = "REVIEW_QUEUE"


def evaluate_post_cutoff_series(
    plot_id: str, ndvi_2020: float, ndvi_current: float, scene_dates: List[str]
) -> CanopyAlertAssessment:
    delta = round(ndvi_2020 - ndvi_current, 3)
    likely_pruning = delta < 0.08 or ndvi_current >= 0.72
    classification = (
        "AGROFORESTRY_SHADE_PRUNING_NON_DEFORESTATION"
        if likely_pruning
        else "COOPERATIVE_FIELD_REVIEW_REQUIRED"
    )
    return CanopyAlertAssessment(
        plot_id=plot_id,
        loss_ha=round(max(0.0, delta * 1.4), 4),
        scene_dates=scene_dates,
        confidence=0.74 if likely_pruning else 0.91,
        auto_hold=False,
        classification=classification,
    )
