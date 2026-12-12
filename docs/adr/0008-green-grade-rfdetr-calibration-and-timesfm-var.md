# ADR 0008 — Green Grade Camera Calibration, TimesFM Offer Bands & AG-UI Ledger

- **Status**: Accepted
- **Date**: 2026-12-11
- **Context**: Intake QC leads weigh and inspect 350 g green coffee trays offline, while importer traders price contracts against volatile Robusta/Arabica curves and query tenant ledgers in plain language.
- **Decision**:
  1. **Green Grade Camera (`services/vision`)**: Export quantized `RF-DETR` nano ONNX/WASM manifests pinned by `SHA-256` checksum so field devices evaluate Category 1 & Category 2 defects offline. Manual Q-grader hand counts remain the grade of record until Bland-Altman 95% Limits of Agreement (`LoA`) and Cohen's kappa (`kappa >= 0.80`) pass held-out validation on 200+ trays.
  2. **Offer Price Band (`services/forecast`)**: Output P10/P50/P90 price corridors (`numeric(14,4)` equivalents) and counterparty Value-at-Risk (VaR) hedge scenarios with explicit working stored per forecast; treat bands as advisory beneath the non-negotiable `$3.00/lb` (80+ CQI) and `Market + 15%` (70–79) producer rules.
  3. **Ask the Ledger (`services/assistant`)**: Stream answers over AG-UI SSE backed by a read-only SQL role scoped to `app.tenant_id`, always returning the exact read-only query executed and stripping PII before external model routing via `services/relay`.
- **Citations**:
  - Specialty Coffee Association (SCA) / CQI Fine Robusta & Arabica Green Coffee Defect Classification Handbook.
  - Bland & Altman (1986), Statistical methods for assessing agreement between two methods of clinical measurement.
  - Google Research TimesFM foundation time-series forecasting & CopilotKit AG-UI event protocol.
