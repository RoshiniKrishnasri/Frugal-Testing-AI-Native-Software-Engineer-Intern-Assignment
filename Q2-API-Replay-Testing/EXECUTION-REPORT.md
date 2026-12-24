# Q2 Execution Report — Cryptographic Replay Testing, Stateful Nonces & Hash-Chain API Chaining

**Generated At:** `2026-12-24T03:18:30.991Z`  
**Environment:** Windows, Node.js `v22.19.0`, Express `^4.21.2`, Axios `^1.8.4`  
**Standalone TCP Origin Verified:** `http://127.0.0.1:4200` (`GET /health`) and `http://127.0.0.1:4299` (child-process replay test)

---

## Summary

| Check | Command | Passed | Failed | Skipped | Duration |
| --- | --- | --- | --- | --- | --- |
| Hardened Axios Replay Suite + Report | `node generate-report.js` | **7** | **0** | **0** | 2697 ms |
| Standalone Express Server Smoke Check | `node server/src/server.js` + `GET /health` | **PASS** | — | — | `{"status":"ok","service":"q2-api-replay-server"}` |

---

## Security & Replay Hardening Applied During Review

| # | Finding | Root Cause | Fix |
| --- | --- | --- | --- |
| 1 | **Hex case-variant replay bypass** | `verifyHmacSha512` and `parseSaltSequence` accepted uppercase hex (`A-F`), while `consumedSignatures.has()` and `usedSalts.has()` checked case-sensitive strings. | Lowercase-normalized both `signature` and `salt` before `detectReplay` and `commitUpdate` in [replayStore.js](file:///c:/Users/roshi/OneDrive/New%20folder/FrugalTesting-AI-Native-Software-Engineer-Assignment/Q2-API-Replay-Testing/server/src/replayStore.js), [cryptoUtils.js](file:///c:/Users/roshi/OneDrive/New%20folder/FrugalTesting-AI-Native-Software-Engineer-Assignment/Q2-API-Replay-Testing/server/src/cryptoUtils.js), and [transactions.js](file:///c:/Users/roshi/OneDrive/New%20folder/FrugalTesting-AI-Native-Software-Engineer-Assignment/Q2-API-Replay-Testing/server/src/routes/transactions.js). |
| 2 | **Non-canonical sequence parsing** | `Number(parts[0])` accepted leading zeros (`01`), whitespace, or decimals. | Enforced `/^[1-9]\d*$/` and `Number.isSafeInteger` in `parseSaltSequence`. |
| 3 | **Unauthenticated sequence/state oracle** | Stateful sequence/challenge `409` checks ran before HMAC-SHA512 verification (`401`). | Checked exact `consumedSignatures.has()` first (`409` even past TTL), then timestamp freshness (`401`), then HMAC-SHA512 (`401`), and then stateful challenge/salt/sequence/hash-chain checks (`409`). |

---

## Actual Test Case Results

Source: [results.json](file:///c:/Users/roshi/OneDrive/New%20folder/FrugalTesting-AI-Native-Software-Engineer-Assignment/Q2-API-Replay-Testing/tests/reports/results.json)

| # | Test Case | Status | Duration (ms) | Verified Behaviors |
| --- | --- | --- | --- | --- |
| 1 | `POST /api/transactions creates transaction and returns dynamic ID, challenge, timestamp, salt sequence, and genesis chain hash in headers` | PASS | 102.87 | `201 Created`, `X-Transaction-Id`, `X-Challenge-Token`, `X-Challenge-Timestamp`, `X-Salt-Sequence` (`1:<hex>`), genesis SHA-512 `X-Chain-Hash` |
| 2 | `valid chained PUT updates advance SHA-512 hash-chain, rotate challenges, and pass cryptographic audit` | PASS | 15.30 | Multi-step `PUT` (`200 OK`), challenge rotation, `expectedSequence` increment (`1 -> 2 -> 3`), independent SHA-512 `chainLog` audit (`length: 3`) |
| 3 | `rejects invalid HMAC-SHA512 signature and tampered payload with 401 Unauthorized without consuming challenge` | PASS | 14.68 | Wrong secret (`401 INVALID_SIGNATURE`), tampered body (`401 INVALID_SIGNATURE`), challenge preserved for subsequent valid `PUT` (`200 OK`) |
| 4 | `rejects expired and future-skewed timestamps with 401 Unauthorized` | PASS | 13.21 | Expired timestamp (`401 TIMESTAMP_EXPIRED`), future-skewed timestamp (`401 TIMESTAMP_FUTURE`) |
| 5 | `rejects duplicate authenticated replay requests and reused salts/challenges/sequences with 409 Conflict` | PASS | 20.49 | Exact replay (`409 DUPLICATE_SIGNATURE_REPLAY`), uppercase-hex signature replay (`409 DUPLICATE_SIGNATURE_REPLAY`), reused challenge (`409 CHALLENGE_TOKEN_REPLAY`), reused salt/nonce (`409 NONCE_SALT_REPLAY`), stale sequence (`409 STALE_SEQUENCE_REPLAY`), stale chain hash (`409 HASH_CHAIN_MISMATCH`) |
| 6 | `returns meaningful 400 and 404 HTTP status codes for invalid inputs, missing headers, and unknown IDs` | PASS | 16.30 | Bad POST (`400 VALIDATION_ERROR`), unknown ID (`404 TRANSACTION_NOT_FOUND`), missing auth headers (`400 MISSING_AUTH_HEADERS`), ID mismatch (`400 TRANSACTION_ID_MISMATCH`), leading-zero salt sequence (`400 INVALID_SALT_SEQUENCE`), unauthenticated bad-signature sequence probe (`401 INVALID_SIGNATURE`, no oracle leak) |
| 7 | `enforces stateful replay protection inside standalone server process across independent Axios clients` | PASS | 847.31 | Spawns standalone `node server/src/server.js` process, executes `POST` + `PUT` from `clientA` (`201`, `200`), blocks replay from `clientB` (`409 DUPLICATE_SIGNATURE_REPLAY`), verifies `/health` counters (`createdCount: 1`, `updateSuccessCount: 1`, `replayBlockedCount: 1`) |

---

## Requirements Verification Checklist

- **Transaction creation & ID extraction:** Verified `POST /api/transactions` returns `201` with `X-Transaction-Id: TXN-<uuid>` extracted dynamically from response headers.
- **HMAC-SHA512 verification:** Verified constant-time `crypto.timingSafeEqual` over canonical method, path, transaction ID, challenge token, timestamp, salt sequence, `prevChainHash`, and SHA-512 body digest (`401 INVALID_SIGNATURE` on wrong key or tampered body).
- **Challenge token & timestamp validation:** Verified single-use challenge rotation, `409 CHALLENGE_TOKEN_REPLAY` on reuse, and `401 TIMESTAMP_EXPIRED` / `TIMESTAMP_FUTURE` outside TTL/skew windows.
- **Server-side replay protection:** Verified by independent Axios clients (`clientA` and `clientB`) communicating with a separate spawned Express server process and confirmed via server `/health` audit telemetry.

