## graphify

graphify-out/ does not exist yet; run `graphify` to build it before relying on the rules below.

Rules:
- Before answering architecture or codebase questions, read graphify-out/GRAPH_REPORT.md for god nodes and community structure
- If graphify-out/wiki/index.md exists, navigate it instead of reading raw files
- For cross-module "how does X relate to Y" questions, prefer `graphify query "<question>"`, `graphify path "<A>" "<B>"`, or `graphify explain "<concept>"` over grep — these traverse the graph's EXTRACTED + INFERRED edges instead of scanning files
- After modifying code files in this session, run `graphify update .` to keep the graph current (AST-only, no API cost)

## homeX workflow (skills + token discipline)

homeX is an Egyptian home-appliance store (formerly IM ZONE): Next.js 14 App Router, React 18, TypeScript, Tailwind 3, Supabase, Vercel. Rebranding and the database replacement may be incomplete; treat schema and migration state as unverified until checked.

### Working rules
- Load only the skills and reference sections relevant to the current task.
- Search with `rg` first, then read targeted line ranges. Widen context when dependencies or correctness require it.
- Never repeatedly dump large files (e.g. `src/components/admin/AdminControlSystem.tsx`, ~6k lines). Read the needed range.
- Skip `.next/`, `node_modules/`, `package-lock.json` and `*.log` unless directly relevant.
- Keep tool output focused. Save long logs to disk and surface only the relevant errors.
- Use existing scripts and tools rather than reimplementing them.
- Keep progress updates and final reports short, but state material uncertainty and blockers.
- Do not launch subagents routinely; only when the task justifies the extra cost.
- Run checks proportionate to the change. Never skip security verification to save tokens.
- Before a context reset, leave a short handoff: decisions, changed files, verification, remaining work.
- Never claim a test passed, a skill loaded, or a vulnerability was fixed without evidence.

### Skill routing (project skills in `.claude/skills/`)
- Visual interface creation: `frontend-design`
- UX / accessibility review: `web-design-guidelines`
- React / Next.js development: `vercel-react-best-practices`; add `vercel-composition-patterns` when component structure warrants it
- Supabase integration, auth, storage: `supabase`
- SQL, schema, indexes, RLS: `supabase-postgres-best-practices`
- Browser interaction and screenshots: `webapp-testing`
- Security-sensitive diffs: `differential-review`
- Error-prone APIs / configuration: `sharp-edges`

### homeX constraints
- Check installed versions (`package.json`) before applying examples. The project is on Next 14 / React 18: do not introduce React 19 or Next 15+ only APIs (e.g. `use`, `useActionState`, async `cookies()`/`params`) from skill examples.
- Preserve English/Arabic support, RTL layout, mobile usability, and accessible checkout and admin interactions.
- A hidden admin URL is not an authorization boundary. Admin access must be enforced server-side.
- Security reviews should cover: server-side authorization, session cookies, CSRF, input validation, rate limiting, uploads, server-calculated prices and totals, RLS, and isolation of the service-role key.
- Never print credentials or secret environment values (`.env*`, `.vercel/`).
