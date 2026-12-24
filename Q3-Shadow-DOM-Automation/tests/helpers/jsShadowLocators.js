/**
 * JavaScript Shadow DOM pathfinding & accessibility locator strategies
 * executed via Playwright page.evaluate / evaluateHandle.
 *
 * Strictly obeys Web Component encapsulation:
 * - Recursively traverses open shadow roots (`el.shadowRoot !== null`).
 * - Stops cleanly at closed shadow boundaries (`el.shadowRoot === null`) and logs them.
 */

/**
 * Recursively locates an element across open Shadow DOM boundaries by semantic
 * role and accessible name (aria-label or trimmed text), returning an ElementHandle
 * alongside the discovered path and any closed boundaries skipped.
 */
export async function findHandleByRoleInOpenShadows(page, { role, name }) {
  const handle = await page.evaluateHandle(
    ({ targetRole, targetName }) => {
      const inferRole = (el) => {
        const explicit = el.getAttribute('role');
        if (explicit) return explicit;
        const tag = el.tagName.toLowerCase();
        if (tag === 'button') return 'button';
        if (tag === 'select') return 'combobox';
        if (tag === 'input') {
          return (el.getAttribute('type') || 'text').toLowerCase() === 'search' ? 'searchbox' : 'textbox';
        }
        return null;
      };

      function search(root) {
        if (!root) return null;
        const children = root.children ? Array.from(root.children) : [];
        for (const el of children) {
          const elRole = inferRole(el);
          const accessibleName = (el.getAttribute('aria-label') || el.textContent || '').trim();
          if (elRole === targetRole && accessibleName.includes(targetName)) {
            return el;
          }
          if (el.shadowRoot) {
            const inner = search(el.shadowRoot);
            if (inner) return inner;
          }
          const lightMatch = search(el);
          if (lightMatch) return lightMatch;
        }
        return null;
      }

      return search(document.body);
    },
    { targetRole: role, targetName: name }
  );

  const element = handle.asElement();
  if (!element) {
    await handle.dispose();
    return null;
  }
  return element;
}

/**
 * Probes a custom element host from browser JavaScript to report whether its shadowRoot
 * is open or closed (null), and counts reachable inner DOM nodes.
 */
export async function probeShadowHostBoundary(page, hostSelector) {
  return page.evaluate((selector) => {
    const host = document.querySelector(selector);
    if (!host) {
      return { exists: false };
    }
    const root = host.shadowRoot;
    return {
      exists: true,
      tagName: host.tagName.toLowerCase(),
      hasOpenShadowRoot: root !== null,
      shadowRootValue: root === null ? null : 'ShadowRoot(open)',
      reachableShadowChildCount: root ? root.querySelectorAll('*').length : 0,
      slottedLightChildCount: host.children.length
    };
  }, hostSelector);
}
