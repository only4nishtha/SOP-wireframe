import { Activity } from '../types';

export interface ActivityFuDeltaEntry {
  fuId: string;
  apg: string;
  period: string; // 'MMM YY' label
  deltaUnits: number; // in base units
}

export interface StoredActivity extends Activity {
  fuDeltas?: ActivityFuDeltaEntry[];
}

export class ActivityRepository {
  private activities: StoredActivity[] = [];

  async listByUser(userId: string): Promise<Activity[]> {
    return this.activities
      .filter((a) => a.ownerUserId === userId)
      .map(({ fuDeltas: _fuDeltas, ...rest }) => rest);
  }

  async findById(id: string): Promise<StoredActivity | undefined> {
    return this.activities.find((a) => a.id === id);
  }

  async create(activity: StoredActivity): Promise<Activity> {
    this.activities.unshift(activity);
    const { fuDeltas: _fuDeltas, ...rest } = activity;
    return rest;
  }

  async update(id: string, userId: string, updates: Partial<StoredActivity>): Promise<Activity | undefined> {
    const index = this.activities.findIndex((a) => a.id === id && a.ownerUserId === userId);
    if (index === -1) return undefined;
    this.activities[index] = {
      ...this.activities[index],
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    const { fuDeltas: _fuDeltas, ...rest } = this.activities[index];
    return rest;
  }

  async replace(id: string, userId: string, next: StoredActivity): Promise<Activity | undefined> {
    const index = this.activities.findIndex((a) => a.id === id && a.ownerUserId === userId);
    if (index === -1) return undefined;
    this.activities[index] = next;
    const { fuDeltas: _fuDeltas, ...rest } = next;
    return rest;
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
      (a) => a.enabled && (!userId || a.ownerUserId === userId)
    );
  }

  reset(): void {
    this.activities = [];
  }
}

export const activityRepository = new ActivityRepository();

