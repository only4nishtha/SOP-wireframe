# Feature Inventory

Legend: Each line lists **Feature** | **Route / Component** | **Role(s)** | **Required State** | (Optional **Planned** tag if partial/placeholder).

## Login (`/login`)
- Role selector & workspace sign-in (`Demand Planner` / `Executive`, error alert on failed auth) | `/login` · `LoginPage` | Unauthenticated (All) | Unauthenticated; error banner shown on auth failure

## App Shell, Navigation & Role Differences
- Role-driven left icon rail (Summary, Data review, Leadership, Export pack/report button, mobile bottom tab bar) | `AppShell` · `LeftIconRail` | Both (`demand_planner`, `leadership` per `layouts.json`) | Authenticated; `Data review` hidden for `leadership`, `Leadership` hidden for `demand_planner`
- Back-to-login / logout via Unilever logo (with unsaved-edits discard confirmation) | `LeftIconRail` · `ConfirmDialog` | Both | Authenticated; confirm dialog shown if unsaved table edits or active activity draft exist
- Role-based route guard & access-restricted fallback | `RoleGuard` · `App.tsx` | Both | Authenticated; navigating to `/data-review` as `leadership` or `/leadership` as `demand_planner` redirects to role home
- Landing redirect (`/`) & 404 page (`/404`) & component gallery (`/dev`) | `App.tsx` · `NotFound` · `DevGalleryPage` | Both (`/dev` & `/404` public) | Navigating to `/`, unknown route, or `/dev`

## Header Controls (`/summary`, `/dashboard`, `/leadership`, `/data-review`)
- Role badge (user name & role title) | `StickyHeader` · `RoleBadge` | Both | Authenticated
- Product view selector (Category 1, S&OP group 2, Brand 3, Forecast group 4, Forecast unit 5) | `StickyHeader` · `LabeledSelect` | Both | On `/summary` or `/leadership`; options constrained by `allowedLevels(scope)`
- Time view grain selector (`Year`, `Half-year`, `Quarter`, `Month`, `Week`) | `StickyHeader` · `LabeledSelect` | Both | On `/summary` or `/leadership`
- Customer view selector (`APG`) | `StickyHeader` · `LabeledSelect` | Both | On `/summary` or `/leadership`
- Measure / UOM selector (`Cases`, `Units`, `Value`) | `StickyHeader` · `LabeledSelect` | Both | On `/summary` or `/leadership`
- Reset view button (resets header selects to defaults without clearing filters) | `StickyHeader` | Both | On `/summary` or `/leadership`
- Mobile header controls toggle menu | `StickyHeader` | Both | Viewport `< 1024px` (`lg`) on `/summary` or `/leadership`
- Data readiness progress chip (`X/6` steps, navigates to `/data-review`) | `StickyHeader` · `ReadinessChip` | Both | Authenticated
- Cycle status chip (`Open`, `Frozen`, `Locked`) | `StickyHeader` · `CycleStatusChip` | `leadership` | On `/leadership`
- Filters button with active filter count badge | `StickyHeader` · `HeaderActions` | Both | On `/summary` or `/leadership`
- Table view toggle button (plus `More` overflow menu `< 1280px`) | `HeaderActions` | `demand_planner` (also `leadership` on `/summary`) | On `/summary`
- Scenarios drawer button | `HeaderActions` | `demand_planner` (also `leadership` on `/summary`) | On `/summary`
- Create activity button (`Megaphone`) | `HeaderActions` | `demand_planner` | On `/summary`, not in `?review=` mode, `activityMode === 'none'`
- Save scenario & Commit scenario buttons | `HeaderActions` | `demand_planner` | On `/summary`, not in `?review=` mode; Save disabled in Compare mode; Commit disabled when Compare active, Activity active, or Cycle Frozen/Locked
- Comments drawer button with open-thread count badge | `StickyHeader` · `HeaderActions` | Both | On `/summary` or `/leadership`
- Read-only review mode banner & "Back to Leadership" button | `DemandPlannerPage` | `leadership` (or via `?review=:id`) | On `/summary?review=<adjustmentId>`

## Selection Row & Hierarchy Pop-ups (`/summary`, `/dashboard`)
- Presets menu pill (apply preset, Reset to all data, Save new preset, Rename, Set/Unset default, Update from current view, Delete) | `SelectionKpiRow` · `PresetsMenu` · `SavePresetModal` · `RenamePresetModal` | Both (on `/summary`) | Authenticated on `/summary`
- Product selection card & Product hierarchy network modal | `SelectionKpiRow` · `SelectionDetailsModal` · `HierarchyNetwork` | Both (on `/summary`) | Click external-link icon on Product card
- Customer selection card & Customer hierarchy network modal | `SelectionKpiRow` · `SelectionDetailsModal` · `HierarchyNetwork` | Both (on `/summary`) | Click external-link icon on Customer card
- Time selection card & Time periods network modal | `SelectionKpiRow` · `SelectionDetailsModal` · `HierarchyNetwork` | Both (on `/summary`) | Click external-link icon on Time card
- Cycle & activity summary card | `SelectionKpiRow` | Both (on `/summary`) | On `/summary`

## KPIs (`/summary`, `/dashboard`, `/leadership`)
- 8 KPI cards (`Total forecast`, `Baseline`, `Actuals`, `Opportunity & Risk`, `MoM/WoW/QoQ/YoY growth`, `FY growth`, `YTD growth`, `YTG growth` with R&O sub-values & hover tooltips) | `KpiNumbersRow` · `KpiCard` | Both | On `/summary` or `/leadership` with loaded KPI data
- KPI loading skeleton, empty state, and error state with Retry | `KpiNumbersRow` | Both | Loading, empty `[]`, or API error on `/summary` or `/leadership`

## Charts & Chart Modes (`/summary`, `/dashboard`)
- Forecast trend chart (Forecast line + Opportunity/Risk shaded band, multi-series overlays, compact legend) | `ForecastLineChart` · `ChartCard` | Both | On `/summary`; Compare off for O&R band & multi-series
- Forecast trend series visibility popover (`af`, `actualsPY1`, `selected`, `priorCycle`, `baseline`, `totalAhead`, `cd`, `actualsPY2`, `band`) | `ForecastLineSeriesPopover` | Both | On `/summary` when Compare mode is off
- Forecast trend Compare mode (Cycle A vs Cycle B / Actuals series) | `ForecastLineChart` | `demand_planner` (via ComparePopover) | Compare mode active (`MRF`, `Prior cycle snapshot`, or `Actuals`)
- Vertical zoom slider on charts (`ForecastLineChart`, `BuildupChart`, `StackedBarChart`, `WaterfallChart`) | `VerticalZoomSlider` | Both | On `/summary` (and `WaterfallChart`/`BuildupChart` on `/leadership`)
- Stacked bar chart mode toggle (`Build-up` vs `By <Level> and APG`; Build-up disabled in Compare mode) | `DemandPlannerPage` | Both | On `/summary`
- Forecast build-up chart (`Selected forecast`, `Total assumptions`, `Mixed brand exploded`, `Special pack placeholder` + overlay lines) | `BuildupChart` · `BuildupSeriesPopover` | Both | On `/summary` (`Build-up` mode) and `/leadership` (Graph view); **`Special pack placeholder` bar series is Planned**
- Forecast by Level and APG stacked bar chart with drill-down click | `StackedBarChart` | Both | On `/summary` (`By <Level> and APG` mode)
- Chart drill toolbar (Drill up, toggle Drill-down mode across levels 1–5) | `DrillToolbar` | Both | On `/summary` (`StackedBarChart` in `byLevel` mode, and `TreemapChart`)
- Forecast bridge waterfall chart (`Baseline`, `Demand drivers`, `Manual adjustment`, `Final forecast`) | `WaterfallChart` | `demand_planner` (manifest widget; also in `/leadership` Graph view) | On `/summary` (or `/leadership` Graph view)
- Product mix treemap chart with click-to-drill-down | `TreemapChart` | `demand_planner` (manifest widget) | On `/summary`
- Chart empty state (`No data for the selected filters.`) and error state with Retry | `ChartEmptyState` | Both | Empty dataset or API failure for any chart

## Fullscreen & Split Layout (`/summary`, `/dashboard`)
- Expand any of the 4 charts to fullscreen (`FullscreenChartFrame`) | `DemandPlannerPage` · `FullscreenChartFrame` | Both | Click Expand on any chart card on `/summary`
- Fullscreen split layout with inline table (`BottomDockInline`), draggable split resize handle, Show/Hide table toggle, and Esc/Close with unsaved-edits guard | `FullscreenChartFrame` · `FullscreenSplitLayout` · `DockResizeHandle` | Both | In fullscreen chart mode on `/summary`

## Planning Table: Modes, Rows, Columns & Scale (`/summary`, `/dashboard`)
- Docked bottom planning table with draggable height resize handle | `BottomDock` · `DockResizeHandle` | `demand_planner` (and `leadership` on `/summary`) | `tableVisible === true` or `activityMode === 'edit'`
- Table mode chip (`View mode`, `Edit mode`, `Delta view`), Scale chip (`Cases/Units/Value (INR) in millions (M) / thousands (K) / units`), and disaggregation banner | `ModeHint` | Both | Table open on `/summary`
- Table mode floating buttons (Edit mode, Delta view, Save changes, Discard changes, Hide table; disabled edit tooltips for Review mode, Frozen/Locked cycle, Compare mode, or Year/Half/Quarter grain) | `TableFloatingButtons` | Both | Table open; Edit enabled only when Cycle Open, not Review mode, not Compare mode, and grain is `Month` or `Week`
- Inline cell editing (`EditableCell`) with "Previewing unsaved edits" badge, cell revert, and Discard confirm modal | `BottomDock` · `PlanningTable` · `EditableCell` · `ConfirmDialog` | `demand_planner` | Table in `Edit mode`
- Delta view cells (`DeltaCell` showing +/- changes vs original) | `PlanningTable` · `DeltaCell` | Both | Table in `Delta view`
- Visible row types menu (toggle 12 `ROW_DEFS`: `Opportunity`, `Selected forecast`, `Risk`, `Total assumptions`, `Total header forecast`, `Special pack`, `Mixed brand`, `Actuals + forecast`, `Actuals, 2 years prior`, `Actuals, prior year`, `A+F growth vs prior year`, `Prior-year A+F growth vs 2 years prior`, plus Reset) | `TableRowsMenu` | Both | Table open
- Table View menu (Fit columns, Reset widths, Wrap text toggle, Row density: `Compact` 24px / `Default` 28px / `Comfortable` 36px) | `TableViewMenu` | Both | Table open
- Table loading, empty (`No planning records for the current selection.`), and error states | `PlanningTable` | Both | Table open during loading, empty rows, or API error

## Compare Mode (`/summary`, `/dashboard`)
- Compare popover (`Compare Current cycle with:` -> `MRF`, `Prior cycle snapshot`, `Actuals (past periods only)`, plus active amber pill & Exit compare button) | `ComparePopover` | `demand_planner` | On `/summary` (disabled while Activity mode is active)

## Filter Drawer (`/summary`, `/dashboard`, `/leadership`)
- Filter drawer with Preset selector, Time range slider & Start/End MonthPicker, Planning cycle select, Activity select, Product `HierarchyTreePicker` (searchable multi-select tree), APG multi-select, Save as preset link, Apply / Reset / Close | `FilterDrawer` · `TimeRangeSlider` · `MonthPicker` · `HierarchyTreePicker` · `FilterSelect` · `FilterActions` | Both | Click Filters button on `/summary` or `/leadership`
- Planner filter (`All planners` or specific planner) | `FilterDrawer` · `SingleFilterSelect` | `leadership` | Filter drawer opened from `/leadership`

## Scenarios (`/summary`, `/dashboard`)
- Scenarios & Activities drawer (list of scenarios with `Saved` / `Committed` `StatusBadge`, select active scenario, delete scenario) | `ScenarioSelectorDrawer` · `ScenarioCard` · `StatusBadge` | Both (on `/summary`) | Click Scenarios button on `/summary` (or empty state if none)
- Save scenario modal (name validation, duplicate check) | `SaveScenarioModal` | `demand_planner` | Click Save scenario in header (disabled in Compare mode)
- Commit scenario confirmation modal | `CommitConfirmModal` | `demand_planner` | Click Commit in header with active scenario & Cycle Open
- Delete scenario confirmation dialog | `ConfirmDialog` | `demand_planner` | Click delete icon on a `ScenarioCard`

## Activities & Versioning (`/summary`, `/dashboard`)
- Create activity step 1: Details modal (Activity name, Demand drivers multi-select, Notes) | `ActivityDetailsModal` | `demand_planner` | Click Create activity (`Megaphone`) in header on `/summary`
- Create activity step 2: Scope selection banner (`Confirm scope` / `Cancel`) | `StickyHeader` | `demand_planner` | After submitting `ActivityDetailsModal` (`activityMode === 'scope'`)
- Create/Edit activity step 3: Edit bar (`%` / `Abs` mode toggle, monthly uplift inputs, overridden count badge, live preview, cell-level override/revert in table, Cancel / Save activity) | `BottomDock` | `demand_planner` | After confirming scope or clicking Edit on an existing `ActivityCard`
- Save activity dialog (optional version note) & Validation warnings acknowledgement dialog | `ActivitySaveDialog` · `ActivityWarningsDialog` | `demand_planner` | Click Save activity in edit footer; Warnings dialog shown if backend returns `requiresAcknowledgement`
- Activity cards in Scenarios drawer (enable/disable toggle, Edit, Versions, Duplicate, Delete) | `ScenarioSelectorDrawer` · `ActivityCard` | `demand_planner` | At least one activity exists (or empty state shown)
- Activity versions history modal (`Current` badge, version notes, "Open this version" into editor) | `ActivityVersionsModal` | `demand_planner` | Click `Versions` on an `ActivityCard`
- Delete activity confirmation modal | `DeleteActivityModal` | `demand_planner` | Click `Delete` on an `ActivityCard`

## Calendar & Date Controls (`/summary`, `/leadership`, `/data-review`)
- Planning cycle calendar popover (month navigation, Today button, W1–W4 governance strip, color-coded day feed chips, selected-day feed list with click-to-open in `/data-review`) | `CalendarPopover` | Both | Click Calendar icon in header

## Comments (`/summary`, `/leadership`)
- Comments drawer (filter tabs `All` / `Assigned to me` / `Open` / `Resolved`, search input, adjustment-scoped filter banner, thread cards with Resolve/Reopen & Delete thread, inline Edit/Delete own comment, Reply input, New comment composer with Assignee & Adjustment link) | `CommentsDrawer` | Both | Click Comments icon in header or comment count on a Leadership adjustment row

## Exports (`/summary`, `/leadership`, `/data-review`)
- Chart download menu (`Download image (PNG)` and `Download data (Excel)` with Context sheet) | `ChartDownloadMenu` | Both | Click download icon on any chart card on `/summary`
- Table export modal (`Current view` vs `Full hierarchy at current level`, `Include context sheet`, Export Excel `.xlsx`) | `TableExportButton` | Both | Table open on `/summary`
- Summary report export modal (`PDF (.pdf)` / `PowerPoint (.pptx)`, 5 section checkboxes: KPIs, Forecast trend, Build-up / By level & APG, Forecast bridge, Product mix) | `ExportReportModal` | Both | Click Export in LeftIconRail on `/summary`
- Leadership Cycle review pack export (`Excel (.xlsx)`, `PDF (.pdf)`, `PowerPoint (.pptx)`) & Download adjustments table (Excel) | `AdjustmentsCard` · `LeftIconRail` | `leadership` | On `/leadership`
- Data review exports: Pipeline Excel (`PipelineStepperCard`), Validation Excel/CSV/All issues (`ValidationExportMenu`), Readiness report PDF (`SignoffCard` / `LeftIconRail`) | `PipelineStepperCard` · `ValidationExportMenu` · `SignoffCard` | `demand_planner` | On `/data-review`

## Data Review: 6 Steps (`/data-review`)
- Data review top 6-step nav & LeftIconRail nested 6-step nav with status dots & section collapse toggles | `DataReviewNav` · `LeftIconRail` · `DataReviewPage` | `demand_planner` | On `/data-review`
- Step 1: Integration pipeline & schedule (5 feed checkpoints, status chips, Simulate Load button, click checkpoint to jump to Review fullscreen, Export Excel, View/Hide History) | `PipelineStepperCard` | `demand_planner` | On `/data-review` (`#pipeline`)
- Step 1 sub-panel: Integration status & history table (Status filter: `All`, `Loaded`, `Delayed`, `Pending`, `Failed`; delay hours & row counts) | `HistoryTableCard` | `demand_planner` | Click `View History` in Step 1
- Step 1 Override banner (`feeds_loaded`) | `ReadinessOverrideBanner` | `demand_planner` | On `#pipeline` when pending/delayed feeds exist (or overridden)
- Step 2: Data review — Master data tab (`Product hierarchy` / `Customer hierarchy`, `Tree` / `Treemap` switch, Treemap level selector, Fullscreen toggle, collapsible `DockedDataTable` with search filter) | `DataReviewCard` · `DockedDataTable` | `demand_planner` | On `/data-review` (`#review`), `Master data` tab
- Step 2: Data review — Transactional data tab (`Bar` / `Line` chart type, Measure `Cases`/`Units`/`Value`, Group by `Category`/`S&OP`/`Brand`/`Units`, From/To period selectors, Fullscreen toggle, `DockedDataTable`) | `DataReviewCard` · `TransactionCharts` · `DockedDataTable` | `demand_planner` | On `/data-review` (`#review`), `Transactional data` tab
- Step 3: Data validation — Mapping gaps tab (single row fix menu, Bulk fix menu + CSV/XLSX template download & upload, ReadinessOverrideBanner `mapping_gaps`) | `DataValidationCard` · `BulkFixMenu` · `ValidationExportMenu` | `demand_planner` | On `/data-review` (`#validation`), `Mapping gaps` tab; **Fix confirmation dialog `"Handled in the final release"` is Planned (preview-only flag)**
- Step 3: Data validation — Null values tab (single row replace `Zero`/`Mean`/`Median` menu & confirm modal, Bulk replace menu + template download/upload, ReadinessOverrideBanner `null_values`) | `DataValidationCard` · `BulkFixMenu` | `demand_planner` | On `/data-review` (`#validation`), `Null values` tab
- Step 3: Data validation — Missing items tab (`Re-run integration` button, Bulk upload menu + template download/upload, ReadinessOverrideBanner `missing_items`) | `DataValidationCard` · `BulkFixMenu` | `demand_planner` | On `/data-review` (`#validation`), `Missing items` tab
- Step 4: Innovation (NPD products table, `+ Add innovation` modal with cascading Category/S&OP/Brand & source-unit `HierarchyTreePicker`, delete innovation, manual review checkbox) | `InnovationCard` | `demand_planner` | On `/data-review` (`#innovation`)
- Step 5: Special packs (Combo packs list, `Manage combo packs` drawer to create/edit/delete combo packs and add/remove/adjust SKU components, manual review checkbox) | `SpecialPacksCard` | `demand_planner` | On `/data-review` (`#packs`)
- Step 6: Sign-off (Readiness checklist with manual ticks & per-check `Override` / `Overridden` buttons, blocking items banner, `Sign off data readiness` button, signed-off banner with `Reopen` button, Export readiness report PDF) | `SignoffCard` | `demand_planner` | On `/data-review` (`#signoff`); Sign-off enabled when all 6 steps complete/overridden
- Readiness override modal (System result summary, required reason textarea with minimum character counter, Confirm / Cancel) | `ReadinessOverrideDialog` | `demand_planner` | Click `Override check` on any failed check banner or in Sign-off checklist when not signed off

## Leadership, Cycle Governance & Audit Log (`/leadership`)
- Cycle adjustments card — Table view (sortable 8 columns: Date, Planner, Name, Type, Scope, Change, Status, Comments; click row to inspect `/summary?review=:id`; click comment count to open Comments drawer) | `AdjustmentsCard` | `leadership` | On `/leadership` (`Table` mode)
- Cycle adjustments card — Graph view (`Forecast bridge` Waterfall + `Forecast build-up` with `BuildupSeriesPopover`, click waterfall bar to inspect `/summary?review=:id`) | `AdjustmentsCard` | `leadership` | On `/leadership` (`Graph` mode)
- Cycle controls — Open state (`Freeze cycle` button, readiness helper banner & `DEMO ONLY: complete sign-off` link when readiness `< 6/6`) | `CycleControlsPanel` | `leadership` | On `/leadership` when `cycle.status === 'open'`
- Cycle controls — Frozen state (`Unfreeze cycle` & `Lock cycle` buttons) & Confirm modal with optional audit-log note | `CycleControlsPanel` · `Modal` | `leadership` | On `/leadership` when `cycle.status === 'frozen'`
- Cycle controls — Locked state (`Cycle is locked` notice & Post-lock actions: `Run downstream integrations`, `Run cashup`, `Take / finalize snapshot` with `Not run`/`Running`/`Done`/`Failed` badges and `Run`/`Retry` buttons) | `CycleControlsPanel` | `leadership` | On `/leadership` when `cycle.status === 'locked'`
- Notify team and send meeting invite button (`Coming soon` badge, disabled) | `CycleControlsPanel` | `leadership` | On `/leadership` when `cycle.status === 'locked'` (**Planned**)
- Readiness overrides chip & modal (lists active overrides with check name, user, timestamp, reason) | `CycleControlsPanel` · `Modal` | `leadership` | On `/leadership` when `readiness.overrides.length > 0`
- Collapsible Cycle Audit log (action, timestamp, who, optional note) | `CycleControlsPanel` | `leadership` | On `/leadership`
- Cycle Frozen / Locked banner on planner pages (blocks scenario commits and table edits) | `CycleFrozenBanner` | `demand_planner` | On `/summary` or `/data-review` when `cycle.status` is `'frozen'` or `'locked'`
