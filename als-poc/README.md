# ALS longitudinal explorer

From the preliminary directory, run `python3 als-poc/app.py` and visit http://127.0.0.1:8765. Requires Python 3.10+ and a modern browser. The demo has three deterministic synthetic cases, irregular visits, and missing observations. It runs locally with no database, cloud service or package installs.

## What to explore

- Compare weight, change from the first observed weight, FVC as percent predicted, and all 12 ALSFRS-R items. Inspect any visit for the item scores, domain subscores and total. Missing items leave their affected aggregates unavailable. Synthetic visits use cutting-food variant 5a. A real adapter should map whichever single variant applies per visit.
- The dashed line extrapolates three months from the latest observed weight or FVC using a least-squares slope on up to four observations. It demonstrates how a forecast could appear. It has no clinical thresholds, outcome probabilities, uncertainty estimates, or PEG/NIV recommendations.
- Ask the physician which baseline weight and onset date to use, which respiratory tests and symptoms to include, and how to label measured decline, clinical eligibility and actual intervention. Decide how to handle visits after PEG or NIV and how to record FVC protocol and body position.
- Ask the statistician to audit coverage and visit intervals once data arrives, inspect proxy endpoints, and compare a recent-slope baseline against visit-updated regression or survival models on patient-level splits.

## Where to extend it

Python defines the synthetic cases, signal catalog and formulas in `app.py`. The browser reads the JSON from `GET /als-poc/api/demo when mounted` and renders it in `web/dashboard.js`. Once PRO-ACT access arrives, write a separate adapter that maps observations to sorted patient visit records and preserves missing values and units. Review the data-use terms before loading real records into any shared deployment.

## What to practice before the hackathon

1. **pandas** for joining tables on patient and time, aligning measurements across visits, handling missing values and unit conversions, and checking for duplicate visits.
2. **Plotly** for interactive trajectories, hover labels, gaps, and separate axes or small multiples. The skeleton uses Canvas to keep setup simple.
3. **scikit-learn** for patient-grouped validation and evaluating simple baselines. If the outcomes support time-to-event modeling, practice censoring and landmark prediction with **lifelines** or **scikit-survival**.
4. **Django** is a natural next step if the project needs uploads, accounts, or persistence. The current Python endpoint and vanilla JS are enough for a laptop demo. Angular is useful only if the team wants its component structure for a larger interface.

## References

- [FIB challenge brief](https://www.fib.upc.edu/ca/la-marato)
- [ALSFRS-R administration and item variants](https://doi.org/10.1080/21678421.2023.2260832)
- [PRO-ACT data guide](https://ncri1.partners.org/ProACT/Home/HowToUse)
- [Lizio et al. six-month PEG prediction study](https://pubmed.ncbi.nlm.nih.gov/41561680/)

## Six-month PEG forecast view

The forecast panel uses scripted percentages, including missing estimates, to exercise the interface before integrating a model. Each point has its own six-month horizon starting on the visit date. The adjustable dashed line defaults to 50% for the demo. It is not a clinical cutoff.

The displayed rate divides the difference between the two latest available estimates by the elapsed months. It describes change between visit estimates, including across gaps, and gives no estimated date of placement. A future adapter can replace the scripted values with a verified reproduction of Lizio et al.'s functional model using age at evaluation, bulbar subscore and seated FVC percent predicted. Verify the full equation against the reference calculator and evaluate calibration, sensitivity and precision before choosing a clinical review threshold.

## Deploy on Render

Publish the parent `preliminary` repository and select it when creating or configuring a **Web Service** in the existing `bitslamarato-pre-ch1` Render project. The service runs from the repository root and serves the ALS dashboard at `/als-poc/`. The homepage links to the available prototypes.

| Setting | Value |
|---|---|
| Name | `bitslamarato-pre-ch1` |
| Runtime | Python |
| Root directory | Blank (repository root) |
| Build command | `python -m py_compile serve.py als-poc/app.py` |
| Start command | `python serve.py` |
| Health check path | `/healthz` |
| Instance | Free for the prototype |

The repository-level `render.yaml` describes the same service for Blueprint deployments. Use the manual settings to place the service in the existing Render project.

Run `python3 serve.py` from the repository root to preview the shared service locally. When adding a prototype, register its route and homepage link in `serve.py`. A push triggers the usual application deploy with the existing Render settings.

Render injects `PORT`. The app uses that port and binds to all interfaces on Render. Local startup defaults to `127.0.0.1:8765`. The public demo serves synthetic cases only. Keep real patient data and access credentials out of the hosted demo.
