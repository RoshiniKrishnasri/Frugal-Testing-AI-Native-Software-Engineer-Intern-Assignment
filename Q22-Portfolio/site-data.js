/**
 * Single source of truth for Q22 Portfolio data.
 * Replace "[INSERT ...]" placeholder fields with your verified personal details
 * before deploying to GitHub Pages. Never commit private phone numbers here.
 */

export const PROFILE = {
  fullName: 'Gaddam Roshini Krishna Sri',
  displayName: 'Roshini Krishnasri',
  headline: 'Software & Quality Automation Engineer — Deterministic Testing, API Security & Web Architecture',
  bio: 'Focused on building observable full-stack web applications and resilient, event-driven test automation across HTML5 Canvas, cryptographic REST APIs, and Shadow DOM Web Components.',
  location: '[INSERT CITY, COUNTRY]',
  education: '[INSERT DEGREE & INSTITUTION]',
  email: 'roshinikrishnasri@gmail.com',
  links: {
    github: 'https://github.com/RoshiniKrishnasri',
    assignmentRepo:
      'https://github.com/RoshiniKrishnasri/Frugal-Testing-AI-Native-Software-Engineer-Intern-Assignment',
    linkedin: 'https://www.linkedin.com/in/roshini-krishnasri/',
    resume: 'https://drive.google.com/file/d/1Cbn2MjCbxQ-bFZ9lgX5pVQDEWc0Fs8o8/view?usp=sharing',
    leetcode: '[INSERT LEETCODE PROFILE URL]',
    videoCv: '[INSERT Q23 VIDEO CV LINK]'
  }
};

export const VERIFICATION_METRICS = [
  { label: 'Automated Checks Passed', value: '29 / 29', detail: 'Q1 (17) · Q2 (7) · Q3 (5)' },
  { label: 'Dependency Audit', value: '0 Vulns', detail: '5 npm trees audited' },
  { label: 'Technical Article (Q21)', value: '1,175 words', detail: 'Micro-Frontend Flakiness' },
  { label: 'Technical Scenarios', value: 'Q4 – Q20', detail: 'Architecture & Security' }
];

export const PROJECTS = [
  {
    id: 'q1-canvas',
    code: 'Q1',
    title: 'Dynamic HTML5 Canvas State Drift & Async Race Interception',
    category: ['browser', 'architecture'],
    statusBadge: '17 / 17 Tests Passed',
    summary:
      'Full-stack WebSocket simulation and Canvas 2D lab demonstrating deterministic Playwright automation under configurable latency, jitter, stale frames, repaint stalls, and malformed state injection.',
    stack: ['Node.js', 'WebSocket (ws)', 'HTML5 Canvas 2D', 'requestAnimationFrame', 'Playwright'],
    highlights: [
      'Synchronizes hover, click, and drag-and-drop assertions via requestAnimationFrame paint barriers and RGB getImageData sampling (zero fixed waitForTimeout sleeps).',
      'Enforces monotonic epoch/seq stale-frame filtering, optimistic local drag locks, and finite-math validation rejecting NaN, Infinity, null, and OOB payloads.',
      'Protects the renderer with a 3-state Circuit Breaker (CLOSED -> OPEN -> HALF_OPEN -> CLOSED) featuring a 3-second sliding failure window.'
    ],
    modules: [
      'backend/src/server.js, simulation.js, networkEmulator.js, stateValidator.js',
      'frontend/js/canvasRenderer.js, frameSync.js, stateManager.js, circuitBreaker.js, mathValidator.js',
      'tests/specs/canvas-automation.spec.js, latency-and-resilience.spec.js, malformed-state.spec.js'
    ],
    githubUrl:
      'https://github.com/RoshiniKrishnasri/Frugal-Testing-AI-Native-Software-Engineer-Intern-Assignment/tree/main/Q1-Canvas-Automation',
    driveUrl: 'https://drive.google.com/drive/folders/19xtebJ3bvdSWdMXev7qtKHh4R_8-kxYM',
    liveDemoUrl: '[INSERT LIVE DEMO URL OR LOCAL]'
  },
  {
    id: 'q2-replay',
    code: 'Q2',
    title: 'Cryptographic Replay Protection & SHA-512 Hash-Chain API',
    category: ['api', 'architecture'],
    statusBadge: '7 / 7 Tests Passed',
    summary:
      'Express mock payment transaction API enforcing constant-time HMAC-SHA512 authentication, single-use rotating challenge tokens, monotonic salt sequences, and tamper-evident SHA-512 hash chaining.',
    stack: ['Node.js', 'Express', 'node:crypto (HMAC-SHA512)', 'SHA-512 Hash Chain', 'Axios'],
    highlights: [
      'Issues dynamic X-Transaction-Id, 48-hex challenge tokens, timestamps, salt sequences, and genesis chain hashes on POST /api/transactions.',
      'Blocks exact replays, hex case-variant signatures, reused challenges, reused salts, stale sequences, and broken chain hashes with 409 Conflict.',
      'Validates signature authenticity before stateful sequence/challenge hints so unauthenticated probes return 401 without leaking state.'
    ],
    modules: [
      'server/src/server.js, config.js, cryptoUtils.js, replayStore.js',
      'server/src/routes/transactions.js',
      'tests/api-replay.test.js, helpers/clientCrypto.js, generate-report.js'
    ],
    githubUrl:
      'https://github.com/RoshiniKrishnasri/Frugal-Testing-AI-Native-Software-Engineer-Intern-Assignment/tree/main/Q2-API-Replay-Testing',
    driveUrl: 'https://drive.google.com/drive/folders/1KbOZE_rpisi-O_yGtnQsMMWbUDY3UGgZ',
    liveDemoUrl: '[INSERT LIVE DEMO URL OR LOCAL]'
  },
  {
    id: 'q3-shadow',
    code: 'Q3',
    title: 'Closed-Boundary Shadow DOM Pathfinding & ARIA Refactoring',
    category: ['browser', 'architecture'],
    statusBadge: '5 / 5 Tests Passed',
    summary:
      'Custom Web Components laboratory contrasting 3-level nested open Shadow DOM with volatile CSS classes against sealed closed Shadow DOM limits and semantic Accessibility Tree Refactoring.',
    stack: ['Web Components', 'Shadow DOM (Open/Closed)', 'ElementInternals', 'ARIA Snapshots', 'Playwright'],
    highlights: [
      'Proves resilience against runtime-randomized CSS class epochs using Playwright getByRole, getByLabel, ariaSnapshot, and recursive JS open-shadow pathfinding.',
      'Demonstrates truthfully that mode: "closed" sets host.shadowRoot === null and blocks direct DOM/Playwright piercing (count === 0).',
      'Restores full Playwright automation on closed components via reflected host roles, ElementInternals, delegatesFocus, and named <slot> projections.'
    ],
    modules: [
      'frontend/js/components/openWorkspaceShell.js, openFilterPanel.js, openActionCard.js',
      'frontend/js/components/sealedClosedVault.js, refactoredClosedWidget.js',
      'frontend/js/shadowPathfinder.js, volatileCss.js & docs/PATHFINDING-AND-REFACTORING.md'
    ],
    githubUrl:
      'https://github.com/RoshiniKrishnasri/Frugal-Testing-AI-Native-Software-Engineer-Intern-Assignment/tree/main/Q3-Shadow-DOM-Automation',
    driveUrl: 'https://drive.google.com/drive/folders/1B142ACUlI0gpPUeaR2Oh74XHe6oFLhQE',
    liveDemoUrl: '[INSERT LIVE DEMO URL OR LOCAL]'
  }
];

export const PLACEHOLDER_PROJECTS = [
  {
    title: '[INSERT PERSONAL PROJECT 1 TITLE]',
    tech: ['[INSERT TECH STACK]'],
    summary:
      '[Placeholder: Add a personal project from your resume/GitHub with its verified problem statement, architecture, and live/repo links in Q22-Portfolio/site-data.js.]',
    githubUrl: '[INSERT GITHUB REPO URL]',
    liveUrl: '[INSERT LIVE PROJECT URL]'
  },
  {
    title: '[INSERT PERSONAL PROJECT 2 TITLE]',
    tech: ['[INSERT TECH STACK]'],
    summary:
      '[Placeholder: Add a second personal project in Q22-Portfolio/site-data.js or remove this placeholder array before publishing.]',
    githubUrl: '[INSERT GITHUB REPO URL]',
    liveUrl: '[INSERT LIVE PROJECT URL]'
  }
];

export const SKILL_GROUPS = [
  {
    title: 'Browser & Accessibility Automation',
    items: [
      'Playwright Test (getByRole, getByLabel, ariaSnapshot, toMatchAriaSnapshot)',
      'requestAnimationFrame Paint Barriers & Canvas RGB Sampling',
      'Open/Closed Shadow DOM & ElementInternals',
      'CDP / Trace Failure Diagnostics'
    ]
  },
  {
    title: 'Backend, APIs & Security',
    items: [
      'Node.js (v22 ESM) & Express REST APIs',
      'WebSockets (ws) & Latency/Jitter Emulation',
      'HMAC-SHA512, SHA-512 Hash Chains & Nonce Replay Protection',
      'Axios Automated API Verification'
    ]
  },
  {
    title: 'Reliability & Engineering Practices',
    items: [
      'Three-State Circuit Breakers & Finite-Math Input Validation',
      'Event-Driven Synchronization (Zero Fixed Sleeps)',
      'Zero-Trust MCP Tool Schemas & SQL Parameterization Review',
      'Closed-Loop Observability & Release Gate Design'
    ]
  }
];

export const ARTICLE_INFO = {
  title:
    'Defeating the Flakiness Monster: A Deep Dive into State Polling, Explicit Synchronizations, and Memory Leak Identifications inside Micro-Frontend Automation',
  wordCount: '1,175 words',
  url: 'https://github.com/RoshiniKrishnasri/Frugal-Testing-AI-Native-Software-Engineer-Intern-Assignment/blob/main/Q21-Technical-Article/Defeating-the-Flakiness-Monster.md',
  keyTakeaways: [
    'Bounded, read-only state polling aligned with requestAnimationFrame (polling: "raf") instead of brittle waitForTimeout sleeps.',
    'Explicit synchronization via aria-busy hydration signals, monotonic epoch/seq gates, and pre-action telemetry event cursors.',
    'Automated mount/unmount memory leak detection using CDP Performance.getMetrics (JSHeapUsedSize, Nodes, JSEventListeners) and forced GC.'
  ]
};
