# Final Validation Report — Q1, Q2 & Q3 Quality Audit

**Audit Date:** 2026-12-24  
**Environment:** Windows, Node.js `v22.19.0`, npm `10.9.3`, `@playwright/test` `1.66.1` (Microsoft Edge headless via `channel: 'msedge'`), `ws` `^8.18.0`, `express` `^4.21.2`, `axios` `^1.8.4`

---

## Executive Summary

All three practical applications (**Q1**, **Q2**, **Q3**) were audited end-to-end across folder layout, source quality, dependencies, live startup, error handling, environment configuration, and README documentation. All discovered issues were fixed before running a fresh post-edit verification pass across every server and test suite.

- **Tests Executed (post-audit):** **29**
- **Tests Passed:** **29**
- **Tests Failed:** **0**
- **Tests Skipped:** **0**
- **Dependency Vulnerabilities (`npm audit --audit-level=moderate`):** **0** across all 5 dependency trees

---

## 1. Automated Test Execution Results (Post-Fix Run)

| Project | Suite & Command | Executed | Passed | Failed | Skipped | Duration | Source Report |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Q1** | Unit tests (`node --test unit/backend-core.test.js`) | 6 | **6** | 0 | 0 | 537.91 ms | Console TAP output |
| **Q1** | Playwright E2E (`npx playwright test`) | 11 | **11** | 0 | 0 | 26.15 s | [Q1 junit.xml](file:///c:/Users/roshi/OneDrive/New%20folder/FrugalTesting-AI-Native-Software-Engineer-Assignment/Q1-Canvas-Automation/tests/test-results/junit.xml) |
| **Q2** | Axios Replay Suite (`node generate-report.js`) | 7 | **7** | 0 | 0 | 3374 ms | [Q2 results.json](file:///c:/Users/roshi/OneDrive/New%20folder/FrugalTesting-AI-Native-Software-Engineer-Assignment/Q2-API-Replay-Testing/tests/reports/results.json) |
| **Q3** | Playwright E2E (`npx playwright test`) | 5 | **5** | 0 | 0 | 15.45 s | [Q3 junit.xml](file:///c:/Users/roshi/OneDrive/New%20folder/FrugalTesting-AI-Native-Software-Engineer-Assignment/Q3-Shadow-DOM-Automation/tests/test-results/junit.xml) |
| **Total** | **All Practical Suites** | **29** | **29** | **0** | **0** | — | — |

### Live Startup, Error Handling & Dependency Audit

| Check | Target | Observed Result |
| --- | --- | --- |
| `npm audit --audit-level=moderate` | `Q1/backend`, `Q1/tests`, `Q2/server`, `Q2/tests`, `Q3/tests` | `found 0 vulnerabilities` in all 5 packages |
| Live Server `/health` | Q1 (`127.0.0.1:4100`), Q2 (`127.0.0.1:4200`), Q3 (`127.0.0.1:4300`) | All returned `200 OK` JSON health payloads |
| Malformed URI Error Probe (`/%E0%A4%A`) | Q1 (`4100`), Q2 (`4200`), Q3 (`4300`) | Q1 -> `400`, Q2 -> `404`, Q3 -> `400` (all servers stayed alive with zero uncaught `URIError`) |

---

## 2. Issues Found & Fixed During This Audit

| Area | Issue Discovered | Fix Applied |
| --- | --- | --- |
| **Q1 & Q3 Error Handling** | `decodeURIComponent(reqUrl.pathname)` in Q1 [staticServer.js](file:///c:/Users/roshi/OneDrive/New%20folder/FrugalTesting-AI-Native-Software-Engineer-Assignment/Q1-Canvas-Automation/backend/src/staticServer.js) and Q3 [server.js](file:///c:/Users/roshi/OneDrive/New%20folder/FrugalTesting-AI-Native-Software-Engineer-Assignment/Q3-Shadow-DOM-Automation/frontend/server.js) lacked `try/catch` (crashing Q3 on malformed percent-encoding); file read streams also lacked error listeners. | Wrapped `decodeURIComponent` with `400 Bad Request` response and added stream `.on('error')` + `server.listen` error handling. |
| **Q1 WebSocket Resilience** | Q1 [server.js](file:///c:/Users/roshi/OneDrive/New%20folder/FrugalTesting-AI-Native-Software-Engineer-Assignment/Q1-Canvas-Automation/backend/src/server.js) lacked `ws.on('error')` and `wss.on('error')`, and accessed `body.mode` directly on non-object JSON bodies. | Added `ws` / `wss` error listeners releasing client drag locks safely, and guarded `body && typeof body === 'object'`. |
| **Q2 Error Handling** | Q2 [server.js](file:///c:/Users/roshi/OneDrive/New%20folder/FrugalTesting-AI-Native-Software-Engineer-Assignment/Q2-API-Replay-Testing/server/src/server.js) only handled `SyntaxError` in JSON middleware and fell back to Express's default HTML 500 handler for unexpected errors. | Added structured JSON 500 fallback error handler and `listen` error rejection. |
| **Environment Configuration** | `.env.example` templates were missing despite `.gitignore` allowing `!.env.example`; `Number(process.env.PORT \|\| ...)` prevented `PORT=0` (ephemeral binding), and Playwright configs hardcoded ports. | Added `.env.example` templates in `Q1/backend`, `Q2/server`, and `Q3/frontend`; fixed `parsePort` / `parsePositiveMs` helpers; added `PORT` / `BASE_URL` overrides to Q1 & Q3 Playwright configs. |
| **Documentation & Hygiene** | Root [README.md](file:///c:/Users/roshi/OneDrive/New%20folder/FrugalTesting-AI-Native-Software-Engineer-Assignment/README.md) still reported placeholder scaffold status; Q1 [README.md](file:///c:/Users/roshi/OneDrive/New%20folder/FrugalTesting-AI-Native-Software-Engineer-Assignment/Q1-Canvas-Automation/README.md) omitted `cd ..` before `npm start`; redundant `.gitkeep` files remained in populated Q1/Q2/Q3 subdirectories. | Updated root and Q1/Q2/Q3 READMEs to match exact paths and commands; removed redundant `.gitkeep` files from populated folders while retaining them in empty deliverable directories. |

---

## 3. Known Limitations

1. **Q1 Cross-Trajectory Visual Overlap (Non-Failing):** Free-moving `node-alpha` and `node-gamma` trajectories briefly cross paths ~1.6s after reset in [canvas-automation.spec.js](file:///c:/Users/roshi/OneDrive/New%20folder/FrugalTesting-AI-Native-Software-Engineer-Assignment/Q1-Canvas-Automation/tests/specs/canvas-automation.spec.js). Tests execute deterministically right after reset and passed 11/11 (and 22/22 in prior `--repeat-each=2`).
2. **Q2 In-Memory Replay Store:** `ReplayProtectionStore` stores transactions, consumed signatures, nonces, and SHA-512 hash-chain logs in memory for local demonstration; state resets when the server restarts (intentional for a local mock API without an external database).
3. **Q3 Closed Shadow DOM Encapsulation:** By W3C DOM specification, `<sealed-closed-vault>` (`attachShadow({ mode: 'closed' })`) sets `host.shadowRoot === null` and cannot be pierced by standard JS walkers or Playwright DOM/role locators (`count() === 0`). Automating closed components requires accessibility refactoring (`role`/`aria-label` host attributes, `ElementInternals`, `delegatesFocus: true`, `<slot>` projections), demonstrated by `<refactored-closed-widget>`.
4. **Windows Browser Channel:** Playwright tests auto-select installed Chrome (`channel: 'chrome'`) or Edge (`channel: 'msedge'`) because Playwright-managed Chromium binaries were not downloaded locally (`%LOCALAPPDATA%\ms-playwright` absent); setting `PW_CHANNEL` or running `npx playwright install chromium` switches browsers cleanly.

---

## 4. Remaining Manual Work (Outside Q1–Q3 Code Scope)

The following non-code assignment folders remain scaffolded placeholders awaiting your personal deliverables:

- [Section-B-Technical-Answers/](file:///c:/Users/roshi/OneDrive/New%20folder/FrugalTesting-AI-Native-Software-Engineer-Assignment/Section-B-Technical-Answers/.gitkeep) — Written technical answers for Section B.
- [Q21-Technical-Article/](file:///c:/Users/roshi/OneDrive/New%20folder/FrugalTesting-AI-Native-Software-Engineer-Assignment/Q21-Technical-Article/.gitkeep) — Technical article deliverable.
- [Q22-Portfolio/](file:///c:/Users/roshi/OneDrive/New%20folder/FrugalTesting-AI-Native-Software-Engineer-Assignment/Q22-Portfolio/.gitkeep) — Portfolio deliverable / links.
- [Q23-Video-CV/](file:///c:/Users/roshi/OneDrive/New%20folder/FrugalTesting-AI-Native-Software-Engineer-Assignment/Q23-Video-CV/.gitkeep) — Video CV recording / script / link.
- Optional: Copy `.env.example` to `.env` if you want non-default ports or custom HMAC secrets during live demos.
