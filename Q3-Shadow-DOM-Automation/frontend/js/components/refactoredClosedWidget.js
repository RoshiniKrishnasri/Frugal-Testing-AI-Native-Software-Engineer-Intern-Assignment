/**
 * Accessibility-Refactored Closed Shadow DOM component (<refactored-closed-widget>).
 *
 * The shadow root remains strictly sealed (mode: 'closed', host.shadowRoot === null),
 * while testability is restored cleanly through Accessibility Tree Refactoring:
 *  1. ElementInternals (this.attachInternals()) exposes host role + ariaValueText/ariaDescription.
 *  2. delegatesFocus: true enables keyboard Tab traversal into the sealed host boundary.
 *  3. Named <slot> projections allow interactive controls & status output to participate
 *     in the accessible DOM/ARIA tree without exposing internal closed shadow layout nodes.
 */

import { makeVolatileClassMap } from '../volatileCss.js';

export class RefactoredClosedWidget extends HTMLElement {
  #shadow;
  #internals;
  #generation = 0;

  constructor() {
    super();
    this.#shadow = this.attachShadow({ mode: 'closed', delegatesFocus: true });
    this.#internals = this.attachInternals();
    this.#internals.role = 'region';
    this.#internals.ariaLabel = this.getAttribute('aria-label') || 'Refactored Key Rotation Control';
    this.#internals.ariaValueText = 'Generation 0';
  }

  connectedCallback() {
    // Reflect host ARIA landmark attributes so both native browser AXTree (ElementInternals)
    // and Playwright's DOM-based getByRole()/ariaSnapshot() recognize the host region.
    if (!this.hasAttribute('role')) {
      this.setAttribute('role', 'region');
    }
    if (!this.hasAttribute('aria-label')) {
      this.setAttribute('aria-label', 'Refactored Key Rotation Control');
    }
    this.#render();
    this.#bindSlottedEvents();
  }

  regenerateClasses() {
    this.#render();
    this.#bindSlottedEvents();
  }

  #bindSlottedEvents() {
    const rotateBtn = this.querySelector('#rotate-key-btn');
    const reasonInput = this.querySelector('#rotation-reason-input');
    const statusEl = this.querySelector('#refactored-status');

    if (!rotateBtn || rotateBtn.dataset.bound === 'true') return;
    rotateBtn.dataset.bound = 'true';

    rotateBtn.addEventListener('click', () => {
      this.#generation += 1;
      const reason = reasonInput?.value?.trim() || 'Default policy';
      const msg = `Vault Key Status: Rotated (Generation ${this.#generation} — ${reason})`;
      if (statusEl) {
        statusEl.textContent = msg;
      }
      this.#internals.ariaValueText = `Generation ${this.#generation}`;
      this.setAttribute('data-generation', String(this.#generation));
      this.#render();
    });
  }

  #render() {
    const cls = makeVolatileClassMap('refactored-closed-widget', ['frame', 'header', 'badge', 'slotArea']);

    this.#shadow.innerHTML = `
      <style>
        .${cls.frame} {
          border: 1px solid rgba(167, 139, 250, 0.45);
          border-radius: 8px;
          padding: 12px;
          background: #16142a;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .${cls.header} {
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 0.76rem;
          color: #cbd5e1;
        }
        .${cls.badge} {
          font-family: ui-monospace, Menlo, Consolas, monospace;
          color: #c4b5fd;
          font-size: 0.72rem;
        }
        .${cls.slotArea} {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
      </style>
      <div class="${cls.frame}">
        <div class="${cls.header}">
          <span>Private Closed Shadow Shell (shadowRoot === null)</span>
          <span class="${cls.badge}">Internal Key Gen #${this.#generation}</span>
        </div>
        <div class="${cls.slotArea}">
          <slot name="controls"></slot>
          <slot name="status"></slot>
        </div>
      </div>
    `;
  }
}

customElements.define('refactored-closed-widget', RefactoredClosedWidget);
