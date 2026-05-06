"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

// ─────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────
type Severity = "critical" | "high" | "medium" | "low" | "info";

type DimensionKey =
  | "contrast"
  | "typography"
  | "hierarchy"
  | "navigation"
  | "responsive"
  | "consistency"
  | "content"
  | "accessibility";

interface Issue {
  id: string;
  severity: Severity;
  category: string;
  dimension?: DimensionKey;
  title: string;
  description: string;
  suggestion: string;
  wcag?: string;
}

interface DimensionScore {
  key: DimensionKey;
  label: string;
  score: number;
  note: string;
}

interface AuditResult {
  score: number;
  grade: string;
  summary: string;
  strengths: string[];
  issues: Issue[];
  dimensions: DimensionScore[];
  timestamp: number;
  imageSize: { w: number; h: number };
  model: string;
  durationMs: number;
}

interface SeverityStyle {
  label: string;
  color: string;
  bg: string;
  border: string;
  order: number;
}

// ─────────────────────────────────────────────────────────────
// Config
// ─────────────────────────────────────────────────────────────
const SEVERITY_CONFIG: Record<Severity, SeverityStyle> = {
  critical: { label: "Critical", color: "var(--sev-critical)", bg: "var(--sev-critical-bg)", border: "var(--sev-critical-border)", order: 0 },
  high:     { label: "High",     color: "var(--sev-high)",     bg: "var(--sev-high-bg)",     border: "var(--sev-high-border)",     order: 1 },
  medium:   { label: "Medium",   color: "var(--sev-medium)",   bg: "var(--sev-medium-bg)",   border: "var(--sev-medium-border)",   order: 2 },
  low:      { label: "Low",      color: "var(--sev-low)",      bg: "var(--sev-low-bg)",      border: "var(--sev-low-border)",      order: 3 },
  info:     { label: "Info",     color: "var(--sev-info)",     bg: "var(--sev-info-bg)",     border: "var(--sev-info-border)",     order: 4 },
};

const DIMENSION_LABELS: Record<DimensionKey, string> = {
  contrast:      "Color Contrast",
  typography:    "Typography",
  hierarchy:     "Visual Hierarchy",
  navigation:    "Navigation",
  responsive:    "Responsive",
  consistency:   "Consistency",
  content:       "Content",
  accessibility: "Accessibility",
};

const ANALYZING_PHASES = [
  "Preparing screenshot",
  "Extracting visual structure",
  "Evaluating accessibility",
  "Scoring dimensions",
  "Drafting recommendations",
];

const STORAGE_KEYS = {
  apiKey:    "screenaudit.apiKey",
  remember:  "screenaudit.remember",
  usage:     "screenaudit.usage",
  demoUsage: "screenaudit.demoUsage",
} as const;

// ─────────────────────────────────────────────────────────────
// Commercial-grade system prompt
// ─────────────────────────────────────────────────────────────
const SYSTEM_PROMPT = `You are an elite UX/UI auditor with 15+ years of experience in accessibility (WCAG 2.1 / 2.2), typography, interaction design, and design systems. You have audited UIs for Fortune 500 companies and design-forward startups (Linear, Stripe, Notion tier).

TASK: Analyze the provided UI screenshot and return a comprehensive JSON audit report.

AUDIT DIMENSIONS — score each 0-100:
1. contrast — Color Contrast: text/background and UI element contrast ratios. Reference WCAG 1.4.3 (AA 4.5:1 normal text, 3:1 large text ≥18pt) and 1.4.11 (3:1 non-text UI).
2. typography — Typography: scale discipline, readable sizes (body ≥14px, ideally 16px), line-height (1.4-1.7 body), measure (45-75 chars), font pairing intent.
3. hierarchy — Visual Hierarchy: size contrast, spatial rhythm, focal points, scanability, F/Z-pattern optimization, whitespace as a design tool.
4. navigation — Navigation: wayfinding, active states, breadcrumbs, menu clarity, escape paths, affordances, predictability.
5. responsive — Responsive Design: touch targets ≥44×44px (WCAG 2.5.5), breakpoint behavior, fluid typography, text reflow (WCAG 1.4.10).
6. consistency — Consistency: design token discipline (radius/shadow/color/spacing), component patterns, alignment grid, repeated spacing scale.
7. content — Content: copywriting clarity, microcopy, empty states, error messaging, content density, scanability, voice.
8. accessibility — Accessibility beyond contrast: focus states (WCAG 2.4.7), ARIA cues, keyboard paths, color-independence (1.4.1), reduced-motion respect (2.3.3).

OUTPUT — valid JSON ONLY. No markdown fences. No preamble. Match this exact shape:
{
  "score": <integer 0-100, weighted from dimensions>,
  "grade": "<A+|A|A-|B+|B|B-|C+|C|C-|D+|D|F>",
  "summary": "<Korean 2-3 sentence executive summary>",
  "dimensions": [
    {"key": "contrast",      "label": "Color Contrast",    "score": <0-100>, "note": "<Korean 1 sentence>"},
    {"key": "typography",    "label": "Typography",        "score": <0-100>, "note": "<Korean 1 sentence>"},
    {"key": "hierarchy",     "label": "Visual Hierarchy",  "score": <0-100>, "note": "<Korean 1 sentence>"},
    {"key": "navigation",    "label": "Navigation",        "score": <0-100>, "note": "<Korean 1 sentence>"},
    {"key": "responsive",    "label": "Responsive",        "score": <0-100>, "note": "<Korean 1 sentence>"},
    {"key": "consistency",   "label": "Consistency",       "score": <0-100>, "note": "<Korean 1 sentence>"},
    {"key": "content",       "label": "Content",           "score": <0-100>, "note": "<Korean 1 sentence>"},
    {"key": "accessibility", "label": "Accessibility",     "score": <0-100>, "note": "<Korean 1 sentence>"}
  ],
  "strengths": ["<Korean observation>", ...],
  "issues": [
    {
      "severity":    "critical"|"high"|"medium"|"low"|"info",
      "category":    "<Korean category>",
      "dimension":   "<dimension key from the 8 above>",
      "title":       "<Korean headline, under 60 chars>",
      "description": "<Korean, 1-2 sentences, cite specific observation with measurements if visible>",
      "suggestion":  "<Korean, concrete spec-level fix — CSS property, token change, component adjustment>",
      "wcag":        "<e.g., 'WCAG 1.4.3 Contrast (Minimum) — Level AA'>"
    }
  ]
}

GRADING:
- 95-100 A+, 90-94 A, 85-89 A-   (production excellent)
- 80-84 B+, 75-79 B, 70-74 B-    (good, minor polish)
- 65-69 C+, 60-64 C, 55-59 C-    (fair, notable gaps)
- 40-54 D+/D                      (poor, major rework)
- <40 F                           (redesign required)

RULES:
- Issues: 4-12 total, prioritized by user impact. Severity must reflect real impact:
  - critical = blocks task or hard WCAG AA violation
  - high     = significant UX harm or AA borderline
  - medium   = quality issue with clear fix
  - low      = polish / craft
  - info     = optimization or note
- Every issue must be specific, measurable where possible (ratios, px, scale), and actionable.
- Reference WCAG criteria accurately (number, name, level) when applicable.
- Strengths: 3-5 items. Specific and observation-based ("CTA contrast 7.1:1, clearly exceeds AA"), not generic praise.
- Korean (ko-KR) for all user-visible strings. English for JSON keys and dimension keys only.
- Return strictly valid JSON — no trailing commas, no comments, no markdown.`;

// ─────────────────────────────────────────────────────────────
// Demo data — realistic, commercial-grade sample
// ─────────────────────────────────────────────────────────────
const DEMO_AUDIT: Omit<AuditResult, "timestamp" | "imageSize" | "durationMs"> = {
  score: 76,
  grade: "B",
  summary:
    "시각적 완성도가 높고 CTA 가시성이 우수하나, 본문 텍스트의 대비율과 키보드 포커스 상태가 WCAG AA 기준을 부분적으로 충족하지 않습니다. 접근성 보완과 타이포그래피 스케일 정리를 통해 A- 수준으로 올릴 수 있습니다.",
  model: "gpt-4o (demo)",
  dimensions: [
    { key: "contrast",      label: "Color Contrast",   score: 68, note: "본문 보조 텍스트가 AA 기준 4.5:1에 미달합니다." },
    { key: "typography",    label: "Typography",       score: 82, note: "스케일은 체계적이나 본문 line-height가 1.35로 다소 촘촘합니다." },
    { key: "hierarchy",     label: "Visual Hierarchy", score: 85, note: "Hero와 CTA 대비가 명확하고 흐름이 잘 설계되었습니다." },
    { key: "navigation",    label: "Navigation",       score: 72, note: "활성 탭 표시가 약해 현재 위치 파악이 어렵습니다." },
    { key: "responsive",    label: "Responsive",       score: 78, note: "모바일 breakpoint에서 카드 간격이 타이트합니다." },
    { key: "consistency",   label: "Consistency",      score: 74, note: "radius 토큰이 rounded-lg / rounded-xl 혼용됩니다." },
    { key: "content",       label: "Content",          score: 80, note: "카피는 명확하나 빈 상태(empty state) UI가 없습니다." },
    { key: "accessibility", label: "Accessibility",    score: 62, note: "focus-visible outline이 전역적으로 누락되어 있습니다." },
  ],
  strengths: [
    "Hero CTA의 대비율이 7.1:1로 WCAG AAA 수준을 충족",
    "타이포그래피 스케일이 1.25 ratio로 일관되게 설계됨",
    "카드 레이아웃의 8px 그리드 정렬이 정확함",
    "primary 색상이 브랜드 아이덴티티를 일관되게 전달",
  ],
  issues: [
    { id: "c1", severity: "critical", category: "색상 대비", dimension: "contrast",
      title: "보조 텍스트의 WCAG AA 대비율 미달",
      description: "설명 텍스트(#8b949e)와 배경(#0d1117)의 대비율이 2.8:1로 측정됩니다. AA 기준 4.5:1에 미치지 못합니다.",
      suggestion: "텍스트 색상을 #adbbd4 이상(대비율 4.7:1)으로 상향하거나, 배경을 #1a1f2e로 변경하세요.",
      wcag: "WCAG 1.4.3 Contrast (Minimum) — Level AA" },
    { id: "c2", severity: "critical", category: "접근성", dimension: "accessibility",
      title: "키보드 focus 상태가 시각적으로 표시되지 않음",
      description: "버튼과 링크에 :focus-visible outline이 없어 키보드 사용자가 현재 선택된 요소를 인식할 수 없습니다.",
      suggestion: ":focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: inherit; } 를 전역에 적용하세요.",
      wcag: "WCAG 2.4.7 Focus Visible — Level AA" },
    { id: "h1", severity: "high", category: "내비게이션", dimension: "navigation",
      title: "활성 내비게이션 아이템 강조 부족",
      description: "현재 페이지 탭이 다른 탭과 시각적으로 거의 구분되지 않아 사용자가 현재 위치를 파악하기 어렵습니다.",
      suggestion: "활성 탭에 2px 하단 언더라인 또는 배경색(var(--bg-subtle))과 font-weight: 600을 함께 적용하세요.",
      wcag: "WCAG 2.4.8 Location — Level AAA" },
    { id: "h2", severity: "high", category: "타이포그래피", dimension: "typography",
      title: "본문 line-height가 가독성 기준 미달",
      description: "본문 단락의 line-height가 1.35로 설정되어 있어 긴 텍스트 블록의 가독성이 떨어집니다.",
      suggestion: "본문 단락의 line-height를 1.6 (14px 본문 기준 약 22.4px)으로 조정하세요.",
      wcag: "WCAG 1.4.12 Text Spacing — Level AA" },
    { id: "m1", severity: "medium", category: "일관성", dimension: "consistency",
      title: "둥근 모서리 반경 토큰 혼용",
      description: "버튼은 border-radius: 8px, 카드는 12px, 입력 필드는 6px로 반경이 세 가지 값으로 혼재합니다.",
      suggestion: "radius 스케일을 --radius-sm: 6px / --radius-md: 10px / --radius-lg: 14px 세 단계로 정리하고 컴포넌트별로 규칙을 문서화하세요.",
      wcag: "WCAG 1.3.1 Info and Relationships — Level A" },
    { id: "m2", severity: "medium", category: "반응형", dimension: "responsive",
      title: "모바일 터치 타겟 크기 미달",
      description: "헤더 아이콘 버튼이 32×32px로 측정되어 WCAG 2.5.5 권장 44×44px에 미달합니다.",
      suggestion: "아이콘 자체 크기는 유지하되 padding을 6px 추가하여 최소 44×44px 터치 영역을 확보하세요.",
      wcag: "WCAG 2.5.5 Target Size — Level AAA" },
    { id: "l1", severity: "low", category: "콘텐츠", dimension: "content",
      title: "빈 상태(empty state) UI 없음",
      description: "리스트 컴포넌트에 데이터가 없을 때 사용자에게 맥락을 제공하는 empty state 화면이 정의되지 않았습니다.",
      suggestion: "일러스트 + '아직 결과가 없습니다' 카피 + 다음 행동 CTA를 포함한 empty state 컴포넌트를 추가하세요." },
    { id: "i1", severity: "info", category: "성능", dimension: "typography",
      title: "웹폰트 로딩 최적화 기회",
      description: "Google Fonts가 preconnect / preload 힌트 없이 로드되어 FOIT 현상 가능성이 있습니다.",
      suggestion: "<link rel=\"preconnect\" href=\"https://fonts.gstatic.com\" crossorigin> 추가 및 중요 weight에 대해 preload를 적용하세요." },
  ],
};

// ─────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────
function gradeClass(grade: string): string {
  const g = grade.trim().toUpperCase();
  if (g.startsWith("A")) return "grade-a";
  if (g.startsWith("B")) return "grade-b";
  if (g.startsWith("C")) return "grade-c";
  if (g.startsWith("D")) return "grade-d";
  return "grade-f";
}

function scoreColor(score: number): string {
  if (score >= 90) return "#15803d";
  if (score >= 75) return "#65a30d";
  if (score >= 60) return "#a16207";
  if (score >= 40) return "#c2410c";
  return "#b91c1c";
}

function scoreLabel(score: number): string {
  if (score >= 90) return "Excellent — production ready";
  if (score >= 75) return "Good — minor improvements";
  if (score >= 60) return "Fair — notable issues";
  if (score >= 40) return "Poor — significant problems";
  return "Bad — major redesign needed";
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function safeParseAudit(raw: string): Omit<AuditResult, "timestamp" | "imageSize" | "model" | "durationMs"> {
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  const parsed = JSON.parse(cleaned) as unknown;
  if (!parsed || typeof parsed !== "object") throw new Error("Invalid audit payload");
  const obj = parsed as Record<string, unknown>;
  if (typeof obj.score !== "number" || !Array.isArray(obj.issues)) {
    throw new Error("Audit response is missing required fields");
  }
  return obj as unknown as Omit<AuditResult, "timestamp" | "imageSize" | "model" | "durationMs">;
}

function useCountUp(target: number, duration = 1200): number {
  const [value, setValue] = useState(0);
  useEffect(() => {
    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(eased * target));
      if (t < 1) rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, duration]);
  return value;
}

// ─────────────────────────────────────────────────────────────
// Icons
// ─────────────────────────────────────────────────────────────
type IconProps = { size?: number };
function Icon({ size = 16, children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}
const IconUpload      = (p: IconProps) => <Icon size={p.size ?? 22}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" /></Icon>;
const IconSettings    = (p: IconProps) => <Icon size={p.size ?? 14}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" /></Icon>;
const IconSparkle     = (p: IconProps) => <Icon size={p.size ?? 14}><path d="M12 2 L13.5 8.5 L20 10 L13.5 11.5 L12 18 L10.5 11.5 L4 10 L10.5 8.5 Z" /></Icon>;
const IconCheck       = (p: IconProps) => <Icon size={p.size ?? 14}><polyline points="20 6 9 17 4 12" /></Icon>;
const IconX           = (p: IconProps) => <Icon size={p.size ?? 14}><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></Icon>;
const IconArrowRight  = (p: IconProps) => <Icon size={p.size ?? 14}><line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" /></Icon>;
const IconAlert       = (p: IconProps) => <Icon size={p.size ?? 14}><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" /></Icon>;
const IconLock        = (p: IconProps) => <Icon size={p.size ?? 12}><rect x="3" y="11" width="18" height="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></Icon>;
const IconRefresh     = (p: IconProps) => <Icon size={p.size ?? 14}><polyline points="23 4 23 10 17 10" /><polyline points="1 20 1 14 7 14" /><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" /></Icon>;
const IconDownload    = (p: IconProps) => <Icon size={p.size ?? 13}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></Icon>;
const IconPrint       = (p: IconProps) => <Icon size={p.size ?? 13}><polyline points="6 9 6 2 18 2 18 9" /><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" /><rect x="6" y="14" width="12" height="8" /></Icon>;
const IconShare       = (p: IconProps) => <Icon size={p.size ?? 13}><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" /><polyline points="16 6 12 2 8 6" /><line x1="12" y1="2" x2="12" y2="15" /></Icon>;
const IconSearch      = (p: IconProps) => <Icon size={p.size ?? 14}><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></Icon>;
const IconCrown       = (p: IconProps) => <Icon size={p.size ?? 14}><path d="M3 18l2-10 5 4 4-6 4 6 5-4 2 10z" /><line x1="3" y1="22" x2="21" y2="22" /></Icon>;

function FeatIconContrast()     { return <Icon size={20}><circle cx="12" cy="12" r="10" /><path d="M12 2 A10 10 0 0 1 12 22 Z" fill="currentColor" /></Icon>; }
function FeatIconAccess()       { return <Icon size={20}><circle cx="12" cy="4" r="2" /><path d="M19 13v-2c0-1.1-.9-2-2-2h-4l-2 2-2-2H5c-1.1 0-2 .9-2 2v2M6 22l2-6M18 22l-2-6" /></Icon>; }
function FeatIconHierarchy()    { return <Icon size={20}><line x1="4" y1="6" x2="20" y2="6" /><line x1="4" y1="12" x2="14" y2="12" /><line x1="4" y1="18" x2="10" y2="18" /></Icon>; }
function FeatIconResponsive()   { return <Icon size={20}><rect x="5" y="2" width="14" height="20" rx="2" /><line x1="12" y1="18" x2="12.01" y2="18" /></Icon>; }
function FeatIconConsistency()  { return <Icon size={20}><rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="3" y="14" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /></Icon>; }
function FeatIconContent()      { return <Icon size={20}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="8" y1="13" x2="16" y2="13" /><line x1="8" y1="17" x2="13" y2="17" /></Icon>; }
function FeatIconTypography()   { return <Icon size={20}><polyline points="4 7 4 4 20 4 20 7" /><line x1="9" y1="20" x2="15" y2="20" /><line x1="12" y1="4" x2="12" y2="20" /></Icon>; }
function FeatIconNav()          { return <Icon size={20}><line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" /></Icon>; }

// ─────────────────────────────────────────────────────────────
// Main component
// ─────────────────────────────────────────────────────────────
export default function Home() {
  const [apiKey, setApiKey] = useState("");
  const [rememberKey, setRememberKey] = useState(false);
  const [image, setImage] = useState<string | null>(null);
  const [imageName, setImageName] = useState("");
  const [imageMeta, setImageMeta] = useState<{ w: number; h: number } | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzingPhase, setAnalyzingPhase] = useState(0);
  const [result, setResult] = useState<AuditResult | null>(null);
  const [error, setError] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [selectedSeverity, setSelectedSeverity] = useState<Severity | "all">("all");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [usageCount, setUsageCount] = useState(0);
  const [toast, setToast] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);

  // ─── Persistence: load on mount
  useEffect(() => {
    try {
      const remembered = localStorage.getItem(STORAGE_KEYS.remember) === "1";
      if (remembered) {
        const k = localStorage.getItem(STORAGE_KEYS.apiKey) ?? "";
        setApiKey(k);
        setRememberKey(true);
      }
      const realCount  = Number(localStorage.getItem(STORAGE_KEYS.usage) ?? "0");
      const demoCount  = Number(localStorage.getItem(STORAGE_KEYS.demoUsage) ?? "0");
      setUsageCount(Number.isFinite(realCount + demoCount) ? realCount + demoCount : 0);
    } catch {
      // localStorage unavailable — silent continue
    }
  }, []);

  const isPro = apiKey.trim().length > 0;

  // ─── Analyzing phase rotator
  useEffect(() => {
    if (!isAnalyzing) return;
    setAnalyzingPhase(0);
    const id = window.setInterval(() => {
      setAnalyzingPhase((p) => (p + 1) % ANALYZING_PHASES.length);
    }, 1600);
    return () => window.clearInterval(id);
  }, [isAnalyzing]);

  // ─── Toast auto-dismiss
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(""), 2200);
    return () => window.clearTimeout(id);
  }, [toast]);

  // ─── File handling
  const processFile = useCallback((file: File) => {
    if (!file.type.startsWith("image/")) {
      setError("이미지 파일만 업로드할 수 있습니다.");
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setError("파일 크기는 20MB 이하여야 합니다.");
      return;
    }
    setError("");
    setImageName(file.name);
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      setImage(dataUrl);
      const img = new window.Image();
      img.onload = () => setImageMeta({ w: img.naturalWidth, h: img.naturalHeight });
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
    setResult(null);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) processFile(file);
  }, [processFile]);

  const handlePaste = useCallback((e: ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) { processFile(file); break; }
      }
    }
  }, [processFile]);

  useEffect(() => {
    document.addEventListener("paste", handlePaste);
    return () => document.removeEventListener("paste", handlePaste);
  }, [handlePaste]);

  // ─── API key persistence
  const handleApiKeyChange = (value: string) => {
    setApiKey(value);
    if (rememberKey) {
      try { localStorage.setItem(STORAGE_KEYS.apiKey, value); } catch {}
    }
  };
  const handleRememberToggle = (checked: boolean) => {
    setRememberKey(checked);
    try {
      if (checked) {
        localStorage.setItem(STORAGE_KEYS.remember, "1");
        localStorage.setItem(STORAGE_KEYS.apiKey, apiKey);
      } else {
        localStorage.removeItem(STORAGE_KEYS.remember);
        localStorage.removeItem(STORAGE_KEYS.apiKey);
      }
    } catch {}
  };

  // ─── Usage tracking
  const bumpUsage = (kind: "real" | "demo") => {
    const key = kind === "real" ? STORAGE_KEYS.usage : STORAGE_KEYS.demoUsage;
    try {
      const current = Number(localStorage.getItem(key) ?? "0");
      const next = Number.isFinite(current) ? current + 1 : 1;
      localStorage.setItem(key, String(next));
    } catch {}
    setUsageCount((c) => c + 1);
  };

  // ─── Run audit
  const runAudit = async () => {
    if (!image) {
      setError("먼저 스크린샷을 업로드해주세요.");
      return;
    }
    setIsAnalyzing(true);
    setError("");
    const started = performance.now();

    // Demo path — no API key
    if (!apiKey.trim()) {
      await new Promise((r) => setTimeout(r, 2200));
      const duration = Math.round(performance.now() - started);
      setResult({
        ...DEMO_AUDIT,
        timestamp: Date.now(),
        imageSize: imageMeta ?? { w: 0, h: 0 },
        durationMs: duration,
      });
      bumpUsage("demo");
      setIsAnalyzing(false);
      return;
    }

    // Real GPT-4o Vision path
    try {
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey.trim()}` },
        body: JSON.stringify({
          model: "gpt-4o",
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            { role: "user", content: [
              { type: "text", text: "첨부한 UI 스크린샷을 위 스펙에 따라 분석하고 JSON 오디트 리포트를 반환해주세요." },
              { type: "image_url", image_url: { url: image, detail: "high" } },
            ]},
          ],
          response_format: { type: "json_object" },
          max_tokens: 4096,
          temperature: 0.2,
        }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        const msg = (errData as { error?: { message?: string } })?.error?.message;
        throw new Error(msg || `API 오류: ${response.status}`);
      }

      const data = await response.json();
      const raw = data?.choices?.[0]?.message?.content ?? "";
      const parsed = safeParseAudit(String(raw));
      const duration = Math.round(performance.now() - started);

      setResult({
        ...parsed,
        imageSize: imageMeta ?? { w: 0, h: 0 },
        timestamp: Date.now(),
        model: "gpt-4o",
        durationMs: duration,
      });
      bumpUsage("real");
    } catch (err) {
      const message = err instanceof Error ? err.message : "오디트에 실패했습니다.";
      setError(message);
    } finally {
      setIsAnalyzing(false);
    }
  };

  // ─── Filters
  const filteredIssues = useMemo(() => {
    if (!result) return [];
    return result.issues
      .filter((i) => selectedSeverity === "all" || i.severity === selectedSeverity)
      .filter((i) => selectedCategory === "all" || i.category === selectedCategory)
      .sort((a, b) => SEVERITY_CONFIG[a.severity].order - SEVERITY_CONFIG[b.severity].order);
  }, [result, selectedSeverity, selectedCategory]);

  const categories = useMemo(() => {
    if (!result) return [] as string[];
    return Array.from(new Set(result.issues.map((i) => i.category)));
  }, [result]);

  const clearAll = () => {
    setImage(null);
    setImageName("");
    setImageMeta(null);
    setResult(null);
    setError("");
    setSelectedSeverity("all");
    setSelectedCategory("all");
  };

  // ─── Export
  const exportJson = () => {
    if (!result) return;
    const payload = {
      generatedAt: new Date(result.timestamp).toISOString(),
      source: imageName || "screenshot",
      ...result,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const stamp = new Date(result.timestamp).toISOString().replace(/[:.]/g, "-");
    a.href = url;
    a.download = `screenaudit-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setToast("JSON 리포트를 다운로드했습니다.");
  };

  const exportPdf = () => {
    if (!result) return;
    setToast("프린트 다이얼로그에서 'PDF로 저장'을 선택하세요.");
    window.setTimeout(() => window.print(), 200);
  };

  const copyShareSummary = async () => {
    if (!result) return;
    const text = [
      `ScreenAudit — Score ${result.score}/100 (${result.grade})`,
      result.summary,
      "",
      "Top issues:",
      ...result.issues.slice(0, 3).map((i) => `• [${SEVERITY_CONFIG[i.severity].label}] ${i.title}`),
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setToast("리포트 요약을 클립보드에 복사했습니다.");
    } catch {
      setToast("복사에 실패했습니다. 수동으로 복사해주세요.");
    }
  };

  const animatedScore = useCountUp(result?.score ?? 0, 1400);

  // ─────────────────────────────────────────────────────────────
  return (
    <div className="app-shell">
      {/* ═══════════ Header ═══════════ */}
      <header className="header">
        <div className="container header-inner">
          <div className="brand">
            <div className="brand-mark" aria-hidden>
              <IconSearch size={14} />
            </div>
            <span className="brand-name">ScreenAudit</span>
            <span className={`tier-badge hide-mobile ${isPro ? "is-pro" : "is-demo"}`}>
              {isPro ? <><IconCrown size={10} /> Pro</> : "Demo"}
            </span>
          </div>

          <nav className="nav" aria-label="Main navigation">
            <a href="#features" className="nav-link">Features</a>
            <a href="#how" className="nav-link">How it works</a>
            <a href="#" className="nav-link">Docs</a>
          </nav>

          <div className="header-actions">
            <span className="usage-pill" title="이번 브라우저의 누적 오디트 횟수">
              <span className="usage-pill-dot" aria-hidden />
              <span className="usage-pill-num">{usageCount}</span>
              <span>audits</span>
            </span>
            {result && (
              <button onClick={clearAll} className="btn btn-ghost" aria-label="New audit">
                <IconRefresh />
                <span className="hide-mobile">New audit</span>
              </button>
            )}
            <button onClick={() => setShowSettings(!showSettings)} className="btn btn-secondary">
              <IconSettings />
              <span className="hide-mobile">Settings</span>
            </button>
          </div>
        </div>

        {showSettings && (
          <div className="settings-panel fade-in">
            <div className="container">
              <div className="settings-inner">
                <label htmlFor="api-key" className="settings-label">OpenAI API Key</label>
                <input
                  id="api-key"
                  type="password"
                  value={apiKey}
                  onChange={(e) => handleApiKeyChange(e.target.value)}
                  placeholder="sk-proj-... (비어있으면 데모 모드로 동작)"
                  className="input"
                  autoComplete="off"
                  spellCheck={false}
                />
                <p className="settings-help">
                  <IconLock />
                  <span>키는 사용자 브라우저에만 저장됩니다. 서버로 전송되지 않습니다.</span>
                </p>
                <label className="settings-row">
                  <input
                    type="checkbox"
                    checked={rememberKey}
                    onChange={(e) => handleRememberToggle(e.target.checked)}
                  />
                  <span>이 브라우저에 키 저장 (localStorage)</span>
                </label>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* ═══════════ Main ═══════════ */}
      <main style={{ flex: 1 }}>
        {!result ? (
          <>
            {/* Hero */}
            <section className="container-text hero">
              <div className="fade-in-up">
                <span className="eyebrow">
                  <span className="eyebrow-dot" />
                  <span>Powered by GPT-4o Vision · WCAG 2.1/2.2</span>
                </span>
              </div>

              <h1 className="hero-title fade-in-up stagger-1">
                Audit any UI <em>in seconds.</em>
              </h1>

              <p className="hero-sub fade-in-up stagger-2">
                Drop a screenshot and let AI grade it across{" "}
                <strong>8 dimensions</strong> — contrast, typography, hierarchy, accessibility — with measurable fixes and WCAG references.
              </p>
            </section>

            {/* Upload */}
            <section className="container-narrow upload-section fade-in-up stagger-3">
              {!image ? (
                <div
                  role="button"
                  tabIndex={0}
                  className={`drop-zone${isDragging ? " is-active" : ""}`}
                  onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") fileInputRef.current?.click(); }}
                  aria-label="Drop a screenshot or click to browse"
                >
                  <div className="drop-icon" aria-hidden>
                    <IconUpload />
                  </div>
                  <p className="drop-title">Drop a screenshot here</p>
                  <p className="drop-sub">
                    or click to browse · paste with <kbd>Ctrl</kbd> <kbd>V</kbd>
                  </p>
                  <div className="drop-meta">
                    <span>PNG</span>
                    <span className="drop-meta-dot" aria-hidden />
                    <span>JPG</span>
                    <span className="drop-meta-dot" aria-hidden />
                    <span>WebP</span>
                    <span className="drop-meta-dot" aria-hidden />
                    <span>up to 20MB</span>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    style={{ display: "none" }}
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) processFile(f); }}
                  />
                </div>
              ) : (
                <div className="preview-card scale-in">
                  <div className="preview-image-wrap">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={image} alt={imageName} className="preview-image" />
                    {!isAnalyzing && (
                      <button onClick={clearAll} aria-label="Remove image" className="preview-remove">
                        <IconX />
                      </button>
                    )}
                    {isAnalyzing && (
                      <div className="analyzing-overlay fade-in">
                        <svg className="animate-spin" width="28" height="28" viewBox="0 0 24 24" fill="none">
                          <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
                          <path d="M22 12a10 10 0 0 1-10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                        </svg>
                        <span>{ANALYZING_PHASES[analyzingPhase]}…</span>
                        <span className="analyzing-phase">
                          {String(analyzingPhase + 1).padStart(2, "0")} / {String(ANALYZING_PHASES.length).padStart(2, "0")}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="preview-meta">
                    <div className="preview-name">
                      <span className="preview-name-dot" aria-hidden />
                      <span className="preview-name-text">{imageName}</span>
                    </div>
                    {imageMeta && (
                      <span className="preview-dim">
                        {imageMeta.w} × {imageMeta.h}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* CTA */}
              <div className="cta-row">
                <button
                  onClick={runAudit}
                  disabled={!image || isAnalyzing}
                  className={`btn btn-primary cta-button${isAnalyzing ? " shimmer-wrap" : ""}`}
                >
                  {isAnalyzing ? (
                    <>
                      <svg className="animate-spin" width="16" height="16" viewBox="0 0 24 24" fill="none">
                        <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.3" strokeWidth="3" />
                        <path d="M22 12a10 10 0 0 1-10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                      </svg>
                      <span>Analyzing with AI…</span>
                    </>
                  ) : (
                    <>
                      <IconSparkle />
                      <span>Run audit</span>
                      {!isPro && <span className="cta-demo-tag">DEMO</span>}
                      <IconArrowRight size={14} />
                    </>
                  )}
                </button>

                {error && (
                  <div className="error-banner fade-in" role="alert">
                    <span style={{ marginTop: 2, flexShrink: 0 }}><IconAlert /></span>
                    <span>{error}</span>
                  </div>
                )}

                {!isPro && !isAnalyzing && image && (
                  <p className="cta-helper">
                    API 키가 없으면 샘플 데이터로 데모 오디트를 실행합니다. 실제 GPT-4o 분석은 Settings에서 키를 추가해주세요.
                  </p>
                )}
              </div>
            </section>

            {/* Features — all 8 dimensions */}
            <div className="section-divider" />
            <section id="features" className="container features">
              <p className="section-eyebrow">What we check</p>
              <h2 className="section-title">
                Eight dimensions, <em>one audit.</em>
              </h2>
              <p className="section-sub">
                A comprehensive lens across the qualities that separate a generic template from a production-grade interface.
              </p>

              <div className="features-grid">
                {[
                  { icon: <FeatIconContrast />,    title: "Color contrast",    desc: "WCAG AA/AAA ratios for text, icons, and interactive elements with measured results." },
                  { icon: <FeatIconTypography />,  title: "Typography",        desc: "Scale discipline, body legibility, measure, line-height, and font pairing intent." },
                  { icon: <FeatIconHierarchy />,   title: "Visual hierarchy",  desc: "Size contrast, spacing rhythm, focal points, and eye-flow across the surface." },
                  { icon: <FeatIconNav />,         title: "Navigation",        desc: "Wayfinding, active states, escape paths, and affordance clarity." },
                  { icon: <FeatIconResponsive />,  title: "Responsive",        desc: "Touch targets, breakpoint behavior, and fluid typography across viewports." },
                  { icon: <FeatIconConsistency />, title: "Consistency",       desc: "Design token discipline — radius, shadow, color, spacing — across components." },
                  { icon: <FeatIconContent />,     title: "Content & copy",    desc: "Microcopy clarity, error states, empty states, and information density." },
                  { icon: <FeatIconAccess />,      title: "Accessibility",     desc: "Focus states, ARIA cues, keyboard paths, and color-independent semantics." },
                ].map((f, i) => (
                  <div key={f.title} className={`feature-card fade-in-up stagger-${Math.min(i + 1, 6)}`}>
                    <div className="feature-icon" aria-hidden>{f.icon}</div>
                    <h3 className="feature-title">{f.title}</h3>
                    <p className="feature-desc">{f.desc}</p>
                  </div>
                ))}
              </div>
            </section>
          </>
        ) : (
          /* ═══════════ Results ═══════════ */
          <div className="container results-wrap">
            {/* Score card */}
            <section className="score-card fade-in-up">
              <div className="score-grid">
                <div className="score-display">
                  <span className="score-number-large" style={{ color: scoreColor(result.score) }}>
                    {animatedScore}
                  </span>
                  <span className="score-of-100">out of 100</span>
                </div>

                <div className="score-meta">
                  <div className="score-meta-tags">
                    <span className="tag">Audit score</span>
                    <span className="tag-mono">{result.model}</span>
                    {result.imageSize.w > 0 && (
                      <span className="tag-mono">{result.imageSize.w}×{result.imageSize.h}</span>
                    )}
                    <span className="tag-mono">{formatDuration(result.durationMs)}</span>
                  </div>

                  <div className="grade-row">
                    <div className={`grade-badge ${gradeClass(result.grade)}`}>{result.grade}</div>
                    <div className="progress-meta">
                      <div className="progress-track">
                        <div
                          className="progress-fill"
                          style={{ width: `${result.score}%`, background: scoreColor(result.score) }}
                        />
                      </div>
                      <p className="progress-label">{scoreLabel(result.score)}</p>
                    </div>
                  </div>

                  <p className="score-summary">{result.summary}</p>

                  <div className="severity-distribution">
                    {(["critical", "high", "medium", "low", "info"] as Severity[]).map((s) => {
                      const count = result.issues.filter((i) => i.severity === s).length;
                      if (count === 0) return null;
                      const cfg = SEVERITY_CONFIG[s];
                      return (
                        <div key={s} className="sev-pill" style={{ background: cfg.bg, color: cfg.color, borderColor: cfg.border }}>
                          <span className="sev-dot" style={{ background: cfg.color }} />
                          <span className="sev-pill-count">{count}</span>
                          <span>{cfg.label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>

            {/* Dimension scores */}
            {result.dimensions && result.dimensions.length > 0 && (
              <section className="card dimensions-card fade-in-up stagger-1">
                <div className="card-header">
                  <div className="card-header-icon" style={{ background: "var(--bg-subtle)", color: "var(--text-primary)" }}>
                    <FeatIconConsistency />
                  </div>
                  <h3 className="card-header-title">Dimension breakdown</h3>
                  <span className="card-header-count">{result.dimensions.length}</span>
                </div>
                <div className="dimension-grid">
                  {result.dimensions.map((d) => (
                    <div key={d.key} className="dimension-cell">
                      <div className="dimension-head">
                        <span className="dimension-label">{d.label ?? DIMENSION_LABELS[d.key] ?? d.key}</span>
                        <span className="dimension-num" style={{ color: scoreColor(d.score) }}>{d.score}</span>
                      </div>
                      <div className="dimension-track">
                        <div
                          className="dimension-fill"
                          style={{ width: `${Math.max(0, Math.min(100, d.score))}%`, background: scoreColor(d.score) }}
                        />
                      </div>
                      <p className="dimension-note">{d.note}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Strengths */}
            {result.strengths.length > 0 && (
              <section className="card strengths-card fade-in-up stagger-2">
                <div className="card-header">
                  <div className="card-header-icon" style={{ background: "var(--grade-a-bg)", color: "var(--grade-a-text)" }}>
                    <IconCheck />
                  </div>
                  <h3 className="card-header-title">What&apos;s working well</h3>
                  <span className="card-header-count">{result.strengths.length}</span>
                </div>
                <ul className="strengths-list">
                  {result.strengths.map((s, i) => (
                    <li key={i} className="strength-item">
                      <span className="strength-check" aria-hidden><IconCheck size={13} /></span>
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Export toolbar */}
            <div className="export-bar fade-in-up stagger-2">
              <span className="export-label">Export</span>
              <button onClick={exportJson} className="export-btn" title="Download JSON report">
                <IconDownload /> JSON
              </button>
              <button onClick={exportPdf} className="export-btn" title="Print-ready PDF">
                <IconPrint /> PDF
              </button>
              <button onClick={copyShareSummary} className="export-btn" title="Copy share summary">
                <IconShare /> Copy summary
              </button>
            </div>

            {/* Upsell for demo users */}
            {!isPro && (
              <div className="upsell-card fade-in-up stagger-2">
                <div className="upsell-icon" aria-hidden>
                  <IconCrown size={16} />
                </div>
                <div className="upsell-text">
                  <p className="upsell-title">You&apos;re viewing a demo report</p>
                  <p className="upsell-desc">
                    Add an OpenAI API key in Settings to run real GPT-4o Vision audits on your own screenshots.
                  </p>
                </div>
                <button className="upsell-cta" onClick={() => setShowSettings(true)}>
                  Unlock Pro
                </button>
              </div>
            )}

            {/* Issues header */}
            <div className="issues-header fade-in-up stagger-2">
              <div>
                <h2 className="issues-title">Issues</h2>
                <p className="issues-count">{filteredIssues.length} of {result.issues.length} shown</p>
              </div>
              <div className="results-actions">
                <button onClick={clearAll} className="btn btn-secondary" aria-label="Run another audit">
                  <IconRefresh />
                  <span>New audit</span>
                </button>
              </div>
            </div>

            {/* Filters */}
            <div className="filters-card fade-in-up stagger-3">
              <div className="filter-row">
                <span className="filter-label">Severity</span>
                {(["all", "critical", "high", "medium", "low", "info"] as (Severity | "all")[]).map((s) => {
                  const count = s === "all"
                    ? result.issues.length
                    : result.issues.filter((i) => i.severity === s).length;
                  const cfg = s === "all" ? null : SEVERITY_CONFIG[s];
                  return (
                    <button
                      key={s}
                      onClick={() => setSelectedSeverity(s)}
                      className={`chip${selectedSeverity === s ? " is-active" : ""}`}
                    >
                      {cfg && <span className="sev-dot" style={{ background: cfg.color }} />}
                      <span>{s === "all" ? "All" : cfg!.label}</span>
                      <span className="chip-count">{count}</span>
                    </button>
                  );
                })}
              </div>

              {categories.length > 0 && (
                <>
                  <div className="divider-soft" />
                  <div className="filter-row">
                    <span className="filter-label">Category</span>
                    <button
                      onClick={() => setSelectedCategory("all")}
                      className={`chip${selectedCategory === "all" ? " is-active" : ""}`}
                    >
                      All
                    </button>
                    {categories.map((cat) => (
                      <button
                        key={cat}
                        onClick={() => setSelectedCategory(cat)}
                        className={`chip${selectedCategory === cat ? " is-active" : ""}`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Issue list */}
            <section className="issue-list">
              {filteredIssues.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-icon"><IconCheck size={20} /></div>
                  <p className="empty-title">No issues match the current filters.</p>
                  <p className="empty-sub">Try widening the severity or category filter.</p>
                </div>
              ) : (
                filteredIssues.map((issue, idx) => {
                  const cfg = SEVERITY_CONFIG[issue.severity];
                  return (
                    <article
                      key={issue.id || `${issue.category}-${idx}`}
                      className="issue-card fade-in-up"
                      style={{ animationDelay: `${Math.min(idx, 10) * 0.04}s` }}
                    >
                      <div className="issue-marker" style={{ background: cfg.color }} aria-hidden />
                      <div className="issue-body">
                        <div className="issue-meta">
                          <span
                            className="sev-tag"
                            style={{ background: cfg.bg, color: cfg.color, borderColor: cfg.border }}
                          >
                            {cfg.label}
                          </span>
                          <span className="issue-category">{issue.category}</span>
                          {issue.dimension && DIMENSION_LABELS[issue.dimension] && (
                            <span className="issue-category" style={{ color: "var(--text-muted)" }}>
                              · {DIMENSION_LABELS[issue.dimension]}
                            </span>
                          )}
                        </div>

                        <h3 className="issue-title">{issue.title}</h3>
                        <p className="issue-desc">{issue.description}</p>

                        <div className="suggestion">
                          <p className="suggestion-label">
                            <IconSparkle size={11} />
                            Suggested fix
                          </p>
                          <p className="suggestion-text">{issue.suggestion}</p>
                        </div>

                        {issue.wcag && (
                          <div>
                            <span className="wcag-chip">{issue.wcag}</span>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })
              )}
            </section>
          </div>
        )}
      </main>

      {/* ═══════════ Footer ═══════════ */}
      <footer className="footer">
        <div className="container footer-inner">
          <div className="footer-brand">
            <div className="brand-mark" style={{ width: 26, height: 26, borderRadius: 7 }} aria-hidden>
              <IconSearch size={12} />
            </div>
            <div className="footer-brand-text">
              <p>ScreenAudit</p>
              <p>© 2026 LightOn+ Lab. All rights reserved.</p>
            </div>
          </div>
          <div className="footer-meta">
            <span>GPT-4o Vision</span>
            <span className="footer-sep">·</span>
            <span>WCAG 2.1/2.2</span>
            <span className="footer-sep">·</span>
            <span className="footer-mono">v1.1</span>
          </div>
        </div>
      </footer>

      {/* Toast */}
      {toast && (
        <div className="toast fade-in" role="status" aria-live="polite">
          <IconCheck size={14} />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
