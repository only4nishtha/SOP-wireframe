import type { DemandLayerId } from '@shared/demandLayers';
export type Role = 'demand_planner' | 'leadership';

export type ProductLevelNum = 1 | 2 | 3 | 4 | 5;
// Legacy compat
export type ProductLevel = 'brand' | 'product';
export type CustomerLevel = 'customer' | 'customer_group';
export type Uom = 'units' | 'volume' | 'revenue' | 'cases' | 'tons' | 'value';
export type TimeGrain = 'year' | 'half' | 'half_year' | 'quarter' | 'month' | 'week';
export type Measure = 'cases' | 'units' | 'tons' | 'value';
export type { CurrencyCode, VolumeUnit, MeasureGroup, MeasureKey } from '@shared/measure';

export interface User {
  id: string;
  name: string;
  role: Role;
  roleTitle: string;
}

export interface WidgetManifest {
  id: string;
  componentKey: string;
  title?: string;
  order: number;
  props?: Record<string, any>;
}

export interface PageManifest {
  id: string;
  label: string;
  path: string;
  icon: string;
  enabled: boolean;
}

export interface LayoutManifest {
  role: Role;
  roleTitle: string;
  widgets: WidgetManifest[];
  headerControls: {
    showProductLevel: boolean;
    showCustomerLevel: boolean;
    showUom: boolean;
    actions: ('save' | 'commit' | 'table' | 'filter' | 'scenarios')[];
  };
  pages?: PageManifest[];
}

export interface LoginResponse {
  token: string;
  user: User;
  layoutManifest: LayoutManifest;
}

export interface HierarchyNode {
  id: string;
  name: string;
  level: number;
  parentId: string | null;
}

export interface DataRange {
  start: string;
  end: string;
}

export interface MetaOptions {
  dataRange?: DataRange;
  productLevels: Array<{ value: ProductLevel; label: string }>;
  customerLevels: Array<{ value: CustomerLevel; label: string }>;
  uoms: Array<{ value: Uom; label: string }>;
  timeGrains?: Array<{ value: string; label: string }>;
  measures?: Array<{ value: string; label: string }>;
  planningCycles?: Array<{ value: string; label: string }>;
  activities?: Array<{ value: string; label: string }>;
  filters: {
    categories: string[];
    brands: string[];
    products: string[];
    customerGroups: string[];
    customers: string[];
    businessUnits: string[];
  };
}

export interface FilterState {
  timeRange: [number, number];
  startDate: string;
  endDate: string;
  categories: string[];
  brands: string[];
  products: string[];
  customerGroups: string[];
  customers: string[];
  businessUnits: string[];
  planningCycle?: string;
  activity?: string;
  plannerId?: string;
}

export interface KpiItem {
  key: string;
  label: string;
  value: number | null;
  format: 'currency' | 'percent' | 'number';
  growthType?: 'positive' | 'negative' | 'neutral';
  isNeutral?: boolean;
  roValue?: number;
  subValue?: number | null;
  subLabel?: string;
  compareValue?: number | null;
  delta?: number | null;
  pctChange?: number | null;
  compareTo?: string;
  opportunityValue?: number | null;
  riskValue?: number | null;
  opportunityDelta?: number | null;
  riskDelta?: number | null;
  opportunityCompareValue?: number | null;
  riskCompareValue?: number | null;
  opportunityPctChange?: number | null;
  riskPctChange?: number | null;
  draftDelta?: number | null;
  draftOpportunityDelta?: number | null;
  draftRiskDelta?: number | null;
}

export interface ForecastLinePoint {
  time: string;
  forecast: number;
  worstCase: number;
  bestCase: number;
  seriesA?: number;
  seriesB?: number | null;
  delta?: number | null;
  aName?: string;
  bName?: string;
}

export interface ForecastLineResponse {
  points: ForecastLinePoint[];
  compareTo?: string;
  cycleA?: string;
}

export interface ForecastLineSeriesItem {
  id: string;
  label: string;
  kind: 'actual' | 'forecast';
  defaultVisible: boolean;
  values: Array<number | null>;
}

export interface ForecastLinesResponse {
  x: string[];
  series: ForecastLineSeriesItem[];
  currentPeriodIndex?: number;
  overlayMode?: boolean;
  anchorYear?: number;
  opportunity?: number[];
  risk?: number[];
  draftOpportunity?: number[];
  draftRisk?: number[];
  nyOpportunity?: number[];
  nyRisk?: number[];
}

export interface BuildupBarItem {
  id: string;
  label: string;
  values: number[];
}

export interface BuildupResponse {
  x: string[];
  bars: BuildupBarItem[];
  draftValues?: number[];
  lines: ForecastLineSeriesItem[];
  currentPeriodIndex?: number;
  overlayMode?: boolean;
  anchorYear?: number;
}

export interface BuildupCompositionLayer {
  id: string;
  label: string;
  prevValues: number[];
  currValues: number[];
}

export interface BuildupCompositionResponse {
  x: string[];
  currentSnapshotId: string;
  compareSnapshotId: string | null;
  availableCompareSnapshots: Array<{ id: string; label: string }>;
  layers: BuildupCompositionLayer[];
  prevTotals: number[];
  currTotals: number[];
  pctChanges: Array<number | null>;
}

export interface ForecastHealthPoint {
  period: string;
  isActual: boolean;
  accuracy: number | null;
  prevYearAccuracy: number | null;
  bias: number | null;
  actual: number | null;
  forecast: number | null;
  gap: number | null;
}

export interface ForecastHealthResponse {
  points: ForecastHealthPoint[];
  ytdAccuracy: number | null;
  ytdBias: number | null;
  ytdYear: number;
  measure: string;
  currency?: string;
  grain: string;
  hasWeeklyActuals?: boolean;
}

export interface StackedBarItem {
  id?: string;
  category: string;
  hasDrillDown: boolean;
  segments: Record<string, number>;
  total: number;
  seriesA?: number;
  seriesB?: number;
  delta?: number;
  segmentsA?: Record<string, number>;
  segmentsB?: Record<string, number>;
  inScope?: boolean;
  inScopeSegments?: Record<string, boolean>;
  changeDelta?: number;
  changePct?: number;
}

export interface StackedBarResponse {
  level: ProductLevel;
  parent?: string;
  items: StackedBarItem[];
  availableCustomerGroups: string[];
  compareTo?: string;
  cycleA?: string;
}

export interface WaterfallDriver {
  name: string;
  value: number;
}

export interface WaterfallStep {
  name: string;
  value: number;
  type: 'total' | 'increase' | 'decrease';
  start?: number;
  end?: number;
  topDrivers?: WaterfallDriver[];
}

export interface WaterfallResponse {
  steps: WaterfallStep[];
  compareTo?: string;
  cycleA?: string;
}

export type ForecastBridgePeriodKey = 'fy' | 'ytd' | 'ytg';
export type ForecastBridgeView = 'bridge' | 'drivers';

export interface ForecastBridgeStep extends WaterfallStep {
  layerId?: DemandLayerId;
  lastYearValue?: number;
  thisYearValue?: number;
  isReference?: boolean;
  isDraft?: boolean;
}

export interface ForecastBridgeDriverItem {
  id: DemandLayerId;
  label: string;
  level: 1 | 2 | 3;
  parentId?: DemandLayerId;
  children?: DemandLayerId[];
  value: number;
  sharePct: number;
  isSigned: boolean;
}

export interface ForecastBridgePeriodData {
  period: ForecastBridgePeriodKey;
  hasPeriods: boolean;
  periodLabels: string[];
  forecastYear: number;
  lastYearActuals: number;
  thisYearTotal: number;
  steps: ForecastBridgeStep[];
  drivers: ForecastBridgeDriverItem[];
}

export interface ForecastBridgeResponse {
  fy: ForecastBridgePeriodData;
  ytd: ForecastBridgePeriodData;
  ytg: ForecastBridgePeriodData;
}

export interface TreemapNode {
  id?: string;
  name: string;
  value?: number;
  valueA?: number;
  valueB?: number;
  delta?: number;
  pctChange?: number;
  brand?: string;
  category?: string;
  path?: string;
  directChildrenCount?: number;
  parentId?: string | null;
  parentName?: string;
  children?: TreemapNode[];
  color?: string;
  inScope?: boolean;
  changeDelta?: number;
  changePct?: number;
}

export interface TreemapResponse {
  level: ProductLevel;
  data: TreemapNode[];
  compareTo?: string;
  cycleA?: string;
}

export type ScenarioStatus = 'saved' | 'committed';

export interface ScenarioItemRef {
  activityId: string;
  version: number;
}

export interface Scenario {
  id: string;
  name: string;
  status: ScenarioStatus;
  items: ScenarioItemRef[];
  lastModified: string;
  userId: string;
  userName: string;
}

export interface CreateScenarioDto {
  name: string;
  items: ScenarioItemRef[];
  commit?: boolean;
}

export interface UpdateScenarioDto {
  name?: string;
  items?: ScenarioItemRef[];
}

export interface PresetTimeRange {
  timeRange: [number, number];
  startDate: string;
  endDate: string;
}

export interface PresetFilters {
  scope: string[];
  apg: string[];
  planningCycle: string;
  activity: string;
  timeRange: PresetTimeRange | null;
  promo?: import('@shared/demandLayers').PromoFilter;
  abcd?: import('@shared/demandLayers').AbcdFilter;
  layerScope?: import('@shared/demandLayers').ScopeFilter;
}

export type SalesBasis = 'primary' | 'secondary';
export type PackView = 'unexploded' | 'exploded';

export interface PresetView {
  productLevel: ProductLevelNum;
  timeGrain: TimeGrain;
  measure: Uom;
  currency?: import('@shared/measure').CurrencyCode;
  customerView: 'apg';
  salesBasis?: SalesBasis;
  packView?: PackView;
}

export interface Preset {
  id: string;
  userId?: string;
  name: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
  filters: PresetFilters;
  view: PresetView | null;
}

export interface CreatePresetDto {
  name: string;
  isDefault?: boolean;
  filters: PresetFilters;
  view: PresetView | null;
}

export interface UpdatePresetDto {
  name?: string;
  isDefault?: boolean;
  filters?: PresetFilters;
  view?: PresetView | null;
}

export interface MasterDataPreset {
  id: string;
  userId?: string;
  name: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
  categories: string[];
  brands: string[];
}

export interface CreateMasterDataPresetDto {
  name: string;
  isDefault?: boolean;
  categories: string[];
  brands: string[];
}

export interface UpdateMasterDataPresetDto {
  name?: string;
  isDefault?: boolean;
  categories?: string[];
  brands?: string[];
}

export interface PlanningTableRow {
  id: string;
  category?: string;
  sop?: string;
  brand?: string;
  forecastGroup?: string;
  forecastUnit?: string;
  // legacy compat
  product?: string;
  customerGroup: string;
  customer: string;
  apg?: string;
  unitsPerCase?: number;
  kgPerUnit?: number;
  price?: number;
  definitions: {
    opportunity: Record<string, number>;
    actualFcst: Record<string, number>;
    risk: Record<string, number>;
  };
  pastActuals: Record<string, number>;
  diffs?: Record<string, Record<string, number>>;
  definitionsB?: {
    opportunity: Record<string, number>;
    actualFcst: Record<string, number>;
    risk: Record<string, number>;
  };
  pastActualsB?: Record<string, number>;
  lines?: {
    selected: Record<string, number>;
    activityUplift?: Record<string, number>;
    totalAssumptions: Record<string, number>;
    totalAhead: Record<string, number>;
    specialPack: Record<string, number>;
    mixedBrand: Record<string, number>;
    af: Record<string, number>;
    actualsPY1: Record<string, number | null>;
    actualsPY2: Record<string, number | null>;
    growthCur: Record<string, number | null>;
  };
  demandLayers?: Record<string, Record<string, number>>;
  demandLayersB?: Record<string, Record<string, number>>;
}

export interface TableResponse {
  period: string[];
  currentMonthIndex: number;
  level: ProductLevel;
  productLevelNum?: number;
  rows: PlanningTableRow[];
  rowLabels?: Record<string, string>;
  compareTo?: string;
  cycleA?: string;
}

export interface TableEdit {
  rowId: string;
  definitionType: 'opportunity' | 'actualFcst' | 'risk';
  month: string;
  value: number;
  originalValue: number;
}

export interface DraftEditOverlay {
  forecastUnit: string;
  apg: string;
  period: string;
  forecast?: number;
  opportunity?: number;
  risk?: number;
  fuId?: string;
  brand?: string;
  category?: string;
  sop?: string;
  forecastGroup?: string;
  unitsPerCase?: number;
  kgPerUnit?: number;
  price?: number;
}

export interface DataQueryParams {
  productLevel?: ProductLevelNum;
  scope?: string;
  apg?: string;
  timeGrain?: TimeGrain | string;
  measure?: Measure | string;
  uom?: Uom | string;
  from?: string;
  to?: string;
  planningCycle?: string;
  snapshotId?: string;
  compareTo?: string;
  activity?: string;
  scenarioId?: string;
  edits?: DraftEditOverlay[] | Record<string, DraftEditOverlay>;
}

export type FeedType = 'master' | 'transactional';
export type FeedStatus = 'loaded' | 'delayed' | 'pending' | 'failed';

export interface DataReviewFeed {
  id: string;
  name: string;
  type: FeedType;
  expectedDate: string;
  status: FeedStatus;
  loadedAt: string | null;
  rowCount: number | null;
  source: string;
  delayHours?: number;
}

export interface DataReviewHistoryItem {
  id: string;
  feedId: string;
  feedName: string;
  type: FeedType;
  cycle: string;
  expectedDate: string;
  loadedAt: string | null;
  status: FeedStatus;
  delayHours: number;
  rowCount: number | null;
  source: string;
}

import type {
  ReadinessOverride,
  ReadinessOverrideCheckId,
  StepId,
  StepStatus,
  StepStatusValue,
} from '@shared/readiness';
export type {
  ReadinessOverride,
  ReadinessOverrideCheckId,
  StepId,
  StepStatus,
  StepStatusValue,
};

export interface ReadinessCheckItem {
  id: string;
  label: string;
  status: 'passed' | 'failed' | 'pending';
  checked: boolean;
  isManual: boolean;
  details?: string;
  override?: ReadinessOverride | null;
}

export interface DataReviewReadinessResponse {
  totalSteps: number;
  completedSteps: number;
  steps: StepStatus[];
  signedOff: boolean;
  signoff: {
    signedBy: string;
    signedAt: string;
    cycle: string;
  } | null;
  checklist: ReadinessCheckItem[];
  blockingItems: string[];
  overrides?: ReadinessOverride[];
}

export interface SignoffRequest {
  signedBy?: string;
  signedAt?: string;
  cycle?: string;
}

export interface TransactionReviewItem {
  period: string;
  group: string;
  value: number;
  rowCount: number;
  isAnomaly?: 'gap' | 'spike';
}

export interface TransactionReviewQueryParams {
  measure?: 'cases' | 'units' | 'value';
  groupBy?: 'category' | 'sop' | 'brand' | 'units';
  from?: string;
  to?: string;
}

export interface TransactionReviewResponse {
  items: TransactionReviewItem[];
  periods: string[];
  groups: string[];
  measure: 'cases' | 'units' | 'value';
  groupBy: 'category' | 'sop' | 'brand';
  summary: {
    totalValue: number;
    totalRows: number;
    gapCount: number;
    spikeCount: number;
  };
}

export interface MappingGapRow {
  id: string;
  transactionCode: string;
  description: string;
  period: string;
  value: number;
  suggestedMaster: string;
  fixed: boolean;
  fixedType?: 'master' | 'transaction';
  correctedValue?: string;
}

export interface NullValueRow {
  id: string;
  column: string;
  row: string;
  expected: string;
  fixed: boolean;
  replacedWith?: 'zero' | 'mean' | 'median' | 'mode' | 'custom' | null;
  correctedValue?: string;
}

export interface MissingItemRow {
  id: string;
  feedId: string;
  feedName: string;
  description: string;
  fixed?: boolean;
  correctedValue?: string;
}

export interface BulkFixValidationRequest {
  tab: 'mapping' | 'nulls' | 'missing';
  updates: Array<{ id: string; correctedValue: string }>;
}

export interface DataValidationData {
  mappingGaps: {
    count: number;
    rows: MappingGapRow[];
  };
  nullValues: {
    count: number;
    rows: NullValueRow[];
  };
  missingItems: {
    count: number;
    rows: MissingItemRow[];
  };
}

export interface InnovationProduct {
  id: string;
  code: string;
  name: string;
  category: string;
  sopGroup: string;
  brand: string;
  sourceForecastUnits: string[];
  launchMonth: string;
  upliftPct: number;
}

export interface ComboPackComponent {
  id: string;
  name: string;
  code: string;
  quantity: number;
}

export interface ComboPack {
  id: string;
  name: string;
  code: string;
  components: ComboPackComponent[];
}

export type DemandDriverId =
  | 'festive_seasonal'
  | 'promotion_discount'
  | 'price_change'
  | 'trade_scheme'
  | 'marketing_campaign'
  | 'launch_distribution'
  | 'competitor_activity'
  | 'other';

export interface DemandDriver {
  id: DemandDriverId;
  label: string;
}

export interface ActivityScope {
  productLevel: ProductLevelNum;
  nodeIds: string[];
  apgs: string[];
  timeGrain?: TimeGrain;
  monthRange: {
    from: string;
    to: string;
  };
}

export interface ActivityRowEntry {
  nodeId: string;
  apg: string;
  sameInAllPeriods?: boolean;
  uniformValue?: number;
  byPeriod: Record<string, number>;
}

export interface ActivityUplift {
  mode: 'pct' | 'abs' | 'new_value';
  sameInAllPeriods?: boolean;
  byPeriod: Record<string, number>;
  byRow?: Record<string, ActivityRowEntry>;
}

export interface ActivityOverride {
  level: ProductLevelNum;
  nodeId: string;
  apg?: string;
  period: string;
  value: number;
}

export type ActivityKind = 'activity' | 'adjustment';

export interface ActivityVersionSnapshot {
  version: number;
  savedAt: string;
  savedBy: string;
  note: string;
  kind?: ActivityKind;
  name: string;
  driverIds: DemandDriverId[];
  notes: string;
  scope: ActivityScope;
  inputLevel: ProductLevelNum;
  viewTimeGrain?: TimeGrain;
  viewProductLevel?: ProductLevelNum;
  uplift: ActivityUplift;
  overrides: ActivityOverride[];
  leafDeltas?: ActivityLeafDeltaDto[];
  roType?: 'opportunity' | 'risk';
  likelihood?: number;
}

export interface Activity {
  id: string;
  kind: ActivityKind;
  name: string;
  driverIds: DemandDriverId[];
  notes: string;
  ownerUserId: string;
  scope: ActivityScope;
  inputLevel: ProductLevelNum;
  viewTimeGrain?: TimeGrain;
  viewProductLevel?: ProductLevelNum;
  uplift: ActivityUplift;
  overrides: ActivityOverride[];
  leafDeltas?: ActivityLeafDeltaDto[];
  enabled: boolean;
  status: string;
  version: number;
  versions: ActivityVersionSnapshot[];
  totalUpliftUnits?: number;
  totalUpliftPct?: number;
  roType?: 'opportunity' | 'risk';
  likelihood?: number;
  batchId?: string;
  convertedToActivityId?: string;
  convertedToActivityName?: string;
  convertedAt?: string;
  convertedBy?: string;
  convertedFromAssumptionId?: string;
  convertedFromAssumptionName?: string;
  conversionOriginNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityFuLine {
  fuId: string;
  forecastUnit: string;
  fgId: string;
  forecastGroup: string;
  brandId: string;
  brand: string;
  sopId: string;
  sop: string;
  categoryId: string;
  category: string;
  apg: string;
  period: string;
  share: number;
  base: number;
  delta: number;
  result: number;
}

export interface ActivityFlag {
  type: string;
  level?: number;
  nodeId?: string;
  parentId?: string;
  period?: string;
  message: string;
}

export interface ActivityValidationIssue {
  code: string;
  message: string;
  severity: 'error' | 'warning';
  period?: string;
  fuId?: string;
}

export interface ActivityLeafDeltaDto {
  fuId: string;
  apg: string;
  period: string;
  grain?: string;
  deltaUnits: number;
  roType?: 'opportunity' | 'risk';
  likelihood?: number;
}

export interface ActivityLeafSeedItem {
  fuId: string;
  forecastUnit: string;
  fgId: string;
  forecastGroup: string;
  brandId: string;
  brand: string;
  sopId: string;
  sop: string;
  categoryId: string;
  category: string;
  apg: string;
  unitsPerCase: number;
  kgPerUnit: number;
  price: number;
  baseByMonth: Record<string, number>;
  deltaByMonth: Record<string, number>;
  roTypeByMonth?: Record<string, 'opportunity' | 'risk'>;
  likelihoodByMonth?: Record<string, number>;
}

export interface ActivityLeafWeekWeight {
  wLabel: string;
  isActual: boolean;
  monthShares: Array<{ month: string; share: number }>;
}

export interface ActivityLeafSeed {
  months: string[];
  isActualByMonth: Record<string, boolean>;
  weeks: ActivityLeafWeekWeight[];
  items: ActivityLeafSeedItem[];
}

export interface ActivityPreviewRequest {
  scope: ActivityScope;
  inputLevel?: ProductLevelNum;
  uplift: ActivityUplift;
  overrides?: ActivityOverride[];
  leafDeltas?: ActivityLeafDeltaDto[];
  measure?: Measure | string;
  currency?: string;
  planningCycle?: string;
  editingActivityId?: string;
  autoBalance?: boolean | { nodeId?: string; apg?: string; period?: string };
}

export interface ActivityPreviewResponse {
  periods?: string[];
  fuLines: ActivityFuLine[];
  rollupsByLevel: Record<number, any[]>;
  rowsByLevel?: Record<number, import('@shared/activityDisaggregation').ActivityEntryTableRow[]>;
  leafSeed?: ActivityLeafSeed;
  reconciliation?: import('@shared/activityDisaggregation').ActivityReconciliationSummary;
  balancedOverrides?: ActivityOverride[];
  delta: {
    total: number;
    byPeriod: Record<string, number>;
  };
  flags: ActivityFlag[];
  errors?: ActivityValidationIssue[];
  warnings?: ActivityValidationIssue[];
}

export interface CreateActivityDto {
  kind?: ActivityKind;
  name: string;
  driverIds?: DemandDriverId[];
  notes?: string;
  scope: ActivityScope;
  inputLevel?: ProductLevelNum;
  viewTimeGrain?: TimeGrain;
  viewProductLevel?: ProductLevelNum;
  uplift: ActivityUplift;
  overrides?: ActivityOverride[];
  leafDeltas?: ActivityLeafDeltaDto[];
  enabled?: boolean;
  status?: string;
  acknowledgeWarnings?: boolean;
  measure?: Measure | string;
  currency?: string;
  planningCycle?: string;
  note?: string;
  roType?: 'opportunity' | 'risk';
  likelihood?: number;
  batchId?: string;
}

export type UpdateActivityDto = CreateActivityDto;

export type ActivityMode = 'none' | 'edit';

export interface ActivityDraft {
  editingActivityId?: string;
  editingVersion?: number;
  baseVersion?: number;
  convertingFromAssumptionId?: string;
  convertingFromAssumptionName?: string;
  kind: ActivityKind;
  name: string;
  driverIds: DemandDriverId[];
  notes: string;
  scope: ActivityScope | null;
  inputLevel: ProductLevelNum | null;
  viewTimeGrain?: TimeGrain;
  viewProductLevel?: ProductLevelNum;
  uplift: ActivityUplift;
  overrides: ActivityOverride[];
  leafDeltas?: ActivityLeafDeltaDto[];
  roType?: 'opportunity' | 'risk';
  likelihood?: number;
}

export type CycleStatus = 'open' | 'frozen' | 'locked';
export type CycleActionName = 'integrations' | 'cashup' | 'snapshot';
export type CycleActionStatus = 'not_run' | 'running' | 'done' | 'failed';

export interface CycleActionState {
  status: CycleActionStatus;
  updatedAt: string | null;
  byUserId: string | null;
}

export interface CycleAuditEntry {
  ts: string;
  userId: string;
  action: string;
  note?: string;
}

export interface CycleState {
  cycleId: string;
  status: CycleStatus;
  actions: Record<CycleActionName, CycleActionState>;
  auditLog: CycleAuditEntry[];
}

export type AdjustmentType = 'activity' | 'scenario' | 'edit';

export interface AdjustmentScopeSummary {
  productNodes: string[];
  apgs: string[];
  period: { from: string; to: string };
  text: string;
}

export interface ScenarioReviewItem {
  id: string;
  version: number;
  kind: 'activity' | 'adjustment';
  name: string;
  driverId?: string;
  driverLabel?: string;
  scope: AdjustmentScopeSummary;
  deltaUnits: number;
  deltaPct: number;
  deltaValue: number;
  direction: 'up' | 'down' | 'neutral';
  commentCount: number;
}

export interface LeadershipAdjustment {
  id: string;
  name: string;
  type: AdjustmentType;
  plannerId: string;
  plannerName: string;
  createdAt: string;
  scope: AdjustmentScopeSummary;
  deltaUnits: number;
  deltaPct: number;
  deltaValue: number;
  direction: 'up' | 'down' | 'neutral';
  status: string;
  commentCount: number;
  items?: ScenarioReviewItem[];
}

export interface LeadershipWaterfallResponse extends WaterfallResponse {
  mrfTotal: number;
  currentTotal: number;
  netDelta: number;
}

export interface CommentEntry {
  id: string;
  authorId: string;
  authorName?: string;
  text: string;
  createdAt: string;
  editedAt: string | null;
}

export type CommentThreadStatus = 'open' | 'resolved';

export type CommentLinkType = 'general' | 'scenario' | 'activity' | 'adjustment';

export interface CommentThreadLink {
  type: CommentLinkType;
  id: string | null;
}

export interface CommentThread {
  id: string;
  link: CommentThreadLink;
  /** @deprecated Legacy field migrated into `link` */
  adjustmentId?: string | null;
  status: CommentThreadStatus;
  assigneeId: string;
  assigneeName?: string;
  createdById: string;
  createdByName?: string;
  comments: CommentEntry[];
}

export interface AdjustmentDetail extends LeadershipAdjustment {
  readOnly: true;
  comments: CommentThread[];
  notes?: string;
  driverIds?: string[];
  baselineUnits: number;
  adjustedUnits: number;
}



