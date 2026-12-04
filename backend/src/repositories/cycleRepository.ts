import { CycleActionName, CycleState } from '../types';
import { dataReviewRepository } from './dataReviewRepository';

function makeHttpError(message: string, statusCode: number, extra?: Record<string, unknown>): Error {
  const err: any = new Error(message);
  err.statusCode = statusCode;
  if (extra) Object.assign(err, extra);
  return err;
}

const VALID_ACTIONS: CycleActionName[] = ['integrations', 'cashup', 'snapshot'];

export class CycleRepository {
  private state: CycleState = {
    cycleId: 'cycle_2026_12',
    status: 'open',
    actions: {
      integrations: { status: 'not_run', updatedAt: null, byUserId: null },
      cashup: { status: 'not_run', updatedAt: null, byUserId: null },
      snapshot: { status: 'not_run', updatedAt: null, byUserId: null },
    },
    auditLog: [],
  };

  private timers: Partial<Record<CycleActionName, NodeJS.Timeout>> = {};

  getState(): CycleState {
    return JSON.parse(JSON.stringify(this.state));
  }

  appendAuditLog(userId: string, action: string, note?: string): void {
    this.state.auditLog.push({
      ts: new Date().toISOString(),
      userId,
      action,
      note: note?.trim() || undefined,
    });
  }

  freeze(userId: string, note?: string): CycleState {
    if (this.state.status !== 'open') {
      throw makeHttpError(
        `Cannot freeze cycle from '${this.state.status}' status; must be 'open'.`,
        409,
        { reason: `Cycle is currently '${this.state.status}', expected 'open'` }
      );
    }

    const readiness = dataReviewRepository.getReadiness();
    const isReady =
      readiness.steps.length === 6 &&
      readiness.steps.every(s => s.status === 'complete') &&
      readiness.blockingItems.length === 0 &&
      readiness.signedOff;

    if (!isReady) {
      const reason = !readiness.signedOff
        ? 'Data readiness sign-off is incomplete (requires 6/6 and sign-off).'
        : `Data readiness incomplete: ${readiness.blockingItems.join('; ')}`;
      throw makeHttpError(reason, 409, {
        reason,
        blockingItems: readiness.blockingItems,
        readiness: {
          completedSteps: readiness.completedSteps,
          totalSteps: readiness.totalSteps,
          signedOff: readiness.signedOff,
        },
      });
    }

    this.state.status = 'frozen';
    this.state.auditLog.push({
      ts: new Date().toISOString(),
      userId,
      action: 'freeze',
      note: note?.trim() || undefined,
    });
    return this.getState();
  }

  unfreeze(userId: string, note?: string): CycleState {
    if (this.state.status !== 'frozen') {
      throw makeHttpError(
        `Cannot unfreeze cycle from '${this.state.status}' status; must be 'frozen'.`,
        409,
        { reason: `Cycle is currently '${this.state.status}', expected 'frozen'` }
      );
    }

    this.state.status = 'open';
    this.state.auditLog.push({
      ts: new Date().toISOString(),
      userId,
      action: 'unfreeze',
      note: note?.trim() || undefined,
    });
    return this.getState();
  }

  lock(userId: string, note?: string): CycleState {
    if (this.state.status !== 'frozen') {
      throw makeHttpError(
        `Cannot lock cycle from '${this.state.status}' status; must be 'frozen'.`,
        409,
        { reason: `Cycle is currently '${this.state.status}', expected 'frozen'` }
      );
    }

    this.state.status = 'locked';
    this.state.auditLog.push({
      ts: new Date().toISOString(),
      userId,
      action: 'lock',
      note: note?.trim() || undefined,
    });
    return this.getState();
  }

  runAction(name: string, userId: string): CycleState {
    if (!VALID_ACTIONS.includes(name as CycleActionName)) {
      throw makeHttpError(`Invalid cycle action '${name}'`, 400);
    }
    const actionName = name as CycleActionName;

    if (this.state.status !== 'locked') {
      throw makeHttpError(
        `Cannot run '${actionName}': cycle must be 'locked' (currently '${this.state.status}').`,
        409,
        { reason: `Cycle is '${this.state.status}', expected 'locked'` }
      );
    }

    const current = this.state.actions[actionName];
    if (current.status === 'running') {
      throw makeHttpError(`Action '${actionName}' is already running.`, 409, {
        reason: `Action '${actionName}' is already running`,
      });
    }
    if (current.status === 'done') {
      throw makeHttpError(`Action '${actionName}' has already completed.`, 409, {
        reason: `Action '${actionName}' is already done`,
      });
    }

    const startedAt = new Date().toISOString();
    this.state.actions[actionName] = {
      status: 'running',
      updatedAt: startedAt,
      byUserId: userId,
    };
    this.state.auditLog.push({
      ts: startedAt,
      userId,
      action: `action_run:${actionName}`,
    });

    if (this.timers[actionName]) {
      clearTimeout(this.timers[actionName]);
    }
    this.timers[actionName] = setTimeout(() => {
      const doneAt = new Date().toISOString();
      this.state.actions[actionName] = {
        status: 'done',
        updatedAt: doneAt,
        byUserId: userId,
      };
      this.state.auditLog.push({
        ts: doneAt,
        userId,
        action: `action_done:${actionName}`,
      });
      delete this.timers[actionName];
    }, 3000);

    return this.getState();
  }

  reset(): CycleState {
    for (const key of Object.keys(this.timers) as CycleActionName[]) {
      const timer = this.timers[key];
      if (timer) clearTimeout(timer);
    }
    this.timers = {};
    Object.assign(this, new CycleRepository());
    return this.getState();
  }
}

export const cycleRepository = new CycleRepository();
