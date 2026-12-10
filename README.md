So in this PPT I have shared, like this is a storyboard or a working, like yeah, a storyboard for a demand planning dashboard. Though the screenshots etc are aligned, and like these are the only slides that right now I have to share, but I want certain changes in this. So number one is that uh, when you will see that like it is not coming out from the perspective of a demand planner, like I want to show their user journey and then link it with the flow that we have created. So like it has the screenshots of the web application that I have created, but I'm not able to convey this to a executive leadership or a client, like because they will want it from the perspective of a user. So like I want to probably I want that this PPT guides them from the perspective of a user, like it narrates the user journey. So for that, I think under each header, like the description, we should narrate it in the form of a user journey. So like rename things probably, like first of all what they want. They want that data is loaded, it is fetched from the backend, and that is what we are showing in the integration pipeline. Then they need to then they can also view the history etc, because sometimes they will want to know when it was last fetched, when it was loaded, what is the expected date etc. Like though everything is there in the screenshot, but the leadership won't spend time in going through the screenshots and the written text in the screenshot. So like that is why I want to rewrite the description such that it is very quick and intuitive for them to understand. Then like they will also want to see it in the calendar, what activity is happening, when what is the next schedule etc, from the sales and operations planning perspective. Then they also want to check the master data etc, the product hierarchy, the customer hierarchy. They want to check the transaction data. So that is the next step. Then post that they check the gaps in the data that has been fetched, if there are any blank or null values. so in this way if you can rewrite short descriptions on all slides. Consider how a demand planner and a executive leader journey on how they access popular planning tools and narrate that. Secondly, if you will see that it is very difficult to understand immediately from the screenshot what it is being checked. Like since I have built this, I'm aware. But when a third person who has not built it, who has used very different tools till now, it is very difficult for them to understand and get the gist out of them. And also, like, leaders and clients don't spend much time, they want things at the first glance only. So probably for that we can add, those red boxes, and just give them numbers, probably 1 2 3 4, like we have in uh, manuals. When we purchase a new product, there are manuals which have directions in them, and they have these uh, squares around them with numbers 1 2 3 4, which makes things very easy to understand and quick. So I think like we can add that, like it will be better then. But if you see like in the slide number 22 for preset filter, like we have cropped the things, so though it is better but it can still be modified. But for slides 21 and 24, like it is very difficult to understand because nothing is coming out very clearly. And because screenshots are also small, either we split them to multiple screens, but then it will break the flow. So like we need to modify these slides so that it becomes easy to navigate and quick for the leadership and client to understand.

# S&OP Demand Planner

## 1. Overview

An interactive Sales & Operations Planning (S&OP) web application for reviewing historical actuals, adjusting statistical demand forecasts, managing commercial activities and opportunities/risks, and comparing planning scenarios across product hierarchies and customer groups.

**In plain English:** Every month, demand planners and executive leaders need one shared, trustworthy forecast number before supply and finance lock the plan. Without a single workspace, teams juggle spreadsheets across product categories, customer channels, and unverified data feeds. This app brings the entire monthly S&OP cycle into one place: planners validate incoming data feeds in a 6-step Data Review, build activities and scenarios on the Summary dashboard, and submit the plan; leadership then reviews adjustments, freezes and locks the cycle, and triggers downstream integrations.

- **Roles**:
  - `demand_planner` (**Demand Planner**): Full access to Summary dashboard (`/summary`, `/dashboard`), Data review (`/data-review`), scenario save/commit, activity creation/versioning, and inline forecast editing.
  - `leadership` (**Executive Leadership**): Access to Leadership view (`/leadership`), cycle freeze/lock/post-lock controls, and read-only Summary review (`/summary?review=:id`); Data review is disabled.
- **Screenshots**:
  - ![Summary Dashboard — KPIs, 2x2 Charts, Bottom Table Dock](docs/screenshots/summary-open-default.png)
  - ![Data Review — 6-Step Readiness Pipeline & Validation](docs/screenshots/data-review-pipeline.png)
  - ![Leadership View — Cycle Adjustments & Controls](docs/screenshots/leadership-open-table.png)

---

## 2. Features by Page

> Source of truth: [docs/feature-inventory.md](docs/feature-inventory.md).

### Login (`/login`)
- Role selector (`Demand Planner` / `Executive`) with error banner on failed authentication (`LoginPage`).

| Default login | Auth error state |
| :--- | :--- |
| ![Login screen](docs/screenshots/login-default.png) | ![Login error alert](docs/screenshots/login-error.png) |

### Summary Dashboard (`/summary`, `/dashboard`)
- **Header controls (`StickyHeader`)**: Role badge, `Product view` (Levels 1–5), `Time view` (`year`, `half`, `quarter`, `month`, `week`), `Customer view` (`apg`), `Measure` (`units`, `cases`, `value`), `CalendarPopover`, `ComparePopover`, `ReadinessChip`, `CycleStatusChip`, reset view, and action buttons (Save scenario, Commit scenario, Table toggle, Filters, Scenarios drawer, Create activity, Comments).
- **Selection row (`SelectionKpiRow`)**: Displays active product scope, customer APG scope, and date range with drill-in network modals (`SelectionDetailsModal` / `HierarchyNetwork`) and `PresetsMenu`.
- **KPIs (`KpiNumbersRow`)**: 8 KPI cards (`Total forecast`, `Baseline`, `Actuals`, `Opportunity & Risk`, `MoM/WoW/QoQ/YoY growth`, `FY growth`, `YTD growth`, `YTG growth`) with compare deltas, loading skeletons, and retryable error states.
- **Charts (`ChartCard`)**:
  - `ForecastLineChart`: Trend line with Opportunity/Risk shaded band, series visibility popover (`ForecastLineSeriesPopover`), and compare overlay.
  - `BuildupChart`: Forecast build-up breakdown (`Selected forecast`, `Total assumptions`, `Mixed brand exploded`, plus **Planned** `Special pack placeholder` series) with `BuildupSeriesPopover`.
  - `StackedBarChart`: Forecast by product level and APG with drill-down/drill-up (`DrillToolbar`).
  - `WaterfallChart`: Forecast bridge from baseline to final forecast.
  - `TreemapChart`: Product mix treemap with click-to-drill-down.
- **Planning table (`BottomDock` / `BottomDockInline` / `PlanningTable`)**: Docked or inline table with `View`, `Edit` (in-place Opportunity/Selected forecast/Risk editing at `Month` or `Week` grain), and `Delta view` modes, 12 toggleable row types (`TableRowsMenu`), density/column controls (`TableViewMenu`), number scaling, and Excel export (`TableExportButton`).

| Summary default view | Planning cycle calendar popover |
| :--- | :--- |
| ![Summary dashboard default](docs/screenshots/summary-open-default.png) | ![Calendar popover with W1-W4 governance strip](docs/screenshots/header-calendar-popover.png) |
| *Summary KPIs, 2x2 charts, and docked planning table.* | *Monthly cycle calendar with color-coded data feed chips.* |

| Hierarchy network pop-up | Forecast line series & drill-down |
| :--- | :--- |
| ![Product hierarchy network modal](docs/screenshots/summary-selection-popups.png) | ![Product level drill-down across hierarchy](docs/screenshots/summary-drill-levels.png) |
| *Interactive ECharts hierarchy network for Product, Customer, and Time.* | *Drilling down across Levels 1–5 updates charts and KPIs together.* |

| Table Edit mode | Table Edit saved | Table Delta view |
| :--- | :--- | :--- |
| ![Inline table editing](docs/screenshots/summary-table-edit-mode.png) | ![Saved inline table edit](docs/screenshots/table-edit-save.png) | ![Table delta view](docs/screenshots/summary-table-delta-mode.png) |
| *In-place cell edits with live chart preview and revert/discard controls.* | *Saved cell edit reflected in table and charts.* | *Delta view highlights +/- changes against the original forecast.* |

| Table View & Scale chip | Table Rows menu | Table View (columns) menu |
| :--- | :--- | :--- |
| ![Table scale chip](docs/screenshots/summary-table-view-scale.png) | ![Table Rows menu](docs/screenshots/table-rows-menu.png) | ![Table View menu](docs/screenshots/table-view-menu.png) |

| Header: Product view | Header: Time view | Header: Customer view | Header: Measure |
| :--- | :--- | :--- | :--- |
| ![Product view dropdown](docs/screenshots/header-product-view.png) | ![Time view dropdown](docs/screenshots/header-time-view.png) | ![Customer view dropdown](docs/screenshots/header-customer-view.png) | ![Measure dropdown](docs/screenshots/header-measure.png) |

| Header: Compare menu | Header: Readiness tooltip | Header menus tour |
| :--- | :--- | :--- |
| ![Compare menu](docs/screenshots/header-compare-menu.png) | ![Readiness tooltip](docs/screenshots/header-readiness-tooltip.png) | ![Header tour](docs/videos/header-tour.gif) |

| Product hierarchy (L1–L5) | Product hierarchy search | Customer & Time pop-ups |
| :--- | :--- | :--- |
| ![Product hierarchy default](docs/screenshots/hierarchy-default.png) | ![Product hierarchy search](docs/screenshots/hierarchy-search.png) | ![Customer popup](docs/screenshots/selection-customer-popup.png) ![Time popup](docs/screenshots/selection-time-popup.png) |

![Product hierarchy tour](docs/videos/hierarchy-tour.gif)
*GIF: [Product hierarchy picker tour](docs/videos/hierarchy-tour.gif).*

| Bar drill: Category | Bar drill: Brand | Bar drill: Forecast unit | Bar drill tour |
| :--- | :--- | :--- | :--- |
| ![Bar Category](docs/screenshots/drill-bar-category.png) | ![Bar Brand](docs/screenshots/drill-bar-brand.png) | ![Bar Forecast unit](docs/screenshots/drill-bar-unit.png) | ![Bar drill tour](docs/videos/drill-bar.gif) |

| Treemap: Category | Treemap: Brand | Treemap: Forecast unit | Treemap drill tour |
| :--- | :--- | :--- | :--- |
| ![Treemap Category](docs/screenshots/drill-treemap-category.png) | ![Treemap Brand](docs/screenshots/drill-treemap-brand.png) | ![Treemap Forecast unit](docs/screenshots/drill-treemap-unit.png) | ![Treemap drill tour](docs/videos/drill-treemap.gif) |

| Forecast trend Series menu | Forecast build-up Series menu |
| :--- | :--- |
| ![Line series popover](docs/screenshots/summary-line-series-popover.png) | ![Build-up series popover](docs/screenshots/summary-buildup-series-popover.png) |

<video src="docs/videos/summary-tour.webm" controls muted playsinline width="100%"></video>
*Video: [Summary dashboard tour](docs/videos/summary-tour.webm).*

### Fullscreen Charts & Split Layout (`/summary`)
- Expand any of the 4 charts into `FullscreenChartFrame` with `FullscreenSplitLayout`, draggable `DockResizeHandle`, and inline `BottomDockInline` table.

![Fullscreen chart with inline split table](docs/screenshots/summary-fullscreen-split.png)
*Expanded chart paired with a resizable inline planning table.*

<video src="docs/videos/fullscreen-table-edit.webm" controls muted playsinline width="100%"></video>
*Video: [Fullscreen chart and inline table editing](docs/videos/fullscreen-table-edit.webm).*

### Compare Mode (`/summary`)
- `ComparePopover` overlays `MRF`, `Prior cycle snapshot`, or `Actuals (past periods only)` against the current cycle across KPIs, charts, and table.

| Compare with MRF | Compare with Prior snapshot | Compare with Actuals |
| :--- | :--- | :--- |
| ![Compare MRF](docs/screenshots/summary-compare-mrf.png) | ![Compare Prior snapshot](docs/screenshots/summary-compare-prior-snapshot.png) | ![Compare Actuals](docs/screenshots/summary-compare-actuals.png) |

### Filters & Presets (`/summary`, `/leadership`)
- Right-side `FilterDrawer` (`TimeRangeSlider`, `MonthPicker`, planning cycle, activity, searchable `HierarchyTreePicker`, APG multi-select, and planner filter on `/leadership`) plus saved `PresetsMenu`.

| Filter drawer | Presets dropdown | Presets menu & save modal |
| :--- | :--- | :--- |
| ![Filter drawer](docs/screenshots/summary-filter-drawer.png) | ![Presets dropdown](docs/screenshots/presets-dropdown.png) | ![Presets menu](docs/screenshots/summary-presets-menu.png) |
| *Multi-select product tree, APG, cycle, activity, and date range filters.* | *Saved view presets dropdown.* | *Save, rename, set default, update, or reset view presets.* |

| Multi-select tri-state tree | Before Apply | After Apply | Multi-select Apply tour |
| :--- | :--- | :--- | :--- |
| ![Filter multi-select](docs/screenshots/filter-multiselect.png) | ![Before apply](docs/screenshots/filter-before-apply.png) | ![After apply](docs/screenshots/filter-after-apply.png) | ![Filter multi-select apply](docs/videos/filter-multiselect-apply.gif) |

### Scenarios (`/summary`)
- `ScenarioSelectorDrawer` lists `Saved` and `Committed` scenarios with `SaveScenarioModal`, `CommitConfirmModal`, and delete confirmation.

| Scenarios drawer | Save & Commit scenario |
| :--- | :--- |
| ![Scenarios drawer](docs/screenshots/summary-scenarios-drawer.png) | ![Save and commit scenario](docs/screenshots/summary-save-commit-scenario.png) |
| *Browse, activate, or delete saved and committed scenarios.* | *Save draft changes as a named scenario or commit when cycle is Open.* |

### Activities & Versioning (`/summary`)
- 3-step activity creation (`ActivityDetailsModal` -> Scope selection banner -> `BottomDock` `%`/`Abs` uplift & cell overrides -> `ActivitySaveDialog` + `ActivityWarningsDialog`), plus `ActivityVersionsModal` and `DeleteActivityModal`.

| Step 1: Activity details | Step 2: Scope selection |
| :--- | :--- |
| ![Activity details modal](docs/screenshots/activity-create-flow.png) | ![Activity scope selection banner](docs/screenshots/create-activity-scope.png) |
| *Enter activity name, demand drivers, and notes.* | *Select target product/APG scope and confirm.* |

| Step 3: Uplift edit bar | Activity versions & delete |
| :--- | :--- |
| ![Activity uplift edit bar](docs/screenshots/create-activity-edit.png) | ![Activity versions modal](docs/screenshots/activity-versions-delete.png) |
| *Apply % or absolute uplifts with live preview and cell overrides.* | *Inspect version history and restore or delete activity versions.* |

<video src="docs/videos/create-activity.webm" controls muted playsinline width="100%"></video>
*Video: [Creating and saving an activity](docs/videos/create-activity.webm).*

### Data Review (`/data-review`)
- **6 sections (`DATA_REVIEW_SECTIONS`)**:
  1. `Pipeline` — Integration pipeline stepper (`PipelineStepperCard`) and run history (`HistoryTableCard`) with `feeds_loaded` override banner.
  2. `Data review` — Master data (`Product` / `Customer` Tree or Treemap) and Transactional data (`Bar` / `Line` charts + `DockedDataTable`).
  3. `Validation` — Mapping gaps, Null values, and Missing items tabs with single/bulk fix menus, CSV/XLSX templates, and override banners (Mapping gaps confirmation dialog `"Handled in the final release"` is **Planned**).
  4. `Innovation` — New product (NPD) tracking (`InnovationCard`) with `+ Add innovation` modal.
  5. `Special packs` — Combo pack adjustments (`SpecialPacksCard`) and `Manage combo packs` drawer.
  6. `Sign-off` — Readiness checklist (`SignoffCard`), `ReadinessOverrideDialog` (min 10-char reason), and planner sign-off / reopen.
- **Calendar links**: Clicking a feed in `CalendarPopover` or a pipeline checkpoint invokes `openFeed(feedId)` (`frontend/src/constants/feedConfig.ts`), navigating to `/data-review?feed=<id>#review`, opening the matching tab, and highlighting the Data review card.

| 1. Integration pipeline | 1b. Pipeline history | 2. Master & transactional review | 3. Data validation tabs |
| :--- | :--- | :--- | :--- |
| ![Pipeline stepper](docs/screenshots/data-review-pipeline.png) | ![Pipeline history](docs/screenshots/data-review-pipeline-history.png) | ![Master and transactional review](docs/screenshots/data-review-master-transactional.png) | ![Validation tabs](docs/screenshots/data-review-validation-tabs.png) |

| 4. Innovation (NPD) | 5. Special packs | 6. Sign-off checklist | Override check modal |
| :--- | :--- | :--- | :--- |
| ![Innovation card](docs/screenshots/data-review-innovation.png) | ![Special packs card](docs/screenshots/data-review-special-packs.png) | ![Sign-off card](docs/screenshots/data-review-signoff.png) | ![Readiness override dialog](docs/screenshots/data-review-override-dialog.png) |

<video src="docs/videos/data-readiness-signoff.webm" controls muted playsinline width="100%"></video>
*Video: [Data readiness 6-step sign-off](docs/videos/data-readiness-signoff.webm).*

### Leadership & Cycle Governance (`/leadership`)
- `AdjustmentsCard` in Table view (8 sortable columns, click row to inspect `/summary?review=:id`) or Graph view (`WaterfallChart` + `BuildupChart`), plus `CycleControlsPanel` (`Open` -> `Frozen` -> `Locked`, post-lock actions: `Run downstream integrations`, `Run cashup`, `Take / finalize snapshot`, collapsible Audit log, and **Planned** `Notify team and send meeting invite`). Frozen/Locked cycles display `CycleFrozenBanner` on planner pages.

| Leadership table (Open) | Leadership graph view | Freeze cycle |
| :--- | :--- | :--- |
| ![Leadership table view](docs/screenshots/leadership-open-table.png) | ![Leadership graph view](docs/screenshots/leadership-graph-view.png) | ![Freeze cycle modal](docs/screenshots/leadership-freeze-cycle.png) |

| Lock cycle | Post-lock actions | Planner frozen banner |
| :--- | :--- | :--- |
| ![Lock cycle modal](docs/screenshots/leadership-lock-cycle.png) | ![Post-lock actions](docs/screenshots/leadership-post-lock-actions.png) | ![Planner frozen banner](docs/screenshots/planner-frozen-banner.png) |

<video src="docs/videos/leadership-review.webm" controls muted playsinline width="100%"></video>
*Video: [Leadership review and cycle lock](docs/videos/leadership-review.webm).*

### Comments (`/summary`, `/leadership`)
- `CommentsDrawer` supports filtering (`All` / `Assigned to me` / `Open` / `Resolved`), search, adjustment-scoped threads, replies, inline edit/delete, and resolve/reopen.

![Comments drawer](docs/screenshots/comments-drawer.png)
*Threaded comments linked to planning adjustments and assignees.*

### Exports (`/summary`, `/leadership`, `/data-review`)
- Client-side exports for chart PNG/Excel (`ChartDownloadMenu`), table Excel (`TableExportButton`), summary report PDF/PPTX (`ExportReportModal`), leadership cycle pack, and data review pipeline/validation/readiness PDF exports.

![Exports menus and modals](docs/screenshots/exports-menus-modals.png)
*Export options across charts, planning table, summary reports, and data review.*

<video src="docs/videos/export.webm" controls muted playsinline width="100%"></video>
*Video: [Exporting charts, tables, and reports](docs/videos/export.webm).*

---

## 3. Architecture

### (a) Monthly Planning Cycle
```mermaid
flowchart LR
  DR["Data Readiness (6 Steps: Pipeline, Review, Validation, Innovation, Packs, Sign-off)"] --> Plan["Plan (Activities, Scenarios, Inline Edits)"]
  Plan --> Rev["Leadership Review (/leadership & ?review=:id)"]
  Rev --> Freeze["Freeze Cycle (Blocks Edits & Commits)"]
  Freeze --> Lock["Lock Cycle (Audit Logged)"]
  Lock --> Post["Post-Lock: Downstream Integrations, Cashup, Snapshot"]
```
*Monthly governance flow from 6-step data readiness through planning, freeze, lock, and post-lock execution.*

### (b) Creating an Activity Step by Step
```mermaid
flowchart LR
  S1["1. ActivityDetailsModal (Name, Drivers, Notes)"] --> S2["2. Scope Banner (Select Product/APG & Confirm Scope)"]
  S2 --> S3["3. Edit Bar (% / Abs Uplift & Cell Overrides)"]
  S3 --> S4["4. ActivitySaveDialog (Version Note & Warnings Ack)"]
```
*Four-step activity workflow from metadata and scope selection to uplift editing and versioned save.*

### (c) How a Number Travels
```mermaid
flowchart LR
  Seed["Seeded JSON (masterData.json)"] --> Agg["aggregate() (backend/src/utils/aggregate.ts)"]
  Agg --> API["Express REST API (/api/kpis, /charts/*, /table/*)"]
  API --> Hooks["TanStack Query Hooks + Draft Edit Overlays"]
  Hooks --> Views["KPIs, Charts, Planning Table & Exports"]
```
*All KPIs, charts, tables, and exports read from `aggregate()` so every view shows identical numbers.*

### (d) System Architecture
```mermaid
flowchart LR
  SPA["React SPA (Zustand + TanStack Query + Recharts/ECharts)"] -->|"HTTP /api/* + Bearer JWT"| API["Express API (routes > controllers > services > repositories)"]
  API --> Agg["aggregate() + Seeded JSON"]
  Shared["Shared Logic (@shared/readiness)"] --- API
  Shared --- SPA
  Auth["JWT + Role layoutManifest (layouts.json)"] --- API
  Demo["DEMO_MODE / VITE_DEMO_MODE Static Adapter"] --- SPA
```
*Layered Express backend, shared readiness module, role-driven `layoutManifest`, and demo mode fallback.*

### (e) Roles and Access
```mermaid
flowchart TD
  Login["POST /api/auth/login"] --> Role{"Role"}
  Role -->|demand_planner| DP["/summary & /data-review (Edit, Save, Commit, Activities, Sign-off)"]
  Role -->|leadership| LD["/leadership & /summary?review=:id (Read-only Review, Freeze, Lock, Post-lock)"]
```
*`demand_planner` owns data readiness and plan edits; `leadership` owns cycle review, freeze/lock, and post-lock runs.*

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
| State management | Zustand | `^5.0.3` | Lightweight persisted `viewStore` (single source of truth for header selections), `filterStore`, `authStore`, and `tableStore` |
| Data fetching | TanStack React Query | `^5.66.9` | Caching, loading/error states, and query invalidation |
| Styling | Tailwind CSS | `^3.4.17` | Utility-first styling backed by CSS theme tokens (`frontend/tailwind.config.js`) and centralized copy (`frontend/src/constants/labels.ts`) |
| Charts | Recharts + ECharts | `^2.15.1` / `^6.1.0` | Recharts for Cartesian & Treemap charts; ECharts for `HierarchyNetwork` |
| Icons | Lucide React | `^1.16.0` | Consistent vector icon set |
| Frontend testing | Vitest | `^3.0.6` | Fast unit tests for utils, charts, and hierarchy |
| Backend runtime | Node.js (tsx in dev) | `@types/node ^22.13.5` | JavaScript/TypeScript runtime |
| Backend framework | Express | `^4.21.2` | REST API routing and static `dist` serving |
| Backend language | TypeScript | `^5.7.3` | Shared types and repository/service typing |
| Auth | jsonwebtoken | `^9.0.2` | Stateless Bearer JWT signing and role verification |
| Data layer | **None** (seeded JSON) | — | **No database, SQL, or FastAPI is used yet**; `scripts/generateData.mjs` generates `masterData.json` (replace repositories later) |
| Tooling | concurrently, Playwright, xlsx, jspdf, pptxgenjs | `^10.0.7` / `^1.65.2` | Dual dev runner, browser smoke/chart checks (`check-charts.mjs`), client-side Excel/PDF/PPTX exports |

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
- **Time views & Thursday rule**: `year`, `half`, `quarter`, `month`, `week`. Per `scripts/generateData.mjs`, each ISO week belongs to the month containing its Thursday (no split weeks in seeded aggregation).
- **Measures**: Base values are stored in `units`; `cases = baseUnits / unitsPerCase` (default `12`), `value = baseUnits * price` (default `100`).
- **DATA_RANGE**: `2025-01` to `2027-12` (`backend/src/config.ts`).
- **Total identities** (`backend/src/utils/aggregate.ts`):
  - `Total header forecast` (`periodTotalAhead`) = `Selected forecast + Total assumptions + Special pack + Mixed brand`.
  - `Actuals + forecast` (`periodAf`) = `p.isActual ? actVal : val` (actuals for past periods, forecast for future periods).
- **Top-down disaggregation**: Activity uplifts entered above Level 5 disaggregate down to Level 5 and APG using last-6-month actuals shares (`backend/src/services/activityService.ts`), falling back to equal splits when 6-month history is zero.
- **Readiness & overrides**: `backend/src/shared/readiness.ts` (`@shared/readiness`) is the single source of truth for the 6-step `getStepStatuses()` calculation; overrides require a reason of at least `MIN_OVERRIDE_REASON_LENGTH` (`10`) characters.
- **Freeze / lock**: `frozen` and `locked` cycle states block scenario commits and inline table edits (`CycleFrozenBanner`).
- **Single source of truth**: `aggregate()` in `backend/src/utils/aggregate.ts` computes all KPI, chart, and planning table numbers so every view matches.

---

## 7. Project Structure

```text
.
├── .env.example                 # Demo mode env defaults
├── .gemini/rules/charts.md      # Antigravity rule: run check:charts after chart edits
├── package.json                 # Root scripts (dev, build, test, smoke, check:charts, docs:screenshots)
├── backend/
│   └── src/                     # config, constants, controllers, data, middleware, repositories, routes, services, shared, types, utils
├── frontend/
│   └── src/                     # components, constants, exports, hooks, pages, roles, services, store, styles, types, utils
├── docs/                        # feature-inventory.md, shots.json, screenshots/, videos/
├── scripts/                     # generateData.mjs, smoke.mjs, check-charts.mjs, docs-screenshots.mjs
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
  - `npm run check:charts` — Verifies chart SVGs and axis label readability (`scripts/check-charts.mjs`).
  - `npm run docs:screenshots` — Captures documentation screenshots and videos (`scripts/docs-screenshots.mjs`).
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
| State management | Zustand (`viewStore`, etc.) | Minimal boilerplate, built-in `persist` middleware, single source of truth for header selections | Redux Toolkit, React Context |
| Data fetching | TanStack React Query | Built-in caching, request deduplication, and invalidation on mutations | Raw `fetch` + `useEffect` |
| Charting | Recharts + ECharts | Recharts for Cartesian & Treemap charts; ECharts for `HierarchyNetwork` | Chart.js, Victory, D3 |
| Styling & copy | Tailwind CSS + tokens + `labels.ts` | CSS theme tokens in `tailwind.config.js` and centralized UI copy in `labels.ts` | CSS Modules, inline strings |
| Shared readiness | `@shared/readiness` (`backend/src/shared/readiness.ts`) | One pure-logic source of truth used by both backend and frontend/demo mode | Duplicated readiness logic |
| Exports | Client-side (`xlsx`, `jspdf`, `pptxgenjs`) | Instant Excel/PDF/PPTX downloads without server renderers | Server-side export workers |
| Chart structure | One component per chart | Isolates series visibility, tooltips, and export logic | Generic single chart wrapper |
| Role UI config | Backend `layoutManifest` | Controls pages, header actions, and widgets per role | Hardcoded frontend role checks |
| Data source & disaggregation | Seeded JSON (`generateData.mjs`) + 6-month actuals shares | Deterministic local data without DB setup; top-down uplifts split by recent history | SQLite, PostgreSQL |
| Measure calculation | Base `units` first | Avoids rounding drift before converting to `cases` or `value` | Pre-aggregated per-measure tables |
| Chart verification | `scripts/check-charts.mjs` | Automated Playwright check for SVG rendering and readable axis labels (enforced by `.gemini/rules/charts.md`) | Manual visual checks |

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

- **Git workflow**: Feature/fix/docs branches (`feat/*`, `fix/*`, `docs/*`) off `main`, concise commits per logical change, and PR review before merge (current branch: `screenshot`).
- **Known limitations & roadmap**:
  - **Planned** (`docs/feature-inventory.md`): `Special pack placeholder` bar series in `BuildupChart` (`Summary` & `Leadership` Graph view).
  - **Planned** (`docs/feature-inventory.md`): Mapping gaps fix confirmation dialog (`"Handled in the final release"`, currently preview-only).
  - **Planned** (`docs/feature-inventory.md`): `Notify team and send meeting invite` button in `CycleControlsPanel` (`Coming soon`, disabled).
  - Activity creation, scenario edits, and data-review overrides mutate in-memory/JSON state only (non-persistent across server restarts/deployments).
  - Day-split straddling weeks are computed in `frontend/src/utils/weekSplit.ts` for tooltips, while `scripts/generateData.mjs` assigns each ISO week to its Thursday's month without splitting.
  - Real ERP/planning system integrations, SSO/IdP auth, and persistent database storage are not implemented yet.
