/**
 * Sealed Closed Shadow DOM component (<sealed-closed-vault>).
 * Intentionally seals its shadow root using attachShadow({ mode: 'closed' })
 * without storing or exposing any reference to the shadow root.
 *
 * Purpose: Empirically demonstrates the real boundaries and limitations of closed Shadow DOM
 * (host.shadowRoot === null, JS walkers stop at the host, Playwright DOM locators cannot pierce).
 */

import { makeVolatileClassMap } from '../volatileCss.js';

export class SealedClosedVault extends HTMLElement {
  #shadow;
  #unlocked = false;

  constructor() {
    super();
    // Sealed private field: inaccessible via element.shadowRoot or external JS.
    this.#shadow = this.attachShadow({ mode: 'closed' });
  }

  connectedCallback() {
    this.#render();
  }

  regenerateClasses() {
    this.#render();
  }

  #render() {
    const cls = makeVolatileClassMap('sealed-closed-vault', ['vault', 'btn', 'input', 'status']);
    this.#shadow.innerHTML = `
      <style>
        .${cls.vault} {
          border: 1px solid rgba(244, 63, 94, 0.45);
          border-radius: 8px;
          padding: 12px;
          background: #1a1220;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .${cls.input} {
          background: #0f172a;
          color: #e2e8f0;
          border: 1px solid #475569;
          border-radius: 6px;
          padding: 7px 9px;
          font-size: 0.78rem;
        }
        .${cls.btn} {
          align-self: flex-start;
          background: #e11d48;
          color: #fff;
          border: 1px solid #fb7185;
          border-radius: 6px;
          padding: 7px 12px;
          font-size: 0.78rem;
          font-weight: 600;
          cursor: pointer;
        }
        .${cls.status} {
          font-family: ui-monospace, Menlo, Consolas, monospace;
          font-size: 0.74rem;
          color: #fda4af;
        }
      </style>
      <div class="${cls.vault}">
        <input
          id="sealed-passcode-input"
          class="${cls.input}"
          type="password"
          aria-label="Sealed Vault Passcode"
          placeholder="Private closed-shadow passcode..."
        />
        <button id="sealed-unlock-btn" class="${cls.btn}" type="button">
          Unlock Sealed Vault
        </button>
        <div id="sealed-vault-status" class="${cls.status}" role="status">
          Sealed State: ${this.#unlocked ? 'UNLOCKED_INTERNAL' : 'LOCKED_SEALED'}
        </div>
      </div>
    `;

    this.#shadow.querySelector('#sealed-unlock-btn').addEventListener('click', () => {
      this.#unlocked = !this.#unlocked;
      this.#render();
    });
  }
}

customElements.define('sealed-closed-vault', SealedClosedVault);
