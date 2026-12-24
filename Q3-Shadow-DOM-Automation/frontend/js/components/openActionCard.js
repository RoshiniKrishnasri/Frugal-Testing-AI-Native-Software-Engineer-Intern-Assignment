/**
 * Level 3 Open Shadow DOM component (<open-action-card>).
 * Uses volatile CSS classes while preserving semantic ARIA roles and labels.
 */

import { makeVolatileClassMap } from '../volatileCss.js';

const SYNTHETIC_RECORDS = [
  { id: 'REC-101', title: 'Payment Gateway Drift Probe', tier: 'high' },
  { id: 'REC-102', title: 'Session Nonce Rotation Check', tier: 'medium' },
  { id: 'REC-103', title: 'Shadow Boundary Audit Event', tier: 'high' },
  { id: 'REC-104', title: 'Static Asset Cache Header', tier: 'low' }
];

export class OpenActionCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.filterQuery = '';
    this.filterTier = 'all';
    this.authorizedIds = new Set();
    this.flaggedIds = new Set();
    this.lastAction = 'Idle';
  }

  connectedCallback() {
    this.render();
  }

  applyFilter({ query = '', tier = 'all' }) {
    this.filterQuery = String(query).trim().toLowerCase();
    this.filterTier = tier || 'all';
    this.lastAction = `Filter applied (query="${this.filterQuery || '*'}", tier=${this.filterTier})`;
    this.render();
  }

  regenerateClasses() {
    this.render();
  }

  getFilteredRecords() {
    return SYNTHETIC_RECORDS.filter((rec) => {
      const tierMatch = this.filterTier === 'all' || rec.tier === this.filterTier;
      const queryMatch =
        !this.filterQuery ||
        rec.title.toLowerCase().includes(this.filterQuery) ||
        rec.id.toLowerCase().includes(this.filterQuery);
      return tierMatch && queryMatch;
    });
  }

  render() {
    const cls = makeVolatileClassMap('open-action-card', [
      'card',
      'header',
      'list',
      'item',
      'actions',
      'btnAuth',
      'btnFlag',
      'status'
    ]);

    const visible = this.getFilteredRecords();

    this.shadowRoot.innerHTML = `
      <style>
        .${cls.card} {
          border: 1px solid #334155;
          border-radius: 8px;
          padding: 10px;
          background: #0f172a;
          margin-top: 10px;
        }
        .${cls.header} {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 8px;
          font-size: 0.78rem;
          color: #94a3b8;
        }
        .${cls.list} {
          list-style: none;
          margin: 0;
          padding: 0;
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .${cls.item} {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 8px;
          background: #172033;
          border: 1px solid #26334a;
          border-radius: 6px;
          padding: 7px 9px;
          font-size: 0.78rem;
          color: #e2e8f0;
        }
        .${cls.actions} {
          display: flex;
          gap: 6px;
        }
        .${cls.btnAuth} {
          background: #059669;
          color: #fff;
          border: 1px solid #34d399;
          border-radius: 5px;
          padding: 4px 8px;
          font-size: 0.72rem;
          cursor: pointer;
        }
        .${cls.btnFlag} {
          background: #b45309;
          color: #fff;
          border: 1px solid #fbbf24;
          border-radius: 5px;
          padding: 4px 8px;
          font-size: 0.72rem;
          cursor: pointer;
        }
        .${cls.status} {
          margin-top: 8px;
          font-family: ui-monospace, Menlo, Consolas, monospace;
          font-size: 0.74rem;
          color: #38bdf8;
          padding: 6px 8px;
          background: #0b1120;
          border-radius: 5px;
          border: 1px solid #1e293b;
        }
      </style>
      <div class="${cls.card}" role="region" aria-label="Synthetic Audit Records">
        <div class="${cls.header}">
          <span>Level 3: &lt;open-action-card&gt; (open shadowRoot)</span>
          <span>${visible.length} visible</span>
        </div>
        <ul class="${cls.list}" role="list" aria-label="Filtered Records List">
          ${visible
            .map((rec) => {
              const isAuth = this.authorizedIds.has(rec.id);
              const isFlag = this.flaggedIds.has(rec.id);
              return `
                <li class="${cls.item}" role="listitem" aria-label="${rec.id} ${rec.title}">
                  <span><strong>${rec.id}</strong> — ${rec.title} (${rec.tier})</span>
                  <div class="${cls.actions}">
                    <button
                      class="${cls.btnAuth}"
                      type="button"
                      data-action="authorize"
                      data-rec-id="${rec.id}"
                      aria-label="Authorize ${rec.id}"
                      aria-pressed="${isAuth}"
                    >${isAuth ? 'Authorized' : 'Authorize'}</button>
                    <button
                      class="${cls.btnFlag}"
                      type="button"
                      data-action="flag"
                      data-rec-id="${rec.id}"
                      aria-label="Flag ${rec.id}"
                      aria-pressed="${isFlag}"
                    >${isFlag ? 'Flagged' : 'Flag'}</button>
                  </div>
                </li>
              `;
            })
            .join('')}
        </ul>
        <div class="${cls.status}" role="status" aria-label="Action Card Status">${this.lastAction}</div>
      </div>
    `;

    this.shadowRoot.querySelectorAll('button[data-rec-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const recId = btn.getAttribute('data-rec-id');
        const action = btn.getAttribute('data-action');
        if (action === 'authorize') {
          this.authorizedIds.add(recId);
          this.lastAction = `Authorized ${recId}`;
        } else {
          this.flaggedIds.add(recId);
          this.lastAction = `Flagged ${recId}`;
        }
        this.render();
        this.dispatchEvent(
          new CustomEvent('record-action', {
            bubbles: true,
            composed: true,
            detail: { recId, action, status: this.lastAction }
          })
        );
      });
    });
  }
}

customElements.define('open-action-card', OpenActionCard);
