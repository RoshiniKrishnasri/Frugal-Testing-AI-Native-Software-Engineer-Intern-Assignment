/**
 * Browser-side JavaScript Shadow DOM pathfinder and locator diagnostics.
 * Explicitly traverses open shadowRoot boundaries recursively and records
 * every closed shadow boundary encountered (where element.shadowRoot === null).
 */

export function inspectShadowDomTree(rootNode = document.body) {
  const openNodes = [];
  const closedBoundaries = [];
  const accessibleControls = [];

  function walk(node, pathSegments) {
    if (!node) return;
    const children = node.children ? Array.from(node.children) : [];

    for (const el of children) {
      const tag = el.tagName.toLowerCase();
      const nextPath = [...pathSegments, tag];
      const isCustomElement = tag.includes('-');
      const role = el.getAttribute('role') || inferImplicitRole(el);
      const ariaLabel = el.getAttribute('aria-label') || el.textContent?.trim().slice(0, 48) || '';

      if (role && ['button', 'textbox', 'searchbox', 'combobox', 'region', 'status', 'list', 'listitem'].includes(role)) {
        accessibleControls.push({
          tag,
          role,
          name: ariaLabel,
          path: nextPath.join(' >> '),
          volatileClass: el.className || null
        });
      }

      if (el.shadowRoot) {
        openNodes.push({
          host: tag,
          mode: 'open',
          path: nextPath.join(' >> ')
        });
        walk(el.shadowRoot, [...nextPath, '#shadow-root(open)']);
      } else if (isCustomElement) {
        // Custom element has no accessible shadowRoot -> sealed closed shadow boundary.
        closedBoundaries.push({
          host: tag,
          id: el.id || null,
          mode: 'closed-or-unattached',
          shadowRootValue: el.shadowRoot,
          path: nextPath.join(' >> '),
          reason: 'element.shadowRoot is null — cannot traverse internal DOM nodes directly'
        });
      }

      // Continue walking light DOM children (including slotted elements)
      walk(el, nextPath);
    }
  }

  walk(rootNode, ['body']);

  return {
    openShadowCount: openNodes.length,
    closedBoundaryCount: closedBoundaries.length,
    openNodes,
    closedBoundaries,
    accessibleControls
  };
}

function inferImplicitRole(el) {
  const tag = el.tagName.toLowerCase();
  if (tag === 'button') return 'button';
  if (tag === 'select') return 'combobox';
  if (tag === 'input') {
    const type = (el.getAttribute('type') || 'text').toLowerCase();
    return type === 'search' ? 'searchbox' : 'textbox';
  }
  return null;
}
