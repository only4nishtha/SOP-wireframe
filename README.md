# S&OP Demand Planner

## 1. Overview

An interactive Sales & Operations Planning (S&OP) web application for reviewing historical actuals, adjusting statistical demand forecasts, managing opportunities/risks, and comparing planning scenarios across product hierarchies and customer groups.

- **Roles**:
  - `demand_planner` (**Demand Planner**): Full access to Summary dashboard (`/dashboard`), Data review (`/data-review`), scenario save/commit, and inline forecast editing.
  - `leadership` (**Executive Leadership**): Access to Leadership view (`/leadership`) and read-only Summary dashboard (`/dashboard`); Data review is disabled.
- **Screenshots**:
  - `[Placeholder: Summary Dashboard — KPIs, 2x2 Charts, Bottom Table Dock]`
  - `[Placeholder: Data Review — 6-Step Readiness Pipeline & Validation]`
  - `[Placeholder: Leadership View — Cycle Adjustments & Controls]`

---

## 2. Features by Page

### Summary Dashboard (`/dashboard`, `/summary`)
- **Header controls (`StickyHeader`)**: Role badge, `Product view` (Levels 1–5), `Time view` (`year`, `half`, `quarter`, `month`, `week`), `Customer view` (`apg`), `Measure` (`units`, `cases`, `value`), `CalendarPopover`, `ComparePopover`, `ReadinessChip`, `CycleStatusChip`, reset view, and action buttons (Save scenario, Commit scenario, Table toggle, Filters, Scenarios drawer, Create adjustment / assumption (R/O), Comments).
- **Selection row (`SelectionKpiRow`)**: Displays active product scope, customer APG scope, and date range with drill-in modals (`SelectionDetailsModal`) and `PresetsMenu`.
- **KPIs (`KpiNumbersRow`)**: Responsive grid/horizontal row of KPI cards (Total forecast, Baseline, Actuals, Opportunity & Risk, Growth metrics) with compare deltas.
- **Charts (`ChartCard`)**:
  - `ForecastLineChart`: Trend line with Opportunity/Risk band, series visibility popover, and compare overlay.
  - `BuildupChart`: Forecast build-up breakdown with series visibility popover.
  - `StackedBarChart`: Forecast by product level and APG with drill-down/drill-up (`DrillToolbar`).
  - `WaterfallChart`: Forecast bridge from baseline to final forecast.
  - `TreemapChart`: Product mix treemap with drill-down/drill-up.
- **Planning table (`BottomDock` / `BottomDockInline` / `PlanningTable`)**: Docked or inline table with `View`, `Edit` (in-place Opportunity/Selected forecast/Risk editing), and `Delta view` modes, row visibility (`TableRowsMenu`), number scaling, and Excel export (`TableExportButton`).
- **Filters & presets**: Right-side `FilterDrawer` (date range, planning cycle, activity, scope, APG) and saved `PresetsMenu` (create, apply, rename, delete).
- **Scenarios, compare & fullscreen**: `ScenarioSelectorDrawer` with `SaveScenarioModal` and `CommitConfirmModal`; `ComparePopover` for cycle/actuals comparison; `FullscreenChartFrame` for expanded chart + table split view.

### Data Review (`/data-review`)
- **6 sections (`DATA_REVIEW_SECTIONS`)**:
  1. `Pipeline` — Integration pipeline stepper (`PipelineStepperCard`) and run history (`HistoryTableCard`).
  2. `Data review` — Master data (Product, Customer) and Transactional data tabs (`DataReviewCard`).
  3. `Validation` — Data validation checks and bulk fixes (`DataValidationCard`, `BulkFixMenu`).
  4. `Innovation` — New product / innovation tracking (`InnovationCard`).
  5. `Special packs` — Special pack adjustments (`SpecialPacksCard`).
  6. `Sign-off` — Readiness status, override dialog, and planner sign-off (`SignoffCard`, `ReadinessOverrideDialog`).
- **Calendar links**: Clicking a feed in `CalendarPopover` or a pipeline checkpoint invokes `openFeed(feedId)` (`frontend/src/constants/feedConfig.ts`), navigating to `/data-review?feed=<id>#review`, opening the matching tab, and highlighting the Data review card.

---

## 3. Architecture

```mermaid
flowchart LR
  SPA["Browser SPA (React + Vite)"] -->|HTTP /api/* + Bearer JWT| API["REST API (Express)"]
  API --> Ctrl["Controllers"]
  Ctrl --> Svc["Services"]
  Svc --> Repo["Repositories"]
  Repo --> Agg["aggregate()"]
  Repo --> JSON["Seeded JSON (masterData.json, *.json)"]
```

**Request walk-through (Forecast Line chart)**:
1. **Component**: `ForecastLineChart` renders data in `DemandPlannerPage`.
2. **Hook**: `useChartData()` (`frontend/src/hooks/useChartData.ts`) builds query keys from `useViewStore`, `useFilterStore`, and `useTableStore`, and applies local draft-edit overlays.
3. **Service**: `chartService.getForecastLine(params)` calls `request('/charts/forecast-line?...')` via `apiClient.ts`.
4. **Endpoint**: `GET /api/charts/forecast-line` (`backend/src/routes/chartRoutes.ts`) runs `authenticateJwt`.
5. **Controller**: `chartController.getForecastLine` parses query params and calls `chartService.getForecastLine`.
6. **Repository**: `chartRepository.getForecastLine` invokes `aggregate()` (`backend/src/utils/aggregate.ts`) over `masterData.json` and returns series points.

---

## 4. Tech Stack

| Layer | Technology | Version | Why |
| :--- | :--- | :--- | :--- |
| Frontend language | TypeScript | `^5.7.3` | Type safety across views, stores, and API types |
| Frontend framework | React + React Router | `^18.3.1` / `^7.2.0` | Component UI and client-side routing |
| Build tool | Vite | `^6.2.0` | Fast HMR and static production bundling |
| State management | Zustand | `^5.0.3` | Lightweight persisted view, filter, auth, and table stores |
| Data fetching | TanStack React Query | `^5.66.9` | Caching, loading/error states, and query invalidation |
| Styling | Tailwind CSS | `^3.4.17` | Utility-first styling with design tokens |
| Charts | Recharts + ECharts | `^2.15.1` / `^6.1.0` | Declarative charts (line/bar/waterfall) and treemap/charts |
| Icons | Lucide React | `^1.16.0` | Consistent vector icon set |
| Frontend testing | Vitest | `^3.0.6` | Fast unit tests for utils, charts, and hierarchy |
| Backend runtime | Node.js (tsx in dev) | `@types/node ^22.13.5` | JavaScript/TypeScript runtime |
| Backend framework | Express | `^4.21.2` | REST API routing and static `dist` serving |
| Backend language | TypeScript | `^5.7.3` | Shared types and repository/service typing |
| Auth | jsonwebtoken | `^9.0.2` | Stateless Bearer JWT signing and role verification |
| Data layer | **None** (seeded JSON) | — | **No database, SQL, or FastAPI is used yet**; `scripts/generateData.mjs` generates `masterData.json` (replace repositories later) |
| Tooling | concurrently, Playwright, xlsx, jspdf, pptxgenjs | `^10.0.7` / `^1.65.2` | Dual dev runner, browser smoke checks, Excel/PDF/PPTX exports |

---

## 5. Frontend–Backend Connection

- **Base URL**: `VITE_API_BASE_URL` in `frontend/src/services/apiClient.ts` (defaults to `/api`).
- **Services layer**: `frontend/src/services/*Service.ts` wraps `request<T>()` from `apiClient.ts`.
- **Hooks**: `frontend/src/hooks/*.ts` wrap services with React Query (`useQuery` / `useMutation`).
- **Auth token & role manifest**: `POST /api/auth/login` returns `{ token, user, layoutManifest }`. `authStore.ts` stores `sop_token`, `sop_user`, and `sop_layout` in `localStorage`. `apiClient.ts` attaches `Authorization: Bearer <token>` and logs out on `401`.
- **Demo mode**: `VITE_DEMO_MODE` (frontend) and `DEMO_MODE` (backend, `POST /api/demo/complete-signoff`) default to enabled unless explicitly set to `'false'`.
- **CORS / Proxy**: Backend enables `cors()` (`backend/src/index.ts`). In dev, `frontend/vite.config.ts` proxies `/api` to `http://127.0.0.1:5001`.

---

## 6. Data Model & Rules

- **5-level product hierarchy** (`backend/src/constants/hierarchy.ts`):
  1. `Category` (`#0F0E9A`)
  2. `S&OP group` (`#3F6FD8`)
  3. `Brand` (`#1B8A7A`)
  4. `Forecast group` (`#B7791F`)
  5. `Forecast unit` (`#8B5CB8`)
- **APG (Customer groups)**: `Modern Trade`, `General Trade`, `E-commerce`, `Quick Commerce`.
- **Time views**: `year`, `half`, `quarter`, `month`, `week`.
- **Measures**: Base values are stored in `units`; `cases = baseUnits / unitsPerCase` (default `12`), `value = baseUnits * price` (default `100`).
- **DATA_RANGE**: `2025-01` to `2027-12` (`backend/src/config.ts`).
- **Formulas** (`backend/src/utils/aggregate.ts`):
  - `Total header forecast` (`periodTotalAhead`) = `Selected forecast + Total adjustments + Special pack + Mixed brand`.
  - `Actuals + forecast` (`periodAf`) = `p.isActual ? actVal : val` (actuals for past periods, forecast for future periods).
- **Single source of truth**: `aggregate()` in `backend/src/utils/aggregate.ts` computes all KPI, chart, and planning table numbers so every view matches.

---

## 7. Project Structure

```text
.
├── .env.example                 # Demo mode env defaults
├── package.json                 # Root scripts (dev, build, test, smoke)
├── backend/
│   └── src/                     # config, constants, controllers, data, middleware, repositories, routes, services, shared, types, utils
├── frontend/
│   └── src/                     # components, constants, exports, hooks, pages, roles, services, store, styles, types, utils
├── scripts/                     # generateData.mjs, smoke.mjs, check-charts.mjs
└── demo-package/                # SOP-Wireframe-Demo.zip
```

- **Add a component**: Create under `frontend/src/components/<domain>/` and register in `frontend/src/roles/componentRegistry.ts` if rendered via `layoutManifest`.
- **Add a role**: Add user in `backend/src/data/users.json`, add manifest in `backend/src/data/layouts.json`, and update `Role` union in `types`.
- **Add an endpoint**: Add route in `backend/src/routes/`, handler in `backend/src/controllers/`, logic in `services/` + `repositories/`, and mount in `backend/src/routes/index.ts`.

---

## 8. Run Locally

- **Prerequisites**: Node.js (v20+ recommended) and npm.
- **Install**:
  ```bash
  npm install && cd backend && npm install && cd ../frontend && npm install
  ```
- **Environment variables**:

| Variable | Side | Default | Purpose |
| :--- | :--- | :--- | :--- |
| `PORT` | Backend | `5001` | Express API port |
| `JWT_SECRET` | Backend | `demand-planner-sop-secret-key-2026` | JWT signing secret |
| `DEMO_MODE` | Backend | `true` | Enables `/api/demo/complete-signoff` |
| `VITE_API_BASE_URL` | Frontend | `/api` | API base path/URL |
| `VITE_DEMO_MODE` | Frontend | `true` | Enables demo sign-off & preset fallbacks |

- **NPM scripts** (from root `package.json`):
  - `npm run dev` — Starts backend (`5001`) and frontend (`3000`) concurrently.
  - `npm run build` — Compiles backend TypeScript (`backend/dist`) and builds frontend (`frontend/dist`).
  - `npm test` — Runs backend `tsx` test files and frontend `vitest run`.
  - `npm run smoke` — Runs `scripts/smoke.mjs` against `http://localhost:5001/api`.
- **Empty screen troubleshooting**:
  1. Confirm backend is running on port `5001` (`/api/health` returns `status: "ok"`).
  2. Check `localStorage` for stale `sop_token` / `sop_store_version` (clear `localStorage` and re-login).
  3. Verify `backend/src/data/masterData.json` exists (regenerate with `node scripts/generateData.mjs` if missing).
  4. Ensure frontend is accessed on `http://localhost:3000` (so Vite proxies `/api`) or `VITE_API_BASE_URL` points to the backend.

---

## 9. Deployment

- **Static demo build**: `npm run build` compiles `backend/dist` and outputs the static SPA to `frontend/dist`. Express (`backend/dist/index.ts`) serves `frontend/dist` and falls back to `index.html` for React Router routes.
- **Packaged artifact**: `demo-package/SOP-Wireframe-Demo.zip` is present in the repository.
- **Hosting**: No cloud hosting config (Docker, Terraform, Vercel, etc.) is present in the repository.

---

## 10. Tech Decisions Log

| Decision | Choice | Reason | Alternatives |
| :--- | :--- | :--- | :--- |
| App architecture | React SPA + Express API | Fast interactive client state with clear API boundary | Next.js SSR |
| State management | Zustand | Minimal boilerplate, built-in `persist` middleware | Redux Toolkit, React Context |
| Charting | Recharts + ECharts | Recharts for standard Cartesian charts; ECharts for treemap/custom visuals | Chart.js, Victory, D3 |
| Styling | Tailwind CSS | Rapid utility styling and consistent design tokens | CSS Modules, Styled Components |
| Chart structure | One component per chart | Isolates series visibility, tooltips, and export logic | Generic single chart wrapper |
| Role UI config | Backend `layoutManifest` | Controls pages, header actions, and widgets per role | Hardcoded frontend role checks |
| Data source | Seeded JSON (`generateData.mjs`) | Deterministic local data without DB setup | SQLite, PostgreSQL |
| Measure calculation | Base `units` first | Avoids rounding drift before converting to `cases` or `value` | Pre-aggregated per-measure tables |

---

## 11. Moving from Dummy Data to Production

- **Files to replace**: Replace JSON reads/in-memory state in `backend/src/repositories/*.ts` (`masterData.json` and `*.json` stores) with database queries while keeping service/controller contracts unchanged.
- **API contracts**: Preserve existing `/api/auth`, `/api/layout`, `/api/meta`, `/api/kpis`, `/api/charts/*`, `/api/table/*`, `/api/scenarios`, `/api/activities`, `/api/presets`, `/api/data-review`, `/api/cycle`, `/api/leadership`, and `/api/comments` response shapes.
- **PROPOSED SQL schema** *(proposal only — not used in this repo)*:
  ```sql
  -- PROPOSAL: Core tables for production replacement
  CREATE TABLE product_hierarchy (id TEXT PRIMARY KEY, parent_id TEXT, level INT, name TEXT);
  CREATE TABLE forecast_fact (
    fu_id TEXT REFERENCES product_hierarchy(id),
    apg TEXT,
    week_start DATE,
    actual_units NUMERIC,
    plan_units NUMERIC,
    selected_units NUMERIC,
    opportunity_units NUMERIC,
    risk_units NUMERIC,
    PRIMARY KEY (fu_id, apg, week_start)
  );
  CREATE TABLE scenarios (id TEXT PRIMARY KEY, name TEXT, status TEXT, created_by TEXT, payload JSONB);
  ```
- **Auth**: Replace role-only `POST /api/auth/login` (`authService.ts`) with password/SSO/IdP verification and environment-managed `JWT_SECRET`.

---

## 12. Git Workflow, Known Limitations & Roadmap

- **Git workflow**: Feature/fix branches off main, concise commits per logical change, and PR review before merge (current branch: `charts-theme`).
- **Known limitations & roadmap**:
  - `LeadershipPage` currently renders KPIs, `AdjustmentsCard`, and `CycleControlsPanel` rather than the full `DemandPlannerPage` chart/table suite.
  - Adjustment / assumption (R/O) creation, scenario edits, and data-review overrides mutate in-memory/JSON state only (non-persistent across server restarts/deployments).
  - Day-split straddling weeks are computed in `frontend/src/utils/weekSplit.ts` for tooltips, while `scripts/generateData.mjs` assigns each ISO week to its Thursday's month without splitting.
  - Real ERP/planning system integrations and persistent database storage are not implemented yet.
