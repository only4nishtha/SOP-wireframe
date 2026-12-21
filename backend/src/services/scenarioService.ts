import { scenarioRepository } from '../repositories/scenarioRepository';
import { cycleRepository } from '../repositories/cycleRepository';
import { activityRepository } from '../repositories/activityRepository';
import { Scenario, CreateScenarioDto, UpdateScenarioDto, ScenarioItemRef, User } from '../types';

export class ScenarioService {
  async listScenarios(userId: string): Promise<Scenario[]> {
    return scenarioRepository.listByUser(userId);
  }

  private async validateItems(items: ScenarioItemRef[]): Promise<ScenarioItemRef[]> {
    if (!Array.isArray(items) || items.length === 0) {
      const err: any = new Error('Scenario must include at least one adjustment or assumption (R/O).');
      err.statusCode = 400;
      throw err;
    }
    const validated: ScenarioItemRef[] = [];
    const seen = new Set<string>();
    for (const ref of items) {
      if (!ref?.activityId || seen.has(ref.activityId)) continue;
      seen.add(ref.activityId);
      const act = await activityRepository.findById(ref.activityId);
      if (!act) {
        const err: any = new Error(`Referenced item "${ref.activityId}" not found.`);
        err.statusCode = 404;
        throw err;
      }
      const version = typeof ref.version === 'number' && ref.version >= 1 ? ref.version : act.version;
      validated.push({ activityId: act.id, version });
    }
    if (validated.length === 0) {
      const err: any = new Error('Scenario must include at least one adjustment or assumption (R/O).');
      err.statusCode = 400;
      throw err;
    }
    return validated;
  }

  async createScenario(user: User, dto: CreateScenarioDto): Promise<Scenario> {
    const trimmedName = (dto.name || '').trim();
    if (!trimmedName) {
      const err: any = new Error('Scenario name cannot be empty');
      err.statusCode = 400;
      throw err;
    }

    const existing = await scenarioRepository.findByNameForUser(trimmedName, user.id);
    if (existing) {
      const err: any = new Error(`A scenario named "${trimmedName}" already exists.`);
      err.statusCode = 409;
      throw err;
    }

    const items = await this.validateItems(dto.items);

    if (dto.commit) {
      const cycle = cycleRepository.getState();
      if (cycle.status !== 'open') {
        const err: any = new Error(`Cannot commit scenario while cycle is '${cycle.status}'`);
        err.statusCode = 409;
        err.code = 'CYCLE_FROZEN';
        throw err;
      }
    }

    const newScenario: Scenario = {
      id: `scen_${Date.now()}`,
      name: trimmedName,
      status: dto.commit ? 'committed' : 'saved',
      items,
      lastModified: new Date().toISOString(),
      userId: user.id,
      userName: user.name,
    };

    return scenarioRepository.create(newScenario);
  }

  async updateScenario(id: string, user: User, dto: UpdateScenarioDto): Promise<Scenario> {
    const existing = await scenarioRepository.findById(id);
    if (!existing) {
      const err: any = new Error('Scenario not found');
      err.statusCode = 404;
      throw err;
    }

    const updates: Partial<Scenario> = {
      lastModified: new Date().toISOString(),
    };

    if (dto.name !== undefined) {
      const trimmedName = dto.name.trim();
      if (!trimmedName) {
        const err: any = new Error('Scenario name cannot be empty');
        err.statusCode = 400;
        throw err;
      }
      const dup = await scenarioRepository.findByNameForUser(trimmedName, user.id);
      if (dup && dup.id !== id) {
        const err: any = new Error(`A scenario named "${trimmedName}" already exists.`);
        err.statusCode = 409;
        throw err;
      }
      updates.name = trimmedName;
    }

    if (dto.items !== undefined) {
      updates.items = await this.validateItems(dto.items);
      // Updating pinned item versions uncommits a committed scenario until re-committed
      if (existing.status === 'committed') {
        updates.status = 'saved';
      }
    }

    const updated = await scenarioRepository.update(id, updates);
    if (!updated) {
      const err: any = new Error('Scenario not found');
      err.statusCode = 404;
      throw err;
    }
    return updated;
  }

  async commitScenario(id: string): Promise<Scenario> {
    const cycle = cycleRepository.getState();
    if (cycle.status !== 'open') {
      const err: any = new Error(`Cannot commit scenario while cycle is '${cycle.status}'`);
      err.statusCode = 409;
      err.code = 'CYCLE_FROZEN';
      throw err;
    }
    const committed = await scenarioRepository.commit(id);
    if (!committed) {
      const err: any = new Error('Scenario not found');
      err.statusCode = 404;
      throw err;
    }
    return committed;
  }

  async deleteScenario(id: string, userId: string): Promise<boolean> {
    const deleted = await scenarioRepository.delete(id, userId);
    if (!deleted) {
      const err: any = new Error('Scenario not found or cannot be deleted');
      err.statusCode = 404;
      throw err;
    }
    return true;
  }
}

export const scenarioService = new ScenarioService();

