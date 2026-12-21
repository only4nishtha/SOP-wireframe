import { Activity } from '../types';

export interface ActivityFuDeltaEntry {
  fuId: string;
  apg: string;
  period: string; // period label at the item's grain
  grain?: string; // 'year' | 'half' | 'quarter' | 'month' | 'week'
  deltaUnits: number; // in base units
}

export interface StoredActivity extends Activity {
  fuDeltas?: ActivityFuDeltaEntry[];
  fuDeltasByVersion?: Record<number, ActivityFuDeltaEntry[]>;
}

function stripInternal({ fuDeltas: _f, fuDeltasByVersion: _fv, ...rest }: StoredActivity): Activity {
  return {
    ...rest,
    kind: rest.kind ?? 'activity',
    driverIds: rest.driverIds && rest.driverIds.length > 0 ? [rest.driverIds[0]] : [],
  };
}

export class ActivityRepository {
  private activities: StoredActivity[] = [];

  async listByUser(userId: string): Promise<Activity[]> {
    return this.activities
      .filter((a) => a.ownerUserId === userId)
      .map(stripInternal);
  }

  async findById(id: string): Promise<StoredActivity | undefined> {
    return this.activities.find((a) => a.id === id);
  }

  findByIdSync(id: string): StoredActivity | undefined {
    return this.activities.find((a) => a.id === id);
  }

  getVersionFuDeltasSync(id: string, version: number): ActivityFuDeltaEntry[] | undefined {
    const act = this.findByIdSync(id);
    if (!act) return undefined;
    if (act.fuDeltasByVersion && act.fuDeltasByVersion[version]) {
      return act.fuDeltasByVersion[version];
    }
    if (act.version === version) {
      return act.fuDeltas;
    }
    return act.fuDeltas;
  }

  async create(activity: StoredActivity): Promise<Activity> {
    this.activities.unshift(activity);
    return stripInternal(activity);
  }

  async update(id: string, userId: string, updates: Partial<StoredActivity>): Promise<Activity | undefined> {
    const index = this.activities.findIndex((a) => a.id === id && a.ownerUserId === userId);
    if (index === -1) return undefined;
    this.activities[index] = {
      ...this.activities[index],
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    return stripInternal(this.activities[index]);
  }

  async replace(id: string, userId: string, next: StoredActivity): Promise<Activity | undefined> {
    const index = this.activities.findIndex((a) => a.id === id && a.ownerUserId === userId);
    if (index === -1) return undefined;
    this.activities[index] = next;
    return stripInternal(next);
  }

  async delete(id: string, userId: string): Promise<boolean> {
    const index = this.activities.findIndex((a) => a.id === id && a.ownerUserId === userId);
    if (index === -1) return false;
    this.activities.splice(index, 1);
    return true;
  }

  getAllSync(): StoredActivity[] {
    return [...this.activities];
  }

  getEnabledActivitiesSync(userId?: string): StoredActivity[] {
    return this.activities.filter(
      (a) => a.enabled && !a.convertedToActivityId && (!userId || a.ownerUserId === userId)
    );
  }
}

export const activityRepository = new ActivityRepository();

