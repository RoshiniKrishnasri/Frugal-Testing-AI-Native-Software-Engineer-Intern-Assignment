# Q3 — Sealed Closed-Boundary Shadow DOM Pathfinding & Accessibility Tree Refactoring

## Architectural Overview

Modern Web Components isolate styles and markup inside Shadow DOM roots. Automation frameworks like Playwright handle **`mode: 'open'`** and **`mode: 'closed'`** very differently:

| Boundary Type | `host.shadowRoot` | Playwright `getByRole` / `ariaSnapshot` | JS Recursive Walker | Testability Strategy |
| --- | --- | --- | --- | --- |
| **Nested Open Shadow DOM** (`mode: 'open'`) | `ShadowRoot` object | Automatically pierces open roots | Traverses recursively via `el.shadowRoot` | Use semantic ARIA roles/labels (`getByRole`, `getByLabel`, `ariaSnapshot`) to avoid volatile CSS classes |
| **Sealed Closed Shadow DOM** (`mode: 'closed'`) | `null` | **Cannot directly traverse** internal closed shadow nodes | Stops at host boundary (`shadowRoot === null`) | Document hard limitation honestly; refactor accessibility surface via `ElementInternals`, `delegatesFocus`, and `<slot>` projection |
| **Accessibility-Refactored Closed Component** (`mode: 'closed', delegatesFocus: true`) | `null` (still sealed) | Works cleanly via host `ElementInternals` + projected `<slot>` controls | Host `shadowRoot` still `null`, projected light children accessible | Recommended production pattern: keep internal layout private while keeping interactive controls semantic |

---

## Pathfinding & Accessibility Refactoring Pseudocode

### 1. Recursive Open-Shadow Pathfinding (Respecting Closed Boundaries)

```text
FUNCTION walkShadowDom(node, path):
  FOR EACH child IN node.children:
    childPath <- path + [child.tagName]

    IF hasAccessibleRole(child):
      RECORD accessibleNode(role, accessibleName, childPath)

    IF child.shadowRoot IS NOT NULL:          // mode === 'open'
      RECORD openBoundary(child.tagName, childPath)
      walkShadowDom(child.shadowRoot, childPath + ['#shadow-root(open)'])
    ELSE IF isCustomElement(child.tagName):    // mode === 'closed' or unattached
      // HONEST BOUNDARY: Do NOT attempt unsafe prototype monkey-patching in tests.
      RECORD closedBoundary(child.tagName, childPath, shadowRoot = NULL)

    // Traverse light DOM children (including slotted controls in refactored components)
    walkShadowDom(child, childPath)
```

### 2. Accessibility-First Locator Resolution (Resistant to Volatile CSS Classes)

```text
FUNCTION locateResilientControl(page, targetRole, targetName):
  // NEVER rely on generated class selectors such as ".dyn-btnAuth-e1-x9k2a1"
  // 1. Prefer Playwright's supported ARIA locator engine across open shadow roots & slotted trees:
  locator <- page.getByRole(targetRole, { name: targetName })
  IF locator.count() > 0:
    RETURN locator

  // 2. Fallback JS pathfinder over open shadowRoot boundaries by semantic attributes:
  handle <- evaluateInPage(walkShadowDomAndMatch(role = targetRole, name = targetName))
  IF handle IS NOT NULL:
    RETURN handle

  // 3. If target resides inside an unrefactored closed shadowRoot:
  //    Direct DOM traversal is impossible by design.
  //    Remediation: Refactor component with ElementInternals + accessible <slot> controls.
  THROW BoundaryEncapsulationError("Target sealed behind closed Shadow DOM; refactor accessibility surface")
```

### 3. Accessibility Tree Refactoring Pattern for Closed Shadow Components

```text
CLASS RefactoredClosedWidget EXTENDS HTMLElement:
  PRIVATE #shadow = this.attachShadow({ mode: 'closed', delegatesFocus: true })
  PRIVATE #internals = this.attachInternals()

  CONSTRUCTOR():
    #internals.role = 'region'
    #internals.ariaLabel = 'Refactored Key Rotation Control'
    #internals.ariaValueText = 'Generation 0'

  RENDER():
    // Internal layout, styling, and private state stay strictly sealed inside #shadow:
    #shadow.innerHTML = `
      <div class="private-sealed-frame">
        <slot name="controls"></slot>   <!-- Accessible inputs/buttons projected here -->
        <slot name="status"></slot>     <!-- role="status" live updates projected here -->
      </div>
    `
```

---

## Why This Matters

- Attempting to bypass closed Shadow DOM in production automation by monkey-patching `Element.prototype.attachShadow` alters application runtime behavior and fails under strict CSP or pre-loaded bundles.
- Standard Playwright APIs (`getByRole`, `getByLabel`, `locator.ariaSnapshot()`, `locator.ariaSnapshotJSON()`, `expect(locator).toMatchAriaSnapshot()`) work reliably across **open** nested Shadow DOM even when CSS classes mutate every render, and seamlessly automate **closed** Shadow DOM components once refactored with semantic host attributes (`role`, `aria-label`) + `ElementInternals` + `<slot>` projections.
- **Empirical Tooling Finding:** Setting `this.#internals.role = 'region'` via `ElementInternals` updates the browser's internal C++ accessibility tree, but does **not** reflect onto the host element's DOM `role` attribute — meaning Playwright's DOM-based `getByRole()` requires explicit host attribute reflection (`this.setAttribute('role', 'region')`) in `connectedCallback()` alongside `ElementInternals`.
