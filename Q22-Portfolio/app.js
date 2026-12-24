import {
  ARTICLE_INFO,
  PLACEHOLDER_PROJECTS,
  PROFILE,
  PROJECTS,
  SKILL_GROUPS,
  VERIFICATION_METRICS
} from './site-data.js';

function isPlaceholder(value) {
  return typeof value !== 'string' || value.trim() === '' || value.includes('[INSERT');
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderHero() {
  document.getElementById('candidate-name').textContent = PROFILE.fullName;
  document.getElementById('candidate-headline').textContent = PROFILE.headline;
  document.getElementById('candidate-bio').textContent = PROFILE.bio;

  const chipsEl = document.getElementById('meta-chips');
  const chips = [
    { label: `Email: ${PROFILE.email}`, placeholder: false },
    { label: `Education: ${PROFILE.education}`, placeholder: isPlaceholder(PROFILE.education) },
    { label: `Location: ${PROFILE.location}`, placeholder: isPlaceholder(PROFILE.location) }
  ];
  chipsEl.innerHTML = chips
    .map(
      (c) => `<span class="meta-chip ${c.placeholder ? 'placeholder' : ''}">${escapeHtml(c.label)}</span>`
    )
    .join('');

  const linksEl = document.getElementById('hero-links');
  const linkButtons = [
    { label: 'View Resume (PDF)', url: PROFILE.links.resume, primary: true },
    { label: 'GitHub Profile', url: PROFILE.links.github },
    { label: 'Assignment Repo', url: PROFILE.links.assignmentRepo },
    { label: 'LinkedIn', url: PROFILE.links.linkedin },
    { label: 'LeetCode', url: PROFILE.links.leetcode },
    { label: 'Video CV (Q23)', url: PROFILE.links.videoCv }
  ];

  linksEl.innerHTML = linkButtons
    .map((item) => {
      if (isPlaceholder(item.url)) {
        return `<a class="btn btn-placeholder" href="#placeholders" title="Placeholder — edit Q22-Portfolio/site-data.js">${escapeHtml(
          item.label
        )}: ${escapeHtml(item.url)}</a>`;
      }
      return `<a class="btn ${item.primary ? 'btn-primary' : 'btn-secondary'}" href="${escapeHtml(
        item.url
      )}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.label)}</a>`;
    })
    .join('');

  document.getElementById('metrics-grid').innerHTML = VERIFICATION_METRICS.map(
    (m) => `
      <div class="metric-box">
        <span class="metric-val">${escapeHtml(m.value)}</span>
        <span class="metric-lbl">${escapeHtml(m.label)}</span>
        <span class="metric-det">${escapeHtml(m.detail)}</span>
      </div>
    `
  ).join('');
}

function renderProjects(filter = 'all') {
  const grid = document.getElementById('projects-grid');
  const filtered =
    filter === 'all' ? PROJECTS : PROJECTS.filter((p) => p.category.includes(filter));

  grid.innerHTML = filtered
    .map(
      (p) => `
      <article class="card" data-project-id="${escapeHtml(p.id)}">
        <div class="card-top">
          <span class="card-kicker">${escapeHtml(p.code)}</span>
          <span class="test-pill">${escapeHtml(p.statusBadge)}</span>
        </div>
        <h3>${escapeHtml(p.title)}</h3>
        <p>${escapeHtml(p.summary)}</p>
        <div class="tag-row">
          ${p.stack.map((s) => `<span class="tech-tag">${escapeHtml(s)}</span>`).join('')}
        </div>
        <ul class="highlights">
          ${p.highlights.slice(0, 2).map((h) => `<li>${escapeHtml(h)}</li>`).join('')}
        </ul>
        <div class="card-actions">
          <a class="btn btn-primary" href="${escapeHtml(p.githubUrl)}" target="_blank" rel="noopener noreferrer">
            GitHub Code
          </a>
          <a class="btn btn-secondary" href="${escapeHtml(p.driveUrl)}" target="_blank" rel="noopener noreferrer">
            Drive + Demo Video
          </a>
          <button class="btn btn-secondary details-btn" type="button" data-project-id="${escapeHtml(p.id)}">
            Architecture
          </button>
        </div>
      </article>
    `
    )
    .join('');

  grid.querySelectorAll('.details-btn').forEach((btn) => {
    btn.addEventListener('click', () => openProjectModal(btn.getAttribute('data-project-id')));
  });
}

function renderPlaceholderProjects() {
  document.getElementById('placeholder-projects-grid').innerHTML = PLACEHOLDER_PROJECTS.map(
    (p) => `
      <article class="card placeholder-card">
        <div class="card-top">
          <span class="card-kicker">Optional Slot</span>
          <span class="pill-placeholder">Placeholder</span>
        </div>
        <h3>${escapeHtml(p.title)}</h3>
        <p>${escapeHtml(p.summary)}</p>
        <div class="tag-row">
          ${p.tech.map((t) => `<span class="tech-tag">${escapeHtml(t)}</span>`).join('')}
        </div>
        <div class="card-actions">
          <span class="btn btn-placeholder">${escapeHtml(p.githubUrl)}</span>
          <span class="btn btn-placeholder">${escapeHtml(p.liveUrl)}</span>
        </div>
      </article>
    `
  ).join('');
}

function renderSkills() {
  document.getElementById('skills-grid').innerHTML = SKILL_GROUPS.map(
    (group) => `
      <article class="card">
        <h3>${escapeHtml(group.title)}</h3>
        <ul class="highlights">
          ${group.items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}
        </ul>
      </article>
    `
  ).join('');
}

function renderWriting() {
  document.getElementById('q21-card').innerHTML = `
    <span class="card-kicker">Q21 Technical Article · ${escapeHtml(ARTICLE_INFO.wordCount)}</span>
    <h3>${escapeHtml(ARTICLE_INFO.title)}</h3>
    <ul class="highlights">
      ${ARTICLE_INFO.keyTakeaways.map((k) => `<li>${escapeHtml(k)}</li>`).join('')}
    </ul>
    <div class="card-actions">
      <a class="btn btn-primary" href="${escapeHtml(ARTICLE_INFO.url)}" target="_blank" rel="noopener noreferrer">
        Read Full Article on GitHub
      </a>
    </div>
  `;
}

function renderSetupChecklist() {
  const items = [
    `LeetCode Profile: ${PROFILE.links.leetcode}`,
    `Education & Location: ${PROFILE.education} · ${PROFILE.location}`,
    `Q23 Video CV URL: ${PROFILE.links.videoCv}`,
    'Optional: Replace or remove PLACEHOLDER_PROJECTS in Q22-Portfolio/site-data.js with your other personal/deployed projects.',
    'Deploy: Enable GitHub Pages from repository Settings -> Pages (or host Q22-Portfolio/ as a standalone repo).'
  ];
  document.getElementById('setup-checklist').innerHTML = items
    .map((item) => `<li>${escapeHtml(item)}</li>`)
    .join('');

  document.getElementById('footer-links').innerHTML = `
    <a href="mailto:${escapeHtml(PROFILE.email)}">${escapeHtml(PROFILE.email)}</a>
    <a href="${escapeHtml(PROFILE.links.github)}" target="_blank" rel="noopener noreferrer">GitHub</a>
    <a href="${escapeHtml(PROFILE.links.linkedin)}" target="_blank" rel="noopener noreferrer">LinkedIn</a>
    <a href="${escapeHtml(PROFILE.links.resume)}" target="_blank" rel="noopener noreferrer">Resume</a>
  `;
}

function openProjectModal(projectId) {
  const project = PROJECTS.find((p) => p.id === projectId);
  if (!project) return;
  document.getElementById('modal-code').textContent = `${project.code} · ${project.statusBadge}`;
  document.getElementById('modal-title').textContent = project.title;
  document.getElementById('modal-body').innerHTML = `
    <p>${escapeHtml(project.summary)}</p>
    <h4>Verified Capabilities</h4>
    <ul>${project.highlights.map((h) => `<li>${escapeHtml(h)}</li>`).join('')}</ul>
    <h4>Repository Modules</h4>
    <ul>${project.modules.map((m) => `<li><code>${escapeHtml(m)}</code></li>`).join('')}</ul>
    <h4>Live Demo Status</h4>
    <p><code>${escapeHtml(project.liveDemoUrl)}</code></p>
  `;
  document.getElementById('project-modal').classList.remove('hidden');
}

function closeProjectModal() {
  document.getElementById('project-modal').classList.add('hidden');
}

function setupInteractions() {
  document.querySelectorAll('.filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      renderProjects(btn.getAttribute('data-filter'));
    });
  });

  const themeBtn = document.getElementById('theme-toggle');
  themeBtn.addEventListener('click', () => {
    const root = document.documentElement;
    const next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    root.setAttribute('data-theme', next);
    themeBtn.textContent = next === 'light' ? 'Dark Mode' : 'Light Mode';
  });

  document.getElementById('modal-close').addEventListener('click', closeProjectModal);
  document.getElementById('modal-backdrop').addEventListener('click', closeProjectModal);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeProjectModal();
  });
}

renderHero();
renderProjects('all');
renderPlaceholderProjects();
renderSkills();
renderWriting();
renderSetupChecklist();
setupInteractions();
