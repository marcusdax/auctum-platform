# ADR 0007 — EUDR Art. 9 Geolocation Rules & Sentinel-2 Canopy Watch

- **Status**: Accepted
- **Date**: 2026-12-11
- **Context**: EU Regulation 2023/1115 (large/medium operator compliance date 30 December 2026 under Regulation 2025/2650; soluble coffee 30 December 2027) mandates WGS84 coordinates with at least six decimal places, polygons for plots exceeding 4 hectares, and proof of no deforestation after 31 December 2020. Coffee agroforestry pruning in Vietnam's Central Highlands regularly triggers seasonal NDVI dips that cause false-positive deforestation alerts if uncalibrated.
- **Decision**:
  1. Normalize all exported coordinates to exact 6-decimal WGS84 precision (`toFixed(6)`). Enforce closed `Polygon` rings (`>= 4` points, first == last) whenever calculated geodesic area exceeds `4.0000` ha; allow `Point` or `Polygon` at `<= 4.0000` ha.
  2. Flag bounding-box or geometric overlaps > 0% in the shared Network Register during `POST /v1/packets`, propagating `register.updated.v1` back to field phones rather than silently overwriting neighbor parcels.
  3. Compute `Sentinel-2` L2A NDVI/NDWI time series (`2019 Q1` through present, `31 Dec 2020` baseline marked) with Lacuna / CIAT 2-sigma seasonal pruning corridors in `services/eo`. Canopy Watch alerts open a human review queue (`CanopyAlert`) and generate False-Forest Appeal PDF/JSON dossiers; they never automatically hold a lot without a person.
- **Citations**:
  - European Commission Access2Markets — Regulation (EU) 2023/1115 & Amendment (EU) 2025/2650 EUDR Implementation Guidance.
  - ESA Copernicus Sentinel-2 MSI Level-2A Surface Reflectance STAC Catalog (B08/B04 NDVI, B08/B11 NDWI).
  - CIAT / Lacuna Central Highlands Robusta Agroforestry Spectral Baseline.
