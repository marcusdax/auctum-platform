"""AUCTUM Earth Observation Service — Canopy Watch 2.0 (Sentinel-2 Optical + Sentinel-1 SAR)."""
from __future__ import annotations

from dataclasses import dataclass
from typing import List


@dataclass(frozen=True)
class CanopyAlertAssessment:
    plot_id: str
    loss_ha: float
    scene_dates: List[str]
    confidence: float
    auto_hold: bool = False  # Invariant: EO alerts never auto-hold without human review
    classification: str = "REVIEW_QUEUE"


def evaluate_post_cutoff_series(
    plot_id: str,
    ndvi_2020: float,
    ndvi_current: float,
    scene_dates: List[str],
    sar_2020: float | None = None,
    sar_current: float | None = None,
) -> CanopyAlertAssessment:
    """Multimodal Sentinel-2 NDVI + Sentinel-1 C-band SAR disambiguator."""
    ndvi_drop = round(max(0.0, ndvi_2020 - ndvi_current), 3)
    sar_drop = round(max(0.0, (sar_2020 - sar_current)), 3) if (sar_2020 is not None and sar_current is not None) else None

    if sar_drop is not None:
        if ndvi_drop >= 0.16 and sar_drop < 0.12:
            classification = "AGROFORESTRY_SHADE_PRUNING_FALSE_POSITIVE"
            confidence = 0.89
        elif ndvi_drop >= 0.18 and sar_drop >= 0.15:
            classification = "STRUCTURAL_CLEARING_REVIEW_REQUIRED"
            confidence = 0.94
        else:
            classification = "EUDR_CANOPY_STABLE"
            confidence = 0.95
    else:
        likely_pruning = ndvi_drop < 0.08 or ndvi_current >= 0.72
        classification = (
            "AGROFORESTRY_SHADE_PRUNING_NON_DEFORESTATION"
            if likely_pruning
            else "COOPERATIVE_FIELD_REVIEW_REQUIRED"
        )
        confidence = 0.74 if likely_pruning else 0.91

    return CanopyAlertAssessment(
        plot_id=plot_id,
        loss_ha=round(max(0.0, ndvi_drop * 1.4), 4),
        scene_dates=scene_dates,
        confidence=confidence,
        auto_hold=False,
        classification=classification,
    )
