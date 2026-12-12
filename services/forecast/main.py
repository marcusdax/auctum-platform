"""AUCTUM Offer Forecast Service — TimesFM Quantile Bands & Exposure VaR."""
from __future__ import annotations

from decimal import Decimal, ROUND_HALF_UP


def compute_offer_band(
    spot_usd_lb: Decimal, floor_usd_lb: Decimal, volume_tonnes: int
) -> dict[str, str]:
    p50 = max(floor_usd_lb, spot_usd_lb * Decimal("1.12")).quantize(
        Decimal("0.0001"), rounding=ROUND_HALF_UP
    )
    p10 = max(floor_usd_lb, p50 * Decimal("0.92")).quantize(
        Decimal("0.0001"), rounding=ROUND_HALF_UP
    )
    p90 = (p50 * Decimal("1.18")).quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP)
    downside_per_lb = max(Decimal("0.0000"), floor_usd_lb - spot_usd_lb)
    var_usd = (
        downside_per_lb * Decimal(volume_tonnes) * Decimal("2204.6226")
    ).quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP)
    return {
        "p10": str(p10),
        "p50": str(p50),
        "p90": str(p90),
        "floor_var_usd": str(var_usd),
        "formula_version": "timesfm-var-py-1.0",
    }
