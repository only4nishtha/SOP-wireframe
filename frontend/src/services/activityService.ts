import { ApiError, request } from './apiClient';
import {
  Activity,
  ActivityPreviewRequest,
  ActivityPreviewResponse,
  ActivityVersionSnapshot,
  CreateActivityDto,
  DemandDriver,
  UpdateActivityDto,
} from '../types';
import {
  applyActivityVersion,
  createVersionedActivity,
  duplicateActivity as duplicateVersionedActivity,
  estimateDemoActivityUplift,
  getActivityVersions,
  SharedActivityRecord,
} from '../../../backend/src/utils/activityVersioning';

const isDemoMode = (): boolean =>
  import.meta.env.VITE_DEMO_MODE === 'true';

const DEMO_DRIVERS: DemandDriver[] = [
  { id: 'promotion_discount', label: 'Promotion / Discount' },
  { id: 'price_change', label: 'Price change' },
  { id: 'trade_scheme', label: 'Trade scheme' },
  { id: 'marketing_campaign', label: 'Marketing campaign' },
  { id: 'launch_distribution', label: 'Launch / Distribution' },
  { id: 'competitor_activity', label: 'Competitor activity' },
  { id: 'other', label: 'Other' },
];

function getDemoUser(): { id: string; name: string } {
  try {
    const raw = localStorage.getItem('sop_user');
    if (raw) {
      const u = JSON.parse(raw);
      return { id: u?.id || 'demo', name: u?.name || u?.email || 'Demo User' };
    }
  } catch {}
  return { id: 'demo', name: 'Demo User' };
}

function getDemoStorageKey(): string {
  return `sop_demo_activities_${getDemoUser().id}`;
}

function normalizeActivity(a: Activity): Activity {
  return {
    ...a,
    kind: a.kind ?? 'activity',
    driverIds: a.driverIds && a.driverIds.length > 0 ? [a.driverIds[0]] : [],
  };
}

function readDemoActivities(): Activity[] {
  try {
    const raw = localStorage.getItem(getDemoStorageKey());
    const list = raw ? (JSON.parse(raw) as Activity[]) : [];
    return list.map(normalizeActivity);
  } catch {
    return [];
  }
}

function writeDemoActivities(list: Activity[]): void {
  try {
    localStorage.setItem(getDemoStorageKey(), JSON.stringify(list));
  } catch {}
}

export const activityService = {
  async getDrivers(): Promise<DemandDriver[]> {
    if (isDemoMode()) return DEMO_DRIVERS;
    return request<DemandDriver[]>('/activities/drivers');
  },

  async list(): Promise<Activity[]> {
    if (isDemoMode()) return readDemoActivities();
    const list = await request<Activity[]>('/activities');
    return list.map(normalizeActivity);
  },

  async preview(payload: ActivityPreviewRequest): Promise<ActivityPreviewResponse> {
    if (isDemoMode()) {
      const summary = estimateDemoActivityUplift(payload.uplift, payload.overrides);
      return {
        fuLines: [],
        rollupsByLevel: {},
        delta: { total: summary.totalUpliftUnits, byPeriod: payload.uplift?.byPeriod || {} },
        flags: [],
        errors: [],
        warnings: [],
      };
    }
    return request<ActivityPreviewResponse>('/activities/preview', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async create(payload: CreateActivityDto): Promise<Activity> {
    if (isDemoMode()) {
      const name = (payload.name || '').trim();
      if (!name) throw new ApiError('Activity name cannot be empty', 400);
      const user = getDemoUser();
      const now = new Date().toISOString();
      const id = `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const summary = estimateDemoActivityUplift(payload.uplift, payload.overrides);
      const created = createVersionedActivity<Activity & SharedActivityRecord>(
        id,
        { ...payload, name },
        user.id,
        user.name,
        now,
        summary
      );
      const list = readDemoActivities();
      writeDemoActivities([created, ...list]);
      return created;
    }
    const created = await request<Activity>('/activities', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return normalizeActivity(created);
  },

  async bulkCreate(
    items: CreateActivityDto[],
    requestedBatchId?: string
  ): Promise<{ batchId: string; created: Activity[] }> {
    if (isDemoMode()) {
      const batchId =
        (requestedBatchId || '').trim() ||
        `batch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const user = getDemoUser();
      const now = new Date().toISOString();
      const created: Activity[] = items.map((payload, idx) => {
        const id = `act_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
        const summary = estimateDemoActivityUplift(payload.uplift, payload.overrides);
        return createVersionedActivity<Activity & SharedActivityRecord>(
          id,
          { ...payload, name: payload.name.trim(), batchId, note: payload.note || `Bulk import (${batchId})` },
          user.id,
          user.name,
          now,
          summary
        );
      });
      const list = readDemoActivities();
      writeDemoActivities([...created.slice().reverse(), ...list]);
      return { batchId, created };
    }
    return request<{ batchId: string; created: Activity[] }>('/activities/bulk', {
      method: 'POST',
      body: JSON.stringify({ items, batchId: requestedBatchId }),
    });
  },

  async update(id: string, payload: UpdateActivityDto): Promise<Activity> {
    if (isDemoMode()) {
      const name = (payload.name || '').trim();
      if (!name) throw new ApiError('Activity name cannot be empty', 400);
      const list = readDemoActivities();
      const idx = list.findIndex((a) => a.id === id);
      if (idx === -1) throw new ApiError('Activity not found', 404);
      const user = getDemoUser();
      const now = new Date().toISOString();
      const summary = estimateDemoActivityUplift(payload.uplift, payload.overrides);
      const updated = applyActivityVersion<Activity & SharedActivityRecord>(
        list[idx] as Activity & SharedActivityRecord,
        { ...payload, name },
        user.name,
        now,
        summary
      );
      const next = [...list];
      next[idx] = updated;
      writeDemoActivities(next);
      return updated;
    }
    const updated = await request<Activity>(`/activities/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return normalizeActivity(updated);
  },

  async getVersions(id: string): Promise<ActivityVersionSnapshot[]> {
    if (isDemoMode()) {
      const found = readDemoActivities().find((a) => a.id === id);
      if (!found) throw new ApiError('Activity not found', 404);
      return getActivityVersions(found as SharedActivityRecord) as ActivityVersionSnapshot[];
    }
    return request<ActivityVersionSnapshot[]>(`/activities/${id}/versions`);
  },

  async duplicate(id: string): Promise<Activity> {
    if (isDemoMode()) {
      const list = readDemoActivities();
      const found = list.find((a) => a.id === id);
      if (!found) throw new ApiError('Activity not found', 404);
      const user = getDemoUser();
      const now = new Date().toISOString();
      const newId = `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const copy = duplicateVersionedActivity<Activity & SharedActivityRecord>(
        found as Activity & SharedActivityRecord,
        newId,
        user.name,
        now
      );
      writeDemoActivities([copy, ...list]);
      return copy;
    }
    const copy = await request<Activity>(`/activities/${id}/duplicate`, {
      method: 'POST',
    });
    return normalizeActivity(copy);
  },

  async convertAssumption(
    id: string,
    dto: CreateActivityDto & { conversionOriginNote?: string }
  ): Promise<{ adjustment: Activity; assumption: Activity }> {
    if (isDemoMode()) {
      const list = readDemoActivities();
      const idx = list.findIndex((a) => a.id === id);
      if (idx === -1) throw new ApiError('Assumption not found', 404);
      const source = list[idx];
      if (source.convertedToActivityId) {
        throw new ApiError(`Already converted to "${source.convertedToActivityName || source.convertedToActivityId}"`, 409);
      }
      const user = getDemoUser();
      const now = new Date().toISOString();
      const newId = `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const created = createVersionedActivity<Activity & SharedActivityRecord>(
        newId,
        { ...dto, kind: 'activity', enabled: dto.enabled !== undefined ? dto.enabled : true },
        user.id,
        user.name,
        now
      );
      const updatedAdj: Activity = {
        ...created,
        convertedFromAssumptionId: source.id,
        convertedFromAssumptionName: source.name,
        conversionOriginNote: dto.conversionOriginNote,
      };
      const updatedSource: Activity = {
        ...source,
        enabled: false,
        status: 'converted',
        convertedToActivityId: updatedAdj.id,
        convertedToActivityName: updatedAdj.name,
        convertedAt: now,
        convertedBy: user.name,
        updatedAt: now,
      };
      const next = [...list];
      next[idx] = updatedSource;
      writeDemoActivities([updatedAdj, ...next]);
      return { adjustment: updatedAdj, assumption: updatedSource };
    }
    return request<{ adjustment: Activity; assumption: Activity }>(`/activities/${id}/convert`, {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  },

  async toggleEnabled(id: string, enabled: boolean): Promise<Activity> {
    if (isDemoMode()) {
      const list = readDemoActivities();
      const idx = list.findIndex((a) => a.id === id);
      if (idx === -1) throw new ApiError('Activity not found', 404);
      const updated = { ...list[idx], enabled: Boolean(enabled), updatedAt: new Date().toISOString() };
      const next = [...list];
      next[idx] = updated;
      writeDemoActivities(next);
      return updated;
    }
    const updated = await request<Activity>(`/activities/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled }),
    });
    return normalizeActivity(updated);
  },

  async delete(id: string): Promise<{ success: boolean; message: string }> {
    if (isDemoMode()) {
      const list = readDemoActivities();
      const next = list.filter((a) => a.id !== id);
      if (next.length === list.length) throw new ApiError('Activity not found', 404);
      writeDemoActivities(next);
      return { success: true, message: 'Activity deleted successfully' };
    }
    return request<{ success: boolean; message: string }>(`/activities/${id}`, {
      method: 'DELETE',
    });
  },
};
