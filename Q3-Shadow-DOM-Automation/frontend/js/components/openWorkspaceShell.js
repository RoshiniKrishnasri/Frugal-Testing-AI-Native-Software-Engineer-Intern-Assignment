/**
 * Level 1 Open Shadow DOM shell (<open-workspace-shell>).
 * Wraps Level 2 <open-filter-panel> and forwards dynamic class regeneration.
 */

import { makeVolatileClassMap } from '../volatileCss.js';
import './openFilterPanel.js';

export class OpenWorkspaceShell extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
  }

  connectedCallback() {
    this.render();
  }

  regenerateClasses() {
    const panel = this.shadowRoot.querySelector('open-filter-panel');
    const query = panel?.shadowRoot?.querySelector('input')?.value ?? '';
    const tier = panel?.shadowRoot?.querySelector('select')?.value ?? 'all';
    this.render({ query, tier });
  }

  render(preserved = {}) {
    const cls = makeVolatileClassMap('open-workspace-shell', ['shell', 'heading', 'meta']);

    this.shadowRoot.innerHTML = `
      <style>
        .${cls.shell} {
          border: 1px solid #334155;
          border-radius: 9px;
          padding: 12px;
          background: #172033;
        }
        .${cls.heading} {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin: 0 0 6px;
          font-size: 0.86rem;
          color: #f8fafc;
        }
        .${cls.meta} {
          font-family: ui-monospace, Menlo, Consolas, monospace;
          font-size: 0.72rem;
          color: #4ade80;
        }
      </style>
      <div class="${cls.shell}" role="region" aria-label="Open Shadow Workspace">
        <div class="${cls.heading}">
          <strong>Level 1: &lt;open-workspace-shell&gt;</strong>
          <span class="${cls.meta}">open shadowRoot (3 levels)</span>
        </div>
        <open-filter-panel></open-filter-panel>
      </div>
    `;

    const panel = this.shadowRoot.querySelector('open-filter-panel');
    if (preserved.query !== undefined || preserved.tier !== undefined) {
      panel.queryValue = preserved.query || '';
      panel.tierValue = preserved.tier || 'all';
      panel.render();
    }
  }
}

customElements.define('open-workspace-shell', OpenWorkspaceShell);
