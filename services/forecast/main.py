"""AUCTUM Offer Forecast Service — TimesFM Quantile Bands & Differential Exposure VaR."""
from __future__ import annotations

from decimal import Decimal, ROUND_HALF_UP

GRAMS_PER_LB = Decimal("453.59237")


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


def simulate_differential_var(
    unfixed_containers: int,
    shock_cents_lb: Decimal,
    hedge_coverage_pct: Decimal,
    container_net_grams: int = 16_500_000,
) -> dict[str, str]:
    """Exact Decimal VaR & margin-call liquidity parity with packages/domain/src/marginShield.ts."""
    total_lbs = (Decimal(unfixed_containers * container_net_grams) / GRAMS_PER_LB)
    unhedged_share = (Decimal("100") - max(Decimal("0"), min(Decimal("100"), hedge_coverage_pct))) / Decimal("100")
    unhedged_lbs = total_lbs * unhedged_share
    pnl_usd = ((shock_cents_lb / Decimal("100")) * unhedged_lbs).quantize(
        Decimal("0.0001"), rounding=ROUND_HALF_UP
    )
    margin_call_usd = (
        (abs(pnl_usd) * Decimal("0.5")).quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP)
        if shock_cents_lb < 0
        else Decimal("0.0000")
    )
    return {
        "unhedged_pnl_usd": str(pnl_usd),
        "estimated_margin_call_usd": str(margin_call_usd),
        "formula_version": "margin-shield-var-py-1.0",
    }
