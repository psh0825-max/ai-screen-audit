# AI Screen Audit — UX & Design Quality Scanner

AI-powered UI/UX audit tool. Upload screenshots of web/mobile interfaces and get actionable design feedback.

## Features

- 📸 **Screenshot Upload** — Drag & drop, file picker, or Ctrl+V paste
- 🔍 **AI-Powered Analysis** — GPT-4o Vision analyzes visual hierarchy, color contrast, accessibility, and more
- 📊 **Scored Audit Report** — 0–100 score with letter grade (A+ to F)
- 🏆 **Strengths + Issues** — Identifies what's working well AND what needs improvement
- ♿ **WCAG Compliance** — References specific WCAG criteria for accessibility issues
- 🎛️ **Filtering** — Filter by severity level and category
- ⚡ **Demo Mode** — No API key needed to preview sample results

## Categories Audited

| Category | Description |
|----------|-------------|
| 🎨 색상 대비 | WCAG AA contrast ratios (4.5:1 text, 3:1 UI components) |
| ♿ 접근성 | Focus states, keyboard nav, ARIA, screen reader support |
| 🎯 시각적 계층 | Typography scale, spacing, visual weight, layout balance |
| 🧭 내비게이션 | Wayfinding cues, active states, clarity |
| 📱 반응형 설계 | Mobile-first, breakpoints, flexible grids |
| 🔗 일관성 | Design tokens (radius, shadow, spacing), component patterns |
| 📝 콘텐츠 | Readability, information density, empty states |
| ⚡ 성능 | Loading states, skeleton screens, perceived speed |

## Severity Levels

- 🚨 **치명적 (Critical)** — Must fix before launch
- ⚠️ **높음 (High)** — Important, fix soon
- 🔶 **중간 (Medium)** — Should address in next sprint
- 💡 **낮음 (Low)** — Nice to have improvements
- ℹ️ **정보 (Info)** — Best practice suggestions

## Tech Stack

- Next.js 14 (App Router, static export)
- TypeScript
- Tailwind CSS
- OpenAI GPT-4o Vision API (client-side, local API key storage)

## Deployment

Static export — deploy to Cloud Run, Vercel, Netlify, or any static host:

```bash
npm install
npm run build
# Serve the `out/` directory
```

Deploy to Cloud Run:
```bash
gcloud run deploy ai-screen-audit \
  --source out/ \
  --region asia-northeast3 \
  --platform managed \
  --allow-unauthenticated
```

## Usage

1. Open the app
2. Upload a screenshot (drag & drop, paste, or click)
3. Optionally enter your OpenAI API key (or use demo mode)
4. Click "오디트 시작" to run the analysis
5. Review the score, filtered issues, and actionable suggestions

## License

© 2026 LightOn+ Lab. All rights reserved.
