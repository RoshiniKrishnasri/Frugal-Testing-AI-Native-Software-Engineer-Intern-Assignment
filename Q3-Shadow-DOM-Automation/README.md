# Q3 — Sealed Closed-Boundary Shadow DOM Pathfinding & Accessibility Tree Refactoring

Complete demonstration app and Playwright automation suite covering nested open Shadow DOM, volatile CSS class regeneration, closed Shadow DOM limitations, JavaScript pathfinding, and Accessibility Tree Refactoring.

## Structure

```text
Q3-Shadow-DOM-Automation/
├── package.json
├── docs/
│   └── PATHFINDING-AND-REFACTORING.md
├── frontend/
│   ├── package.json
│   ├── server.js                           # Static HTTP demo server (http://127.0.0.1:4300)
│   ├── index.html
│   ├── styles.css
│   └── js/
│       ├── main.js
│       ├── volatileCss.js                  # Epoch-scoped randomized CSS class generator
│       ├── shadowPathfinder.js             # Recursive open-shadow JS walker + closed-stop detector
│       └── components/
│           ├── openWorkspaceShell.js       # Level 1 open Shadow DOM host
│           ├── openFilterPanel.js          # Level 2 open Shadow DOM host
│           ├── openActionCard.js           # Level 3 open Shadow DOM host
│           ├── sealedClosedVault.js        # Unrefactored closed Shadow DOM (limitation demo)
│           └── refactoredClosedWidget.js   # Closed Shadow DOM refactored via ElementInternals + <slot>
└── tests/
    ├── package.json
    ├── playwright.config.js
    ├── helpers/
    │   └── jsShadowLocators.js
    └── specs/
        ├── open-shadow-dom.spec.js
        └── closed-shadow-limitation.spec.js
```

## Quick Start

Optional environment variables are documented in [frontend/.env.example](./frontend/.env.example) (`HOST`, `PORT`).

```bash
cd tests && npm install
cd ..
npm start    # Serves frontend at http://127.0.0.1:4300
npm test     # Runs Playwright accessibility & boundary test suite
npm run report
```
