---
name: co2-growth-dynamics
description: Turn a dated monthly atmospheric CO2 record into a reproducible trend, seasonal-cycle, and acceleration analysis with validated JSON, publication-ready SVG figures, and an interactive static report. Use when the task is to analyze or communicate long-term CO2 measurements; do not treat this observational workflow as causal attribution.
---

# CO₂ Growth Dynamics

Build a reproducible analysis of monthly atmospheric CO₂ concentrations. Preserve the observation record, quantify trend uncertainty, separate the average seasonal cycle, and publish results without hiding data gaps or endpoint incompleteness.

Read [references/methods.md](references/methods.md) before changing the statistical model, period definitions, or interpretation language. The bundled script implements that contract.

## Input Contract

Accept a UTF-8 CSV with this header:

```text
Date,CO2,adjusted CO2
```

- `Date` is an ISO month start (`YYYY-MM-01`) and must be unique.
- `CO2` is the measured monthly concentration in ppm.
- `adjusted CO2` is the seasonally adjusted concentration in ppm using the same scale.
- Do not fill missing months. Report gaps from the first to the last observation.
- Reject non-finite values, out-of-range concentrations (300–500 ppm), duplicate months, and an empty or unsorted-able record.

The default input in this repository is Scripps CO₂ Program's Mauna Loa monthly record, distributed with attribution in `data/PROVENANCE.md`.

## Workflow

1. Validate the input against the contract and record every rejected row or missing month.
2. Fit the full-record trend and three complete 20-year windows (1960–1979, 1980–1999, 2000–2019) to `adjusted CO2` by ordinary least squares with Newey–West heteroskedasticity- and autocorrelation-consistent (HAC) standard errors.
3. Compute the seasonal residual as `CO2 - adjusted CO2`; summarize its monthly climatology using complete calendar years only. Repeat it for the three analysis periods when comparing seasonal amplitude.
4. Compute 12-month differences of adjusted concentration and summarize them by calendar year where complete data exist.
5. Write deterministic results to `site/data/analysis.json`, standalone figures to `site/figures/*.svg`, and traceability metadata to the requested manifest path.
6. Render the interactive report from the generated JSON. Show the observation range, missing-data count, HAC uncertainty, complete-year rule for annual statistics, and the last incomplete year explicitly.
7. Run the repository verifier and inspect the webpage at desktop and mobile widths before publishing.

Run the workflow from the repository root:

```powershell
node skills/co2-growth-dynamics/scripts/analyze.mjs `
  --input data/mauna-loa-co2-1958-2020.csv `
  --site site `
  --manifest workflow/run-manifest.json
npm run verify
```

## Output Contract

`analysis.json` must contain:

- `meta`: source, license, observation bounds, settings, and generated timestamp;
- `series`: every valid month with raw, adjusted, residual, decimal-year, and 12-month-difference values;
- `annualMeans`, `climatology`, and `periodClimatology`;
- `periods`: full record plus the three equal-length windows, each with slope, HAC 95% interval, per-decade rate, and fit;
- `summary`: headline values, acceleration contrast, seasonal peak and trough, and the incomplete endpoint-year exclusion;
- `qualityChecks`.

Figures must be readable without the webpage and include units, uncertainty where applicable, and a visible source note.

## Interpretation Guardrails

- Say "associated with" or "observed trend" unless a causal analysis supports stronger wording.
- Do not extrapolate beyond the final observed month. Label partial years and exclude them from complete-year averages and seasonal climatology.
- Do not describe the adjusted series as a fitted smooth curve; it is the supplied seasonally adjusted measurement series.
- Distinguish statistical uncertainty (the HAC interval) from measurement, sampling, and model uncertainty that this file cannot quantify.
- A confidence interval is a 95% large-sample interval based on normal approximation; do not report it as a probability that the true slope lies in the interval.

## Quality Gate

The workflow passes only when:

- row count equals the number of unique, valid monthly observations;
- the audit accounts for every calendar month between first and last observation;
- every trend window has at least 180 valid months and spans at least 18 years;
- all derived values are finite and every slope confidence interval brackets its slope;
- JSON parses, the three SVG figures exist, embedded SHA-256 hashes match their files, and the interactive page loads the data without a console error.

