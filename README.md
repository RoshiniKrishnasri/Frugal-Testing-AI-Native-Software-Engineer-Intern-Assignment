# Frugal Testing — AI-Native Software Engineer Intern Assignment

Complete local implementations, verification suites, and execution reports for practical questions **Q1**, **Q2**, and **Q3**, plus placeholder folders for written and portfolio deliverables (**Section B**, **Q21–Q23**).

## Repository Structure

```text
FrugalTesting-AI-Native-Software-Engineer-Assignment/
├── Q1-Canvas-Automation/          # Dynamic HTML5 Canvas, WebSocket latency/jitter, rAF pixel sync, circuit breaker
│   ├── backend/
│   ├── frontend/
│   ├── tests/
│   ├── README.md
│   └── EXECUTION-REPORT.md
├── Q2-API-Replay-Testing/         # Express mock API, HMAC-SHA512, stateful nonces, SHA-512 hash-chain, Axios tests
│   ├── server/
│   ├── tests/
│   ├── README.md
│   └── EXECUTION-REPORT.md
├── Q3-Shadow-DOM-Automation/      # Nested Open Shadow DOM, volatile CSS, Closed Shadow limits, ARIA refactoring
│   ├── docs/
│   ├── frontend/
│   ├── tests/
│   ├── README.md
│   └── EXECUTION-REPORT.md
├── Section-B-Technical-Answers/   # Pending written technical answers
├── Q21-Technical-Article/         # Pending technical article deliverable
├── Q22-Portfolio/                 # Pending portfolio deliverable
├── Q23-Video-CV/                  # Pending video CV deliverable
├── .gitignore
├── FINAL-SUBMISSION-DOCUMENT.md
├── FINAL-VALIDATION-REPORT.md
├── SUBMISSION-CHECKLIST.md
└── README.md
```

## Quick Commands

| Question | Run Application | Run Automated Tests | Default Local Origin |
| --- | --- | --- | --- |
| **Q1** (`Q1-Canvas-Automation`) | `npm start` | `npm test` (unit + Playwright) | `http://127.0.0.1:4100` (`ws://.../ws`) |
| **Q2** (`Q2-API-Replay-Testing`) | `npm start` | `npm test` / `npm run test:report` | `http://127.0.0.1:4200` |
| **Q3** (`Q3-Shadow-DOM-Automation`) | `npm start` | `npm test` (Playwright) | `http://127.0.0.1:4300` |

## Status

- [x] Repository structure, root/project `.gitignore` files, and documentation created.
- [x] **Q1** — Dynamic HTML5 Canvas State Drifts & Asynchronous Race Interceptions implemented and verified.
- [x] **Q2** — Cryptographic Replay Testing, Stateful Nonces & Hash-Chain API Chaining implemented and verified.
- [x] **Q3** — Sealed Closed-Boundary Shadow DOM Pathfinding & Accessibility Tree Refactoring implemented and verified.
- [x] **Q21** — Technical article written (`Q21-Technical-Article/Defeating-the-Flakiness-Monster.md`).
- [x] **Q22** — Static portfolio website (`Q22-Portfolio/index.html`) & submission details (`Q22-Portfolio/PORTFOLIO-SUBMISSION.md`).
- [x] **Q23** — Video CV script prepared (`Q23-Video-CV/VIDEO-CV-SCRIPT.md`).
- [x] Section B technical answers (`Section-B-Technical-Answers/SECTION-B-Q4-TO-Q20.md` — Q4–Q20 complete).
