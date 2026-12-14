import { request } from './apiClient';
import {
  getCompletedStepsCount,
  getStepStatuses,
  MIN_OVERRIDE_REASON_LENGTH,
  ReadinessOverride,
  ReadinessOverrideCheckId,
} from '@shared/readiness';
import {
  BulkFixValidationRequest,
  ComboPack,
  DataReviewFeed,
  DataReviewHistoryItem,
  DataReviewReadinessResponse,
  DataValidationData,
  InnovationProduct,
  ReadinessCheckItem,
  SignoffRequest,
  TransactionReviewQueryParams,
  TransactionReviewResponse,
} from '../types';

const isDemoMode = (): boolean => import.meta.env.VITE_DEMO_MODE !== 'false';
const DEMO_OVERRIDES_KEY = 'sop_demo_readiness_overrides_cycle_2026_12';
const DEMO_INNOVATIONS_KEY = 'sop_demo_innovations_v1';
const DEMO_COMBOS_KEY = 'sop_demo_combos_v1';

const DEFAULT_DEMO_INNOVATIONS: InnovationProduct[] = [
  {
    id: 'inn-demo-1',
    code: 'NPD-2026-001',
    name: 'Dove Scalp Detox Serum 150ml',
    category: 'Personal Care',
    sopGroup: 'Hair Care',
    brand: 'Dove',
    sourceForecastUnits: ['Dove Nourishing Shampoo'],
    launchMonth: '2026-03',
    upliftPct: 12,
  },
];

const DEFAULT_DEMO_COMBOS: ComboPack[] = [
  {
    id: 'combo-demo-1',
    name: 'Dove Hair Care Festive Duo',
    code: 'COMBO-UNL-01',
    components: [
      { id: 'c-1', name: 'Dove Nourishing Shampoo', code: 'SKU-DOVE-SHP', quantity: 1 },
      { id: 'c-2', name: 'Dove Intensive Repair Conditioner', code: 'SKU-DOVE-CND', quantity: 1 },
    ],
  },
];

function readDemoList<T>(key: string, fallback: T[]): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw) as T[];
  } catch {}
  try {
    localStorage.setItem(key, JSON.stringify(fallback));
  } catch {}
  return fallback;
}

function writeDemoList<T>(key: string, items: T[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {}
}

function getDemoUserId(): string {
  try {
    const raw = localStorage.getItem('sop_user');
    if (raw) {
      const u = JSON.parse(raw);
      return u?.id || u?.name || 'demand_planner';
    }
  } catch {}
  return 'demand_planner';
}

function readDemoOverrides(): ReadinessOverride[] {
  try {
    const raw = localStorage.getItem(DEMO_OVERRIDES_KEY);
    return raw ? (JSON.parse(raw) as ReadinessOverride[]) : [];
  } catch {
    return [];
  }
}

function writeDemoOverrides(overrides: ReadinessOverride[]): void {
  try {
    localStorage.setItem(DEMO_OVERRIDES_KEY, JSON.stringify(overrides));
  } catch {}
}

function buildDemoReadiness(overrides: ReadinessOverride[]): DataReviewReadinessResponse {
  const overrideMap = new Map(overrides.map((o) => [o.checkId, o]));
  const feeds = [
    { id: 'f1', name: 'Product Master', status: 'loaded' as const },
    { id: 'f2', name: 'Customer Master', status: 'loaded' as const },
    { id: 'f3', name: 'Primary Sales', status: 'loaded' as const },
    { id: 'f4', name: 'Secondary Sales', status: 'delayed' as const },
    { id: 'f5', name: 'Inventory', status: 'pending' as const },
  ];
  const mappingGapsCount = 25;
  const nullValuesCount = 12;
  const missingItemsCount = 3;
  const steps = getStepStatuses({
    feeds,
    mappingGapsCount,
    nullValuesCount,
    missingItemsCount,
    innovationReviewed: false,
    comboPacksReviewed: false,
    signedOff: false,
    overrides,
  });
  const feedsOverride = overrideMap.get('feeds_loaded') ?? null;
  const mappingOverride = overrideMap.get('mapping_gaps') ?? null;
  const nullsOverride = overrideMap.get('null_values') ?? null;
  const missingOverride = overrideMap.get('missing_items') ?? null;

  const blockingItems: string[] = [];
  if (!feedsOverride) blockingItems.push('Secondary Sales feed not loaded (delayed)');
  if (!mappingOverride) blockingItems.push(`${mappingGapsCount} missing product mappings pending resolution`);
  if (!nullsOverride) blockingItems.push(`${nullValuesCount} null values pending replacement`);
  if (!missingOverride) blockingItems.push(`${missingItemsCount} missing feed items pending resolution`);
  blockingItems.push('Innovation review pending');
  blockingItems.push('Combo packs review pending');

  const checklist: ReadinessCheckItem[] = [
    {
      id: 'feeds_loaded',
      label: '5 feeds loaded',
      status: feedsOverride ? 'passed' : 'failed',
      checked: Boolean(feedsOverride),
      isManual: false,
      override: feedsOverride,
      details: '3/5 feeds loaded (Secondary Sales, Inventory)',
    },
    {
      id: 'mapping_gaps',
      label: `${mappingGapsCount} mapping gaps`,
      status: mappingOverride ? 'passed' : 'failed',
      checked: Boolean(mappingOverride),
      isManual: false,
      override: mappingOverride,
      details: `${mappingGapsCount} missing product mappings detected`,
    },
    {
      id: 'null_values',
      label: `${nullValuesCount} null values`,
      status: nullsOverride ? 'passed' : 'failed',
      checked: Boolean(nullsOverride),
      isManual: false,
      override: nullsOverride,
      details: `${nullValuesCount} null critical values require replacement`,
    },
    {
      id: 'missing_items',
      label: `${missingItemsCount} missing items`,
      status: missingOverride ? 'passed' : 'failed',
      checked: Boolean(missingOverride),
      isManual: false,
      override: missingOverride,
      details: `${missingItemsCount} feed exceptions require re-run or resolution`,
    },
    {
      id: 'innovation_reviewed',
      label: 'Innovation reviewed',
      status: 'pending',
      checked: false,
      isManual: true,
      details: 'NPD launches, cannibalisation & phase-ins verified',
    },
    {
      id: 'combo_packs_reviewed',
      label: 'Combo packs reviewed',
      status: 'pending',
      checked: false,
      isManual: true,
      details: 'Promotional bundles & special pack BOMs verified',
    },
  ];

  return {
    totalSteps: steps.length,
    completedSteps: getCompletedStepsCount(steps),
    steps,
    signedOff: false,
    signoff: null,
    checklist,
    blockingItems,
    overrides,
  };
}

export const dataReviewService = {
  getPipeline(): Promise<DataReviewFeed[]> {
    return request<DataReviewFeed[]>('/data-review/pipeline');
  },

  getHistory(): Promise<DataReviewHistoryItem[]> {
    return request<DataReviewHistoryItem[]>('/data-review/history');
  },

  async getReadiness(): Promise<DataReviewReadinessResponse> {
    try {
      return await request<DataReviewReadinessResponse>('/data-review/readiness');
    } catch (err) {
      if (isDemoMode()) {
        return buildDemoReadiness(readDemoOverrides());
      }
      throw err;
    }
  },

  getCalendarFeeds(): Promise<any[]> {
    return request<any[]>('/data-review/calendar');
  },

  loadFeed(id: string): Promise<DataReviewFeed> {
    return request<DataReviewFeed>(`/data-review/pipeline/${id}/load`, {
      method: 'POST',
    });
  },

  updateReadiness(patch: {
    innovationReviewed?: boolean;
    comboPacksReviewed?: boolean;
  }): Promise<DataReviewReadinessResponse> {
    return request<DataReviewReadinessResponse>('/data-review/readiness', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  async setReadinessOverride(
    checkId: ReadinessOverrideCheckId,
    reason: string
  ): Promise<DataReviewReadinessResponse> {
    try {
      return await request<DataReviewReadinessResponse>('/data-review/readiness/overrides', {
        method: 'POST',
        body: JSON.stringify({ checkId, reason }),
      });
    } catch (err) {
      if (isDemoMode()) {
        const trimmed = reason.trim();
        if (trimmed.length < MIN_OVERRIDE_REASON_LENGTH) {
          throw new Error(`Override reason must be at least ${MIN_OVERRIDE_REASON_LENGTH} characters.`);
        }
        const current = readDemoOverrides().filter((o) => o.checkId !== checkId);
        const next: ReadinessOverride[] = [
          ...current,
          {
            checkId,
            byUserId: getDemoUserId(),
            reason: trimmed,
            at: new Date().toISOString(),
          },
        ];
        writeDemoOverrides(next);
        return buildDemoReadiness(next);
      }
      throw err;
    }
  },

  async removeReadinessOverride(
    checkId: ReadinessOverrideCheckId
  ): Promise<DataReviewReadinessResponse> {
    try {
      return await request<DataReviewReadinessResponse>(
        `/data-review/readiness/overrides/${checkId}`,
        { method: 'DELETE' }
      );
    } catch (err) {
      if (isDemoMode()) {
        const next = readDemoOverrides().filter((o) => o.checkId !== checkId);
        writeDemoOverrides(next);
        return buildDemoReadiness(next);
      }
      throw err;
    }
  },

  signoff(data: SignoffRequest): Promise<DataReviewReadinessResponse> {
    return request<DataReviewReadinessResponse>('/data-review/signoff', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  reopen(): Promise<DataReviewReadinessResponse> {
    return request<DataReviewReadinessResponse>('/data-review/reopen', {
      method: 'POST',
    });
  },

  getTransactions(params: TransactionReviewQueryParams = {}): Promise<TransactionReviewResponse> {
    const sp = new URLSearchParams();
    if (params.measure) sp.set('measure', params.measure);
    if (params.groupBy) sp.set('groupBy', params.groupBy);
    if (params.from) sp.set('from', params.from);
    if (params.to) sp.set('to', params.to);
    const qs = sp.toString() ? `?${sp.toString()}` : '';
    return request<TransactionReviewResponse>(`/data-review/transactions${qs}`);
  },

  getValidationData(): Promise<DataValidationData> {
    return request<DataValidationData>('/data-review/validation');
  },

  fixMappingGap(id: string, fixType: 'master' | 'transaction' = 'master'): Promise<DataValidationData> {
    return request<DataValidationData>(`/data-review/validation/mapping-gaps/${id}/fix`, {
      method: 'POST',
      body: JSON.stringify({ fixType }),
    });
  },

  replaceNullValue(id: string, method: 'zero' | 'mean' | 'median' | 'mode'): Promise<DataValidationData> {
    return request<DataValidationData>(`/data-review/validation/null-values/${id}/replace`, {
      method: 'POST',
      body: JSON.stringify({ method }),
    });
  },

  rerunMissingIntegration(): Promise<{ success: boolean; pendingFeeds: string[] }> {
    return request<{ success: boolean; pendingFeeds: string[] }>('/data-review/validation/rerun-integration', {
      method: 'POST',
    });
  },

  bulkFixValidation(payload: BulkFixValidationRequest): Promise<DataValidationData> {
    return request<DataValidationData>('/data-review/validation/bulk-fix', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getInnovations(): Promise<InnovationProduct[]> {
    try {
      return await request<InnovationProduct[]>('/data-review/innovations');
    } catch (err) {
      if (isDemoMode()) return readDemoList(DEMO_INNOVATIONS_KEY, DEFAULT_DEMO_INNOVATIONS);
      throw err;
    }
  },

  async addInnovation(product: Omit<InnovationProduct, 'id'>): Promise<InnovationProduct> {
    try {
      return await request<InnovationProduct>('/data-review/innovations', {
        method: 'POST',
        body: JSON.stringify(product),
      });
    } catch (err) {
      if (isDemoMode()) {
        const list = readDemoList(DEMO_INNOVATIONS_KEY, DEFAULT_DEMO_INNOVATIONS);
        const created: InnovationProduct = { ...product, id: `inn-${Date.now()}` };
        writeDemoList(DEMO_INNOVATIONS_KEY, [...list, created]);
        return created;
      }
      throw err;
    }
  },

  async deleteInnovation(id: string): Promise<{ success: boolean }> {
    try {
      return await request<{ success: boolean }>(`/data-review/innovations/${id}`, {
        method: 'DELETE',
      });
    } catch (err) {
      if (isDemoMode()) {
        const list = readDemoList(DEMO_INNOVATIONS_KEY, DEFAULT_DEMO_INNOVATIONS);
        writeDemoList(DEMO_INNOVATIONS_KEY, list.filter((i) => i.id !== id));
        return { success: true };
      }
      throw err;
    }
  },

  async getCombos(): Promise<ComboPack[]> {
    try {
      return await request<ComboPack[]>('/data-review/combos');
    } catch (err) {
      if (isDemoMode()) return readDemoList(DEMO_COMBOS_KEY, DEFAULT_DEMO_COMBOS);
      throw err;
    }
  },

  async createCombo(combo: Omit<ComboPack, 'id'>): Promise<ComboPack> {
    try {
      return await request<ComboPack>('/data-review/combos', {
        method: 'POST',
        body: JSON.stringify(combo),
      });
    } catch (err) {
      if (isDemoMode()) {
        const list = readDemoList(DEMO_COMBOS_KEY, DEFAULT_DEMO_COMBOS);
        const created: ComboPack = { ...combo, id: `combo-${Date.now()}` };
        writeDemoList(DEMO_COMBOS_KEY, [...list, created]);
        return created;
      }
      throw err;
    }
  },

  async updateCombo(id: string, combo: Partial<ComboPack>): Promise<ComboPack> {
    try {
      return await request<ComboPack>(`/data-review/combos/${id}`, {
        method: 'PUT',
        body: JSON.stringify(combo),
      });
    } catch (err) {
      if (isDemoMode()) {
        const list = readDemoList(DEMO_COMBOS_KEY, DEFAULT_DEMO_COMBOS);
        const updated = list.map((c) => (c.id === id ? { ...c, ...combo } : c));
        writeDemoList(DEMO_COMBOS_KEY, updated);
        return updated.find((c) => c.id === id)!;
      }
      throw err;
    }
  },

  async deleteCombo(id: string): Promise<{ success: boolean }> {
    try {
      return await request<{ success: boolean }>(`/data-review/combos/${id}`, {
        method: 'DELETE',
      });
    } catch (err) {
      if (isDemoMode()) {
        const list = readDemoList(DEMO_COMBOS_KEY, DEFAULT_DEMO_COMBOS);
        writeDemoList(DEMO_COMBOS_KEY, list.filter((c) => c.id !== id));
        return { success: true };
      }
      throw err;
    }
  },
};



