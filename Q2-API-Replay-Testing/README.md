# Q2 — Cryptographic Replay Testing, Stateful Nonces & Hash-Chain API Chaining

Local Node.js Express mock API server and Axios automated cryptographic replay test suite.

## Structure

```text
Q2-API-Replay-Testing/
├── package.json
├── server/
│   ├── package.json
│   └── src/
│       ├── config.js               # Server port, synthetic HMAC secret, timestamp TTLs
│       ├── cryptoUtils.js          # Dynamic IDs, challenge tokens, salt sequences, SHA-512 hash chains, HMAC-SHA512
│       ├── replayStore.js          # Stateful server-side replay registry & chain log
│       ├── server.js               # Express app factory & lifecycle
│       └── routes/
│           └── transactions.js     # POST /api/transactions, GET /:id, PUT /:id
└── tests/
    ├── package.json
    ├── helpers/
    │   └── clientCrypto.js         # Client-side Axios header extractor, HMAC-SHA512 signer, chain auditor
    ├── api-replay.test.js          # Axios end-to-end cryptographic & replay protection tests
    └── generate-report.js          # Structured JSON report generator from actual test events
```

## Endpoints

| Method | Path | Behavior |
| --- | --- | --- |
| `GET` | `/health` | Returns server status and live replay/signature audit counters. |
| `POST` | `/api/transactions` | Creates a transaction (`201`) and emits `X-Transaction-Id`, `X-Challenge-Token`, `X-Challenge-Timestamp`, `X-Salt-Sequence`, and genesis `X-Chain-Hash`. |
| `GET` | `/api/transactions/:id` | Returns current transaction state and full SHA-512 `chainLog` (`200` or `404`). |
| `PUT` | `/api/transactions/:id` | Verifies headers, replay state (`409`), challenge & parent chain hash (`409`), timestamp freshness (`401`), and constant-time HMAC-SHA512 signature (`401`), then rotates challenge + advances SHA-512 chain (`200`). |

## Running Locally

Optional environment variables are documented in [server/.env.example](./server/.env.example) (`HOST`, `PORT`, `Q2_HMAC_SECRET`, `Q2_TIMESTAMP_TTL_MS`, `Q2_MAX_CLOCK_SKEW_MS`, `Q2_CHALLENGE_TTL_MS`).

```bash
cd server && npm install
cd ../tests && npm install
cd ..
npm start         # Starts Express server + landing page on http://127.0.0.1:4200
npm test          # Runs Axios automated suite (node --test)
npm run test:report  # Generates tests/reports/results.json and tests/reports/index.html
npm run report    # Opens the Q2 HTML report in your browser
```

> **Note:** Q2 is an Express + Axios API test suite (`node --test`), not a Playwright browser suite, so `npx playwright show-report` does not apply here—use `npm run test:report` and open [tests/reports/index.html](./tests/reports/index.html) instead.
