# Q22 — Portfolio Website & Submission Package

Static HTML/CSS/JavaScript portfolio built from verified details and repository evidence only, ready for GitHub Pages hosting or local preview.

## Files

- `index.html` — Responsive portfolio webpage (Projects, Skills, Technical Writing, Setup Checklist, Architecture Modal)
- `styles.css` — Dark/light theme styling with CSS variables
- `site-data.js` — Single configuration file containing verified candidate links, Q1–Q3 projects, Q21 summary, and clearly marked `[INSERT ...]` placeholders
- `app.js` — Interactive filtering, theme switcher, and modal rendering
- `PORTFOLIO-SUBMISSION.md` — Structured Markdown summary for assignment forms and PDF submission
- `.nojekyll` — Ensures clean static asset serving on GitHub Pages

## Updating Missing Personal Details

Edit `Q22-Portfolio/site-data.js` (and `PORTFOLIO-SUBMISSION.md`) to fill:
- `location` (`[INSERT CITY, COUNTRY]`)
- `education` (`[INSERT DEGREE & INSTITUTION]`)
- `links.leetcode` (`[INSERT LEETCODE PROFILE URL]`)
- `links.videoCv` (`[INSERT Q23 VIDEO CV LINK]`)
- `PLACEHOLDER_PROJECTS` (replace with your other personal/deployed projects or remove the placeholders)

> **Privacy Reminder:** Do not add your phone number to `site-data.js` or commit it to GitHub; add it only to your private exported PDF if required.

## Preview Locally

```bash
npx http-server Q22-Portfolio -p 4400
```
Or open via any static HTTP server (such as VS Code Live Server) at `http://127.0.0.1:4400`.
