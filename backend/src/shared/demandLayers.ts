export type PromoFilter = 'all' | 'promo' | 'non_promo';
export type AbcdSegment = 'A' | 'B' | 'C' | 'D';
export type AbcdFilter = 'all' | AbcdSegment;
export type ScopeFilter = 'all' | 'in_scope' | 'out_of_scope';

export type DemandLayerId =
  | 'ml_baseline'
  | 'innovation_repack'
  | 'new_products'
  | 'special_pack'
  | 'mixed_brand'
  | 'repack'
  | 'gifting'
  | 'shipper'
  | 'regular_repack'
  | 'other_out_of_scope'
  | 'post_processing'
  | 'planner_overrides'
  | 'sop_adjustment'
  | 'sop_new_product_innovation'
  | 'sop_customer_events'
  | 'sop_price_changes'
  | 'sop_customer_inventory'
  | 'sop_competition'
  | 'sop_advertising_media'
  | 'sop_weather'
  | 'sop_distribution'
  | 'sop_promo'
  | 'sop_delist';

export interface DemandLayerNode {
  id: DemandLayerId;
  level: 1 | 2 | 3;
  parentId?: DemandLayerId;
  children?: DemandLayerId[];
}

export const DEMAND_LAYER_TREE: DemandLayerNode[] = [
  { id: 'ml_baseline', level: 1 },
  {
    id: 'innovation_repack',
    level: 1,
    children: ['new_products', 'special_pack', 'mixed_brand', 'repack', 'other_out_of_scope'],
  },
  { id: 'new_products', level: 2, parentId: 'innovation_repack' },
  { id: 'special_pack', level: 2, parentId: 'innovation_repack' },
  { id: 'mixed_brand', level: 2, parentId: 'innovation_repack' },
  {
    id: 'repack',
    level: 2,
    parentId: 'innovation_repack',
    children: ['gifting', 'shipper', 'regular_repack'],
  },
  { id: 'gifting', level: 3, parentId: 'repack' },
  { id: 'shipper', level: 3, parentId: 'repack' },
  { id: 'regular_repack', level: 3, parentId: 'repack' },
  { id: 'other_out_of_scope', level: 2, parentId: 'innovation_repack' },
  { id: 'post_processing', level: 1 },
  { id: 'planner_overrides', level: 1 },
  {
    id: 'sop_adjustment',
    level: 1,
    children: [
      'sop_new_product_innovation',
      'sop_customer_events',
      'sop_price_changes',
      'sop_customer_inventory',
      'sop_competition',
      'sop_advertising_media',
      'sop_weather',
      'sop_distribution',
      'sop_promo',
      'sop_delist',
    ],
  },
  { id: 'sop_new_product_innovation', level: 2, parentId: 'sop_adjustment' },
  { id: 'sop_customer_events', level: 2, parentId: 'sop_adjustment' },
  { id: 'sop_price_changes', level: 2, parentId: 'sop_adjustment' },
  { id: 'sop_customer_inventory', level: 2, parentId: 'sop_adjustment' },
  { id: 'sop_competition', level: 2, parentId: 'sop_adjustment' },
  { id: 'sop_advertising_media', level: 2, parentId: 'sop_adjustment' },
  { id: 'sop_weather', level: 2, parentId: 'sop_adjustment' },
  { id: 'sop_distribution', level: 2, parentId: 'sop_adjustment' },
  { id: 'sop_promo', level: 2, parentId: 'sop_adjustment' },
  { id: 'sop_delist', level: 2, parentId: 'sop_adjustment' },
];

export const DEMAND_LAYER_IDS: DemandLayerId[] = DEMAND_LAYER_TREE.map((n) => n.id);

export const L1_DEMAND_LAYER_IDS: DemandLayerId[] = DEMAND_LAYER_TREE.filter((n) => n.level === 1).map((n) => n.id);

export const SOP_REASON_IDS: DemandLayerId[] = [
  'sop_new_product_innovation',
  'sop_customer_events',
  'sop_price_changes',
  'sop_customer_inventory',
  'sop_competition',
  'sop_advertising_media',
  'sop_weather',
  'sop_distribution',
  'sop_promo',
  'sop_delist',
];

export type DemandLayerValues = Record<DemandLayerId, number>;

export function createEmptyDemandLayers(): DemandLayerValues {
  const out = {} as DemandLayerValues;
  for (const id of DEMAND_LAYER_IDS) {
    out[id] = 0;
  }
  return out;
}

/** Deterministic 32-bit FNV-1a hash mapped to [0, 1). */
function hashUnit(key: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) / 0x100000000;
}

/** Deterministic hash mapped to [-1, 1). */
function hashSigned(key: string): number {
  return hashUnit(key) * 2 - 1;
}

/** Deterministic ABCD segment per forecast unit. */
export function getFuAbcdSegment(fuId: string): AbcdSegment {
  const u = hashUnit(`abcd|${fuId}`);
  if (u < 0.25) return 'A';
  if (u < 0.5) return 'B';
  if (u < 0.75) return 'C';
  return 'D';
}

/** Deterministic promo share in [0.12, 0.38] per forecast unit x APG x period. */
export function getPromoShareForCell(fuId: string, apg: string, period: string): number {
  return 0.12 + 0.26 * hashUnit(`promo|${fuId}|${apg}|${period}`);
}

export interface DemandLayerCellInput {
  fuId: string;
  apg: string;
  period: string;
  selected: number;
  totalAssumptions: number;
  specialPack: number;
  mixedBrand: number;
}

/**
 * Deterministically split totalHeaderForecast (selected + totalAssumptions + specialPack + mixedBrand)
 * into L1 > L2 > L3 demand layers for a single forecast unit x APG x period.
 */
export function computeDemandLayersForCell(input: DemandLayerCellInput): DemandLayerValues {
  const { fuId, apg, period, selected, totalAssumptions, specialPack, mixedBrand } = input;
  const seed = `${fuId}|${apg}|${period}`;
  const out = createEmptyDemandLayers();

  const totalHeader = selected + totalAssumptions + specialPack + mixedBrand;
  const absSel = Math.abs(selected);

  // Innovation & repack (~15% of total header): specialPack + mixedBrand + new products, repack, other OOS
  const newProducts = absSel * (0.055 + 0.025 * hashUnit(`${seed}|new_products`));
  const otherOos = absSel * (0.020 + 0.012 * hashUnit(`${seed}|other_oos`));
  const repack = absSel * (0.045 + 0.022 * hashUnit(`${seed}|repack_extra`));

  const giftingShare = 0.28 + 0.14 * hashUnit(`${seed}|gifting`);
  const shipperShare = 0.30 + 0.14 * hashUnit(`${seed}|shipper`);
  const gifting = repack * giftingShare;
  const shipper = repack * shipperShare;
  const regularRepack = repack - gifting - shipper;

  const innovationRepack = newProducts + specialPack + mixedBrand + repack + otherOos;

  // Post-processing (~5% of total header) and planner overrides (~8% of total header)
  const postProcessing = selected * (0.046 + 0.02 * hashUnit(`${seed}|post_proc`));
  const plannerOverrides = selected * (0.075 + 0.03 * hashUnit(`${seed}|overrides`));

  // S&OP adjustment = totalAssumptions; positives ~15%, negatives (Delist, Price changes) ~-8%
  const sopAdjustment = totalAssumptions;
  if (absSel === 0 && totalAssumptions === 0) {
    for (const id of SOP_REASON_IDS) out[id] = 0;
  } else {
    const baseScale = Math.max(absSel, Math.abs(totalAssumptions), 1);
    const delist = -Math.max(1, baseScale * (0.042 + 0.014 * hashUnit(`${seed}|sop_delist`)));
    const priceChanges = -Math.max(1, baseScale * (0.032 + 0.014 * hashUnit(`${seed}|sop_price_changes`)));
    out.sop_delist = delist;
    out.sop_price_changes = priceChanges;

    let otherSum = delist + priceChanges;
    const sopWeights: Partial<Record<DemandLayerId, [number, number]>> = {
      sop_new_product_innovation: [0.024, 0.016],
      sop_customer_events: [0.018, 0.012],
      sop_distribution: [0.014, 0.010],
      sop_advertising_media: [0.011, 0.008],
      sop_customer_inventory: [0.008, 0.007],
      sop_competition: [0.005, 0.005],
      sop_weather: [0.003, 0.004],
    };
    for (const id of SOP_REASON_IDS) {
      if (id === 'sop_delist' || id === 'sop_price_changes' || id === 'sop_promo') continue;
      const [baseW, spreadW] = sopWeights[id] ?? [0.010, 0.010];
      const val = baseScale * (baseW + spreadW * hashUnit(`${seed}|${id}`));
      out[id] = val;
      otherSum += val;
    }
    out.sop_promo = sopAdjustment - otherSum;
  }

  out.new_products = newProducts;
  out.special_pack = specialPack;
  out.mixed_brand = mixedBrand;
  out.repack = repack;
  out.gifting = gifting;
  out.shipper = shipper;
  out.regular_repack = regularRepack;
  out.other_out_of_scope = otherOos;
  out.innovation_repack = innovationRepack;
  out.post_processing = postProcessing;
  out.planner_overrides = plannerOverrides;
  out.sop_adjustment = sopAdjustment;

  // ML baseline is the remainder so L1 sums to totalHeaderForecast
  out.ml_baseline = totalHeader - (innovationRepack + postProcessing + plannerOverrides + sopAdjustment);

  return out;
}

/**
 * Round aggregated demand layers to integers while preserving exact parent = sum(children)
 * and sum(L1) = totalHeaderRounded.
 */
export function finalizeRoundedDemandLayers(
  raw: DemandLayerValues | undefined,
  totalHeaderRounded: number,
  totalAssumptionsRounded: number,
  specialPackRounded = 0,
  mixedBrandRounded = 0,
  scopeFilter: ScopeFilter = 'all'
): DemandLayerValues {
  const out = createEmptyDemandLayers();
  if (!raw) {
    if (scopeFilter === 'out_of_scope') {
      out.special_pack = specialPackRounded;
      out.mixed_brand = mixedBrandRounded;
      out.other_out_of_scope = totalHeaderRounded - specialPackRounded - mixedBrandRounded;
      out.innovation_repack = totalHeaderRounded;
      return out;
    }
    if (scopeFilter === 'in_scope') {
      out.sop_adjustment = totalAssumptionsRounded;
      out.sop_promo = totalAssumptionsRounded;
      out.ml_baseline = totalHeaderRounded - totalAssumptionsRounded;
      return out;
    }
    out.special_pack = specialPackRounded;
    out.mixed_brand = mixedBrandRounded;
    out.innovation_repack = specialPackRounded + mixedBrandRounded;
    out.sop_adjustment = totalAssumptionsRounded;
    out.sop_promo = totalAssumptionsRounded;
    out.ml_baseline = totalHeaderRounded - out.innovation_repack - totalAssumptionsRounded;
    return out;
  }

  if (scopeFilter !== 'in_scope') {
    out.gifting = Math.round(raw.gifting || 0);
    out.shipper = Math.round(raw.shipper || 0);
    out.regular_repack = Math.round(raw.regular_repack || 0);
    out.repack = out.gifting + out.shipper + out.regular_repack;

    out.new_products = Math.round(raw.new_products || 0);
    out.special_pack = specialPackRounded;
    out.mixed_brand = mixedBrandRounded;
    out.other_out_of_scope = Math.round(raw.other_out_of_scope || 0);
    out.innovation_repack =
      out.new_products + out.special_pack + out.mixed_brand + out.repack + out.other_out_of_scope;
  }

  if (scopeFilter === 'out_of_scope') {
    const diff = totalHeaderRounded - out.innovation_repack;
    out.other_out_of_scope += diff;
    out.innovation_repack = totalHeaderRounded;
    return out;
  }

  out.post_processing = Math.round(raw.post_processing || 0);
  out.planner_overrides = Math.round(raw.planner_overrides || 0);

  let sopSumExceptPromo = 0;
  for (const id of SOP_REASON_IDS) {
    if (id === 'sop_promo') continue;
    const rounded = Math.round(raw[id] || 0);
    // Guarantee Delist remains <= 0 (and < 0 if raw was negative)
    out[id] = id === 'sop_delist' && raw[id] < 0 && rounded === 0 ? -1 : rounded;
    sopSumExceptPromo += out[id];
  }
  out.sop_adjustment = totalAssumptionsRounded;
  out.sop_promo = totalAssumptionsRounded - sopSumExceptPromo;

  out.ml_baseline =
    totalHeaderRounded -
    (out.innovation_repack + out.post_processing + out.planner_overrides + out.sop_adjustment);

  return out;
}
