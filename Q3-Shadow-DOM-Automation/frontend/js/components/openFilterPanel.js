/**
 * Level 2 Open Shadow DOM component (<open-filter-panel>).
 * Hosts accessible filter inputs and nests Level 3 <open-action-card>.
 */

import { makeVolatileClassMap } from '../volatileCss.js';
import './openActionCard.js';

export class OpenFilterPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.queryValue = '';
    this.tierValue = 'all';
  }

  connectedCallback() {
    this.render();
  }

  regenerateClasses() {
    const card = this.shadowRoot.querySelector('open-action-card');
    if (card) {
      this.queryValue = this.shadowRoot.querySelector('input')?.value ?? this.queryValue;
      this.tierValue = this.shadowRoot.querySelector('select')?.value ?? this.tierValue;
    }
    this.render();
  }

  render() {
    const cls = makeVolatileClassMap('open-filter-panel', ['box', 'row', 'input', 'select', 'btn', 'title']);

    this.shadowRoot.innerHTML = `
      <style>
        .${cls.box} {
          border: 1px solid #334155;
          border-radius: 8px;
          padding: 10px;
          background: #131c2e;
          margin-top: 8px;
        }
        .${cls.title} {
          font-size: 0.76rem;
          color: #94a3b8;
          margin-bottom: 8px;
        }
        .${cls.row} {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
          align-items: center;
        }
        .${cls.input}, .${cls.select} {
          background: #0f172a;
          color: #e2e8f0;
          border: 1px solid #334155;
          border-radius: 6px;
          padding: 6px 9px;
          font-size: 0.78rem;
        }
        .${cls.input} {
          flex: 1 1 160px;
        }
        .${cls.btn} {
          background: #0284c7;
          color: #fff;
          border: 1px solid #38bdf8;
          border-radius: 6px;
          padding: 6px 10px;
          font-size: 0.78rem;
          font-weight: 600;
          cursor: pointer;
        }
      </style>
      <div class="${cls.box}" role="region" aria-label="Record Filter Panel">
        <div class="${cls.title}">Level 2: &lt;open-filter-panel&gt; (open shadowRoot)</div>
        <div class="${cls.row}">
          <input
            class="${cls.input}"
            type="search"
            aria-label="Search Synthetic Records"
            placeholder="Filter by ID or title..."
            value="${this.queryValue.replace(/"/g, '&quot;')}"
          />
          <select class="${cls.select}" aria-label="Risk Tier Filter">
            <option value="all" ${this.tierValue === 'all' ? 'selected' : ''}>All Tiers</option>
            <option value="high" ${this.tierValue === 'high' ? 'selected' : ''}>High Risk</option>
            <option value="medium" ${this.tierValue === 'medium' ? 'selected' : ''}>Medium Risk</option>
            <option value="low" ${this.tierValue === 'low' ? 'selected' : ''}>Low Risk</option>
          </select>
          <button class="${cls.btn}" type="button">Apply Filters</button>
        </div>
        <open-action-card></open-action-card>
      </div>
    `;

    const inputEl = this.shadowRoot.querySelector('input');
    const selectEl = this.shadowRoot.querySelector('select');
    const applyBtn = this.shadowRoot.querySelector('button');
    const card = this.shadowRoot.querySelector('open-action-card');

    card.applyFilter({ query: this.queryValue, tier: this.tierValue });

    applyBtn.addEventListener('click', () => {
      this.queryValue = inputEl.value;
      this.tierValue = selectEl.value;
      card.applyFilter({ query: this.queryValue, tier: this.tierValue });
    });
  }
}

customElements.define('open-filter-panel', OpenFilterPanel);
