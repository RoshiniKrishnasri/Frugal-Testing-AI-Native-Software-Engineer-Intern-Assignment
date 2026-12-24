# Frugal Testing — AI-Native Software Engineer Intern Assignment Submission

> **Status Notice (Before Exporting to PDF):**
> - **Completed & Linked:** Q1, Q2, and Q3 Google Drive folders (with source code + workflow demos), verified local test reports, Section B (Q4–Q20), and Q21 technical article.
> - **Remaining Before PDF Export & Final Submission:** Verify exact Q23 prompts, record and upload Q23 Video CV, fill remaining Q22 placeholders (`LeetCode`, `Portfolio`, optional personal projects), insert your phone number only into your local copy right before exporting the PDF, and verify all links in an incognito browser.

---

## Candidate Information (Q22)

| Field | Entry |
| --- | --- |
| **Full Name** | `Gaddam Roshini Krishna Sri` |
| **Email** | `roshinikrishnasri@gmail.com` |
| **Phone / Contact** | `[INSERT PHONE NUMBER — add only in private PDF]` |
| **LinkedIn** | `https://www.linkedin.com/in/roshini-krishnasri/` |
| **Resume** | `https://drive.google.com/file/d/1Cbn2MjCbxQ-bFZ9lgX5pVQDEWc0Fs8o8/view?usp=sharing` |
| **GitHub** | `https://github.com/RoshiniKrishnasri` |
| **LeetCode** | `[INSERT LEETCODE PROFILE URL]` |
| **Portfolio Website** | `[INSERT PORTFOLIO URL OR N/A]` |

---

## Required Submission Links (Placeholders)

| Deliverable | Link / Placeholder | Access Setting Reminder |
| --- | --- | --- |
| **Q1 Google Drive Folder** (`Q1-Canvas-Automation/`) | https://drive.google.com/drive/folders/19xtebJ3bvdSWdMXev7qtKHh4R_8-kxYM | Set to *Anyone with the link — Viewer* |
| **Q2 Google Drive Folder** (`Q2-API-Replay-Testing/`) | https://drive.google.com/drive/folders/1KbOZE_rpisi-O_yGtnQsMMWbUDY3UGgZ | Set to *Anyone with the link — Viewer* |
| **Q3 Google Drive Folder** (`Q3-Shadow-DOM-Automation/`) | https://drive.google.com/drive/folders/1B142ACUlI0gpPUeaR2Oh74XHe6oFLhQE | Set to *Anyone with the link — Viewer* |
| **Q23 Video CV Link** | `[INSERT Q23 VIDEO CV LINK]` | Verify public/unlisted playback permissions |
| **Assignment GitHub Repo** | `https://github.com/RoshiniKrishnasri/Frugal-Testing-AI-Native-Software-Engineer-Intern-Assignment` | Public or accessible to evaluators |

---

# Section A — Practical Engineering Implementations (Q1, Q2, Q3)

## Verified Automated Execution Summary

All practical implementations were audited (`npm audit --audit-level=moderate` -> `0 vulnerabilities` across all 5 dependency trees) and executed against live local Node.js servers after final code edits.

| Question | Implementation | Suite Executed | Passed | Failed | Skipped | Duration |
| --- | --- | --- | --- | --- | --- | --- |
| **Q1** | Dynamic HTML5 Canvas + WebSocket Backend | Unit (`node --test unit/backend-core.test.js`) | **6** | 0 | 0 | 537.91 ms |
| **Q1** | Dynamic HTML5 Canvas + WebSocket Frontend | Playwright E2E (`npx playwright test`) | **11** | 0 | 0 | 26.15 s |
| **Q2** | Express Mock API + Replay Store | Axios Suite (`node generate-report.js`) | **7** | 0 | 0 | 3374 ms |
| **Q3** | Web Components + Open/Closed Shadow DOM | Playwright E2E (`npx playwright test`) | **5** | 0 | 0 | 15.45 s |
| **Total** | **Section A Complete** | **All Post-Audit Suites** | **29** | **0** | **0** | — |

*(Note: Prior to the final error-handling/config audit pass, Q1 and Q3 also passed `--repeat-each=2` flakiness runs: 22/22 in 108.67 s for Q1 and 10/10 in 30.27 s for Q3.)*

---

### Q1 — Dynamic HTML5 Canvas State Drifts & Asynchronous Race Interceptions

- **Folder:** `Q1-Canvas-Automation/`
- **Google Drive Folder (Complete Source Code + Workflow Demonstration Video):**
  https://drive.google.com/drive/folders/19xtebJ3bvdSWdMXev7qtKHh4R_8-kxYM
- **Test Results:** 17 passed, 0 failed (6 unit tests + 11 Playwright tests).
- **Architecture & Key Modules:**
  - **Backend (`backend/src/`):** `server.js` (HTTP + `ws` WebSocket server on `127.0.0.1:4100`), `simulation.js` (moving shapes, drag locks, monotonic `epoch`/`seq`, synthetic fault injection), `networkEmulator.js` (configurable latency, random/deterministic jitter, packet drop/reorder), `stateValidator.js`, `staticServer.js`, `config.js`.
  - **Frontend (`frontend/js/`):** `canvasRenderer.js` (2D rendering, `logicalToViewport`/`viewportToLogical` projection, simulated repaint stall), `frameSync.js` (`requestAnimationFrame` paint barriers & RGB pixel verification via `getImageData`), `stateManager.js` (monotonic epoch/seq & clock-adjusted frame expiry guards, optimistic drag locks), `mathValidator.js` (rejects `NaN`, `Infinity`, `null`, strings, negative/out-of-bounds geometry), `circuitBreaker.js` (3-state `CLOSED -> OPEN -> HALF_OPEN -> CLOSED` with 3 s sliding failure window), `wsClient.js`, `main.js`.
  - **Tests (`tests/`):** `unit/backend-core.test.js` (6/6 passed), `specs/canvas-automation.spec.js`, `specs/latency-and-resilience.spec.js`, `specs/malformed-state.spec.js` (11/11 passed under Microsoft Edge headless with zero `waitForTimeout` sleeps).
- **Verified Artifacts:** `Q1-Canvas-Automation/EXECUTION-REPORT.md`, `Q1-Canvas-Automation/tests/test-results/junit.xml`, `Q1-Canvas-Automation/tests/test-results/results.json`.

---

### Q2 — Cryptographic Replay Testing, Stateful Nonces & Hash-Chain API Chaining

- **Folder:** `Q2-API-Replay-Testing/`
- **Google Drive Folder (Complete Source Code + Workflow Demonstration Video):**
  https://drive.google.com/drive/folders/1KbOZE_rpisi-O_yGtnQsMMWbUDY3UGgZ
- **Test Results:** 7 passed, 0 failed.
- **Architecture & Key Modules:**
  - **Express Server (`server/src/`):** `server.js` (`127.0.0.1:4200`), `routes/transactions.js` (`POST /api/transactions`, `GET /api/transactions/:id`, `PUT /api/transactions/:id`), `cryptoUtils.js` (dynamic `TXN-<uuid>`, 48-hex challenge tokens, canonical `<seq>:<hexSalt>` sequences, recursive canonical JSON SHA-512 body hashing, SHA-512 hash chaining, constant-time `crypto.timingSafeEqual` HMAC-SHA512 verification), `replayStore.js` (tracks `consumedSignatures`, `consumedChallenges`, `usedSalts`, `expectedSequence`, `chainHead`, and `chainLog`), `config.js`.
  - **Axios Tests (`tests/`):** `api-replay.test.js`, `helpers/clientCrypto.js`, `generate-report.js` — 7/7 tests passed, covering `201` creation & header extraction, chained `PUT` updates (`200`), invalid HMAC / tampered payload (`401`), expired/future timestamps (`401`), exact/case-variant/challenge/salt/sequence/hash-chain replays (`409`), `400`/`404` error handling, and standalone child-process server enforcement across independent Axios clients.
- **Verified Artifacts:** `Q2-API-Replay-Testing/EXECUTION-REPORT.md`, `Q2-API-Replay-Testing/tests/reports/results.json`, `Q2-API-Replay-Testing/tests/reports/index.html`.

---

### Q3 — Sealed Closed-Boundary Shadow DOM Pathfinding & Accessibility Tree Refactoring

- **Folder:** `Q3-Shadow-DOM-Automation/`
- **Google Drive Folder (Complete Source Code + Workflow Demonstration Video):**
  https://drive.google.com/drive/folders/1B142ACUlI0gpPUeaR2Oh74XHe6oFLhQE
- **Test Results:** 5 passed, 0 failed.
- **Architecture & Key Modules:**
  - **Frontend (`frontend/`):** `server.js` (`127.0.0.1:4300`), `js/components/openWorkspaceShell.js` -> `openFilterPanel.js` -> `openActionCard.js` (3-level nested open Shadow DOM), `js/volatileCss.js` (epoch-scoped randomized CSS classes), `js/components/sealedClosedVault.js` (true `mode: 'closed'` demonstrating `host.shadowRoot === null` and zero direct piercing), `js/components/refactoredClosedWidget.js` (keeps `shadowRoot === null` while exposing `role="region"`, `aria-label`, `ElementInternals`, `delegatesFocus: true`, and named `<slot>` controls), `js/shadowPathfinder.js`.
  - **Docs & Tests:** `docs/PATHFINDING-AND-REFACTORING.md` (architecture + pseudocode), `tests/helpers/jsShadowLocators.js`, `tests/specs/open-shadow-dom.spec.js`, `tests/specs/closed-shadow-limitation.spec.js` — 5/5 passed using Playwright `1.66.1` supported accessibility APIs (`getByRole`, `getByLabel`, `ariaSnapshot`, `ariaSnapshotJSON`, `toMatchAriaSnapshot`).
- **Verified Artifacts:** `Q3-Shadow-DOM-Automation/EXECUTION-REPORT.md`, `Q3-Shadow-DOM-Automation/tests/test-results/junit.xml`, `Q3-Shadow-DOM-Automation/tests/test-results/results.json`.

---

# Section B — Technical Questions (Q4–Q20)

### Q4. Architectural Critique: Cascading Drift in Multi-Agent Synthesis Pipelines

1. **Structural vulnerability:** Agent B treats Agent A's live output as the expected behavior instead of comparing it with an independent specification. Any defect introduced by Agent A therefore becomes the baseline for Agent B's tests. Agent C then validates that the generated tests pass, but does not establish that they test the required behavior. All three agents can trust the same corrupted lineage, so drift compounds without an independent witness.

2. **External validation layer:** Maintain a version-controlled contract outside the agent loop, such as OpenAPI schemas, database migration diffs, and invariant or property-based tests. Before merge, compare Agent B's generated tests with that fixed contract. A deterministic rules engine should reject assertions that contradict the contract, even when the observed runtime behavior agrees with them.

### Q5. Log File Analysis: GC Leaks & Microtask Starvation

1. **Sequence:** Socket buffer overflow stops reads, leaving promises awaiting those reads unresolved. Their closures accumulate in the microtask queue and remain reachable because the promises are pending. Each closure retains buffers and request objects, increasing heap usage. Frequent mark-and-compact garbage collection cannot reclaim the reachable closures, so allocation eventually fails and the process aborts.

2. **Why E2E checks miss it:** A normal end-to-end test usually exercises one user at low concurrency. The socket buffer does not saturate, and the microtask queue does not accumulate meaningfully. The failure is load-dependent, so a green functional report proves correctness only at low throughput—not stability under production-scale concurrency.

### Q6. AI Code Safety Review & Prompt Engineering Mitigation

1. **Exploit path:** The function interpolates `tenant_id`, `target_metric`, and `filtering_date` directly into the SQL `WHERE` clause. A caller controlling `tenant_id` can inject a `UNION SELECT` or an `OR '1'='1'` expression, bypassing the tenant filter. Because the query is neither parameterized nor validated, this can expose data across tenants.

2. **Rewritten system prompt:** “Generate SQL access functions only with driver-level parameterized queries. Never use formatting, f-strings, concatenation, or literal substitution for user-controlled values. Validate types before binding. Include a unit test proving that the query text contains no interpolated literal. Reject and regenerate any function that violates parameterization.”

### Q7. Flaky Test Code Review & Clock-Drift Desynchronization

1. **Why it's flaky:** A fixed 15-second sleep assumes that wall-clock elapsed time corresponds to application readiness. Shared or virtualized runners can suffer CPU steal time and noisy-neighbor scheduling, making the wait too short or unnecessarily long. Clock drift across containers can also desynchronize measurements. A static wait cannot guarantee deterministic timing.

2. **Refactor:** Remove the sleep. Wait on the observable state, for example:

```javascript
await page.locator('.transaction-complete-toast')
  .waitFor({ state: 'visible', timeout: 5000 });
```

For reload branches, use bounded retries with exponential backoff. Assertions should react to DOM state transitions rather than assumed elapsed time.

### Q8. Systems Concurrency & Connection Pool Leak Mechanics

1. **Profiling strategy:** Capture database slow-query and lock logs during the failure window. Correlate HikariPool wait-time spikes with JVM thread dumps from the same timestamp. Blocked-on-I/O suggests locking; CPU-starved or context-switch queued threads suggest exhaustion. Compare configured pool size and thread count with available cores. Repeat the load with a larger pool; disappearance of the timeout indicates pool exhaustion or ratio misconfiguration rather than locking.

2. **Metrics needed:** HikariCP active, idle, and pending connection counts; acquisition wait-time percentiles; database lock-wait time and blocked-session counts; and JVM thread states such as runnable, blocked, and waiting.

### Q9. Operational Ambiguity: Headless CSS Layout Tree Collapses

1. **Why it slips through:** A CSS-in-JS rendering failure can halt layout without throwing a JavaScript exception, changing HTTP status, or failing a DOM-presence assertion. Automation that checks only response codes or node existence sees a successful request and passes, even when the page renders blank.

2. **Fix:** Add a visual or layout validation layer. Before declaring success, verify a nonzero computed height with `getBoundingClientRect()`, non-empty paint regions, and a fired Paint Timing signal such as `first-contentful-paint`. Use pixel or perceptual-hash regression comparison against a baseline to detect blank renders that structural assertions cannot identify.

### Q10. Next-Generation Agentic Loops: Autonomous Cascading Loops

1. **Isolation design:** Give the agent write access only inside a sandboxed, git-worktree-isolated environment with infrastructure-enforced CPU, time, and branch quotas. Route commit and branch actions through rate limiting and a mandatory human or CI approval gate. The agent may propose changes, but it must not directly push to shared infrastructure.

2. **Hallucination-loop telemetry:** Monitor branch/commit creation rate, diff similarity across iterations, repeated identical error signatures after multiple fix attempts, and compute or token spend against a rolling baseline. Any threshold breach should automatically suspend write access for review.

### Q11. AST-Driven Test Selection Frameworks

1. **System logic:** Parse each commit's AST diff to identify changed functions and modules. Walk a coverage-instrumented call graph from each changed node to collect directly and transitively dependent test IDs. Run only that subset instead of the full suite.

2. **Avoiding coverage gaps:** Include network and API contract boundaries in the dependency graph, not only in-process calls. Maintain a critical-path allowlist of integration tests that always run. Schedule a full-suite run nightly to catch mappings missed by the AST analysis.

### Q12. Self-Healing Testing Engines: Structural Neighbor Analysis

1. **Algorithmic failure:** The engine treated visual or structural proximity as semantic identity. It optimized for the closest match without requiring sufficient confidence before performing a potentially destructive action.

2. **Confirmation protocol:** Combine weighted Levenshtein distance, DOM structural-neighbor similarity, and semantic attributes such as accessible label, role, and text. Require a high combined-confidence threshold before healing. Tag destructive elements, including delete, wipe, and confirmation controls. A healed match against one of these elements requires human confirmation or a second independent locator match. Never self-heal an unconfirmed destructive action.

### Q13. Model Context Protocol Sandboxing: Zero-Trust Schema

**Task:** Rewrite the JSON for a read-only tool that returns the last 150 lines of a validated log filename inside an approved directory.

```json
{
  "name": "read_recent_logs",
  "input_schema": {
    "type": "object",
    "properties": {
      "log_filename": {
        "type": "string",
        "pattern": "^[A-Za-z0-9_-]+\\.log$"
      }
    },
    "required": ["log_filename"],
    "additionalProperties": false
  },
  "execution_policy": {
    "allowed_base_path": "/var/app/logs/approved/",
    "resolved_command": "tail -n 150 -- {allowed_base_path}{log_filename}",
    "shell": "none",
    "filesystem_access": "read_only",
    "disallowed_substrings": ["&&", "||", ";", "|", "`", "$(", "..", "~"],
    "max_output_bytes": 65536
  }
}
```

The filename is the only user-controlled value, and strict validation prevents paths, operators, and traversal. The command template contains no user-controlled operator position.

### Q14. Systems Scalability: Asynchronous Log Ingestion

1. **Architecture:** Place a message broker such as Kafka or RabbitMQ before the endpoint. The API validates a payload, publishes a reference, and immediately returns `202 Accepted`. Auto-scaled worker pools consume at a controlled rate. Large binary blobs, such as screenshots, go directly to object storage; the queue carries only a pointer.

2. **Protecting downstream limits:** Apply backpressure and rate limiting between workers and the LLM provider. Use token-bucket queues and small-request batching. Deduplicate payloads before LLM calls. Route database writes through a pooled write-behind cache or a read replica, preventing worker concurrency from exhausting the primary database pool.

### Q15. Distributed Tracing & Cascade Failures

1. **Root cause:** Span 5, the `LedgerDB UPDATE`, is the actual failure point: `Lock Wait Timeout Exceeded` occurs there. The failure cascades through Span 3 (`LedgerEngine`) and Span 1 (`API-Gateway`).

2. **Correlation tokens:** Generate a trace ID at the API-Gateway span and propagate it through W3C `traceparent` request headers. Each downstream span carries the trace ID and parent-span ID, allowing the causal chain to be reconstructed across container boundaries.

3. **Triage note to DB team:** “Payment transfer at `/v5/payment/process` fails with Lock Wait Timeout on `UPDATE user_accounts ... WHERE id=92` (2043ms). Concurrent transactions likely contend for the same row lock. Confirm isolation level, check whether `SELECT ... FOR UPDATE` is held unnecessarily, consider optimistic concurrency with a version column, and lower the lock-wait alert threshold.”

### Q16. Cognitive Prompt Critiques

1. **Critique:** Resending full history does not create a cumulative constraint model. The model pattern-matches the latest vague complaint in isolation, then narrows scope reactively. Failed attempts and imprecise descriptions accumulate in context, so the model iterates without a concrete test case.

2. **Restructured prompt:** “You are a regex and parsing engineer. Given log lines with an optional ISO 8601 timestamp followed by deeply nested JSON, first match the optional timestamp. Because regex cannot balance arbitrary nesting, use a stack-based bracket-counting scanner to extract complete JSON blocks. Provide three example log lines with expected JSON and explicitly state that pure regex cannot handle arbitrary nesting depth.”

### Q17. Quality Engineering Blueprint: Healthcare Portal

1. **Resource allocation:** Prioritize Application Security and API Functional testing because PHI exposure is the highest-stakes failure mode. Next, prioritize Consumer-Driven Contract testing for wearable integrations, then Load testing for real-time throughput. Keep Unit and Visual Regression testing lightweight and integrated into continuous CI.

2. **Distinct roles:** Unit tests verify code logic. Application Security tests enforce PHI encryption, authentication, and access control. Consumer-Driven Contracts protect device/API compatibility. API Functional tests verify business workflows. Visual Regression protects clinician-facing UI accuracy. Load tests validate concurrent device-stream ingestion. Each tier detects failure classes that the others cannot reliably cover.

### Q18. OpenAPI Specification Boundary Exploitation

1. **Attack vectors to generate:** Send invalid enum values for `targetRegion`; boundary values for `tenantId` and `transactionAmount`; type-coercion attempts such as strings where integers are required; undeclared properties; malformed `accountPasscode`; and deeply recursive `metadataPayload` or `childTag` chains.

2. **Required validations:** Reject undeclared properties, enforce strict types without string-to-number coercion, and validate maximum lengths and patterns before processing. Apply a server-side recursion-depth limit and a bounded parser guard. Deeply nested input should return a controlled `400`, not crash the service.

### Q19. Automated Quality Release Sign-Off Gates (compulsory, ungraded)

1. **Architecture:** A rules engine should ingest structured metrics from coverage tools, test runners, SCA scanners, and issue trackers. It evaluates predefined thresholds and weighted rules, then emits an explainable Go/No-Go decision with an audit log identifying every triggering metric.

2. **Weighting logic:** Treat coverage as informational rather than a sole gate. Give integration-test regression trends high weight. Make critical or high security findings automatic hard blocks. Use affected-module bug severity as a rules-based veto. A critical signal forces rollback; other signals combine into a configurable weighted score.

### Q20. Closed-Loop Observability

1. **Linking prod to pre-deployment:** Export production APM and error data into a shared metrics pipeline or feature store. Before load tests run, query recent traffic distribution and error hotspots, then weight synthetic scenarios toward observed failures. This closes the loop between tested behavior and real production risk.

2. **Setup:** An observability-driven orchestrator subscribes to production alerts and endpoint error-rate spikes. When a hotspot appears, it triggers targeted staging chaos tests with added latency or dependency failures, scales them toward observed peak traffic, and prioritizes those paths in the CI queue for later builds.

---

# Q21 — Technical Article

**Source File:** `Q21-Technical-Article/Defeating-the-Flakiness-Monster.md`  
**Verified Word Count:** 1,175 whitespace-delimited words (1,187 alphanumeric tokens; 988 prose-only words — strictly within 750–1,500 words).

## Defeating the Flakiness Monster: A Deep Dive into State Polling, Explicit Synchronizations, and Memory Leak Identifications inside Micro-Frontend Automation

End-to-end test flakiness rarely comes from broken assertions. In modern micro-frontend architectures, tests fail intermittently because the browser runs asynchronous module loading, decentralized state updates, and frame rendering independently of the test runner's timeline. Replacing arbitrary delays with bounded state polling, explicit synchronization barriers, and automated memory leak detection turns flaky suites into deterministic engineering signals.

### Micro-Frontend Automation Architecture

A micro-frontend (MFE) application splits one user interface across a host container (app shell) and multiple independently built remote modules, such as navigation, checkout, or analytics widgets. Unlike a monolith with a single boot sequence, an MFE shell coordinates staggered lifecycles:

1. **Shell Bootstrap:** The container loads routing rules and shared runtime dependencies (for example, Module Federation or import maps).
2. **Remote Hydration:** Remotes fetch JavaScript chunks, register custom elements or shadow roots, and initialize isolated state stores at different speeds.
3. **Cross-Boundary Messaging:** Remotes exchange state via `CustomEvent` buses, shared stores, or WebSocket streams without exposing one global readiness promise.
4. **Mount and Unmount Transitions:** Route navigation tears down one remote and mounts another inside the same long-lived browser context.

From an automation standpoint, an MFE page behaves like a distributed system inside one browser tab. A route change can satisfy `networkidle` before a remote finishes hydrating its Shadow DOM, or a background WebSocket update can shift coordinates mid-click. Reliable automation therefore requires synchronizing on committed state rather than elapsed time.

### Bounded State Polling vs. Fixed Sleeps

The common reaction to timing races is adding fixed sleeps (`waitForTimeout`). Static delays fail in two ways: they slow down every run when hydration is fast, and they still flake under CI CPU contention when rendering takes longer than the fixed wait.

**State polling** replaces blind waiting with short, bounded checks against an observable condition until the target state holds or a timeout expires. Effective polling follows three principles:

- **Poll semantic user contracts:** Assert on accessible roles, `aria-busy="false"`, visible text, or canvas pixels rather than volatile generated CSS classes.
- **Keep probes side-effect free:** Repeated checks must only read DOM, accessibility, or telemetry state without mutating the application.
- **Bound retries strictly:** Enforce a timeout or circuit-breaker limit so real regressions fail promptly with clear diagnostics.

```javascript
async function waitForWidgetReady(page, regionName, timeoutMs = 5000) {
  const region = page.getByRole('region', { name: regionName });
  await region.waitFor({ state: 'visible', timeout: timeoutMs });

  await page.waitForFunction(
    (name) => {
      const el = document.querySelector(`[role="region"][aria-label="${name}"]`);
      return Boolean(
        el &&
          el.getAttribute('aria-busy') !== 'true' &&
          el.getAttribute('data-hydrated') === 'true'
      );
    },
    regionName,
    { timeout: timeoutMs, polling: 'raf' }
  );
}
```

Using `polling: 'raf'` aligns checks with `requestAnimationFrame` paint cycles instead of burning CPU on tight timers.

### Explicit Synchronizations Across Async Boundaries

Polling alone still struggles when UI passes through transient intermediate states, such as an element painting before click handlers bind or a stale WebSocket message arriving after a newer user action. **Explicit synchronization** eliminates these races using deterministic lifecycle boundaries:

1. **Hydration Readiness Signals:** Remotes flip `aria-busy="false"` or emit a custom lifecycle event only after listeners and child components finish mounting.
2. **Monotonic Sequence Gates:** Streaming remotes tag updates with monotonic `epoch` and `seq` numbers, allowing the UI and test suite to reject stale frames and wait for `paintedSeq >= targetSeq`.
3. **Browser Paint Commitment:** For Canvas or WebGL views, synchronizing across `requestAnimationFrame` guarantees the GPU frame actually reached the screen before sampling pixels.
4. **Pre-Action Event Cursors:** Recording a monotonic telemetry cursor *before* clicking prevents races where fast local responses resolve before an async listener attaches.

```javascript
const cursor = await page.evaluate(() => window.__mfeTelemetry.getCursor());
await page.getByRole('button', { name: 'Apply Filter' }).click();

await page.waitForFunction(
  (minSeq) => window.__mfeTelemetry.hasEvent('filter_committed', minSeq),
  cursor,
  { timeout: 4000 }
);
```

### Identifying Memory Leaks in Micro-Frontend Automation

Because MFEs dynamically mount and unmount independent bundles inside one tab, teardown bugs accumulate silently across long test sessions. Common MFE leak patterns include:

- **Orphaned Global Listeners:** A remote subscribes to `window`, `document`, or an event bus on `mount()` without unsubscribing on `unmount()`.
- **Uncleaned Timers and Loops:** Background `setInterval`, WebSocket reconnect timers, or `requestAnimationFrame` loops keep closures alive after unmount.
- **Detached DOM Subtrees:** Retained event callbacks or store selectors prevent garbage collection of removed nodes and Shadow DOM hosts.

Tests can use Chromium DevTools Protocol (CDP) metrics to detect retention trends across repeated mount/unmount cycles after forced garbage collection:

```javascript
async function sampleMemoryAcrossCycles(page, cycles = 10) {
  const client = await page.context().newCDPSession(page);
  await client.send('Performance.enable');

  const samples = [];
  for (let i = 0; i < cycles; i += 1) {
    await page.getByRole('tab', { name: 'Analytics Remote' }).click();
    await page.getByRole('region', { name: 'Analytics Panel' }).waitFor({ state: 'visible' });

    await page.getByRole('tab', { name: 'Overview Shell' }).click();
    await page.getByRole('region', { name: 'Overview Panel' }).waitFor({ state: 'visible' });

    await client.send('HeapProfiler.collectGarbage');
    const { metrics } = await client.send('Performance.getMetrics');
    const read = (name) => metrics.find((m) => m.name === name)?.value ?? 0;

    samples.push({
      cycle: i + 1,
      jsHeapBytes: read('JSHeapUsedSize'),
      domNodes: read('Nodes'),
      listeners: read('JSEventListeners')
    });
  }
  return samples;
}
```

Comparing warmed-up baseline cycles (such as cycles 2–3) against later cycles (8–10) highlights steady growth in `domNodes`, `JSEventListeners`, or post-GC `JSHeapUsedSize` while avoiding false alarms from initial lazy chunk caching.

### Engineering Trade-Offs

- **Polling Frequency vs. CPU Budget:** Aggressive millisecond polling lowers reaction latency but competes with app rendering on shared CI workers. Matching polling to `requestAnimationFrame` or using event-driven barriers protects CPU headroom.
- **Test Telemetry vs. Coupling:** Lightweight public contracts (`aria-busy`, accessible roles, read-only sequence numbers) avoid brittle selectors without exposing private internal stores. Avoid reaching into unexported framework internals that break during minor library upgrades.
- **Metric Trends vs. Full Heap Snapshots:** Reading `Performance.getMetrics` adds only a few milliseconds per cycle, making it practical in regular pull-request gates. Full `HeapProfiler.takeHeapSnapshot` captures pinpoint object retainer paths for debugging, but its serialization cost fits scheduled nightly checks better than every commit.
- **Mocked Isolation vs. Integration Realism:** Stubbing remotes simplifies timing but masks shared-bus races and unmount leaks. Run fast component tests per remote, and reserve MFE integration checks for real shell-to-remote transitions.

### Reliability and Performance

Combining bounded state polling, explicit synchronization barriers, and memory leak probes improves both stability and speed: assertions wait on verified hydration, paint, and sequence state rather than optimistic timers, while removing static sleeps and tracking DOM/listener retention prevents gradual renderer slowdown across long CI suites. Defeating flakiness in micro-frontends requires treating the browser as an asynchronous distributed runtime: wait explicitly on committed state, bound every retry, and verify that every unmounted remote releases its memory cleanly.

---

# Q22 — Portfolio & Live Project Details

**Source Files:** `Q22-Portfolio/index.html` (static portfolio site) & `Q22-Portfolio/PORTFOLIO-SUBMISSION.md`

### Candidate Profile Summary

- **Full Name:** `Gaddam Roshini Krishna Sri`
- **Email:** `roshinikrishnasri@gmail.com`
- **LinkedIn:** `https://www.linkedin.com/in/roshini-krishnasri/`
- **Resume:** `https://drive.google.com/file/d/1Cbn2MjCbxQ-bFZ9lgX5pVQDEWc0Fs8o8/view?usp=sharing`
- **GitHub:** `https://github.com/RoshiniKrishnasri`
- **LeetCode:** `[INSERT LEETCODE PROFILE URL]`
- **Portfolio Website:** `[INSERT PORTFOLIO URL OR N/A]`

### Technical Projects

| Project | Source Code URL | Live / Drive Folder Link | Highlights |
| --- | --- | --- | --- |
| **Assignment Repo (Q1–Q3)** | `https://github.com/RoshiniKrishnasri/Frugal-Testing-AI-Native-Software-Engineer-Intern-Assignment` | Q1: https://drive.google.com/drive/folders/19xtebJ3bvdSWdMXev7qtKHh4R_8-kxYM<br>Q2: https://drive.google.com/drive/folders/1KbOZE_rpisi-O_yGtnQsMMWbUDY3UGgZ<br>Q3: https://drive.google.com/drive/folders/1B142ACUlI0gpPUeaR2Oh74XHe6oFLhQE | 29/29 automated tests passing across Q1–Q3 (`17` Q1, `7` Q2, `5` Q3) |
| **`[INSERT PROJECT 2 TITLE]`** | `[INSERT GITHUB REPO URL]` | `[INSERT LIVE PROJECT URL]` | `[INSERT ARCHITECTURE & TESTING SUMMARY]` |
| **`[INSERT PROJECT 3 TITLE]`** | `[INSERT GITHUB REPO URL]` | `[INSERT LIVE PROJECT URL]` | `[INSERT ARCHITECTURE & TESTING SUMMARY]` |

---

# Q23 — Video CV Submission & Script Reference

**Source File:** `Q23-Video-CV/VIDEO-CV-SCRIPT.md`  
**Verified Script Length:** 338 spoken words (~2.41 minutes at ~140 wpm)  
**Video CV Link:** `[INSERT Q23 VIDEO CV LINK]`

### Video CV Outline (4 Questions)
1. **Introduction & Background:** Candidate intro (`Roshini Krishnasri`), degree/current role placeholder, and full-stack / automation engineering focus.
2. **Why AI-Native Software Engineering & Frugal Testing:** Shifting from brittle selectors and fixed timers to observable, resilient automation.
3. **Practical Problem-Solving Walkthrough (Q1–Q3):** Summary of Canvas rAF sync & circuit breaker (Q1), HMAC-SHA512 & replay hash chaining (Q2), and open vs. closed Shadow DOM accessibility refactoring (Q3).
4. **Strengths, Learning Mindset & Closing:** Systematic debugging, modular code backed by real tests, and a `[INSERT ONE REAL SKILL OR PERSONAL PROJECT]` placeholder.

*(Note: Verify the four `[Prompt 1]`–`[Prompt 4]` headers and `[INSERT ...]` placeholders in `Q23-Video-CV/VIDEO-CV-SCRIPT.md` against the exact Q23 wording in your assignment PDF before recording.)*
