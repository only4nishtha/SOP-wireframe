import { Scenario } from '../types';

export class ScenarioRepository {
  private scenarios: Scenario[] = [];

  async listAll(): Promise<Scenario[]> {
    return [...this.scenarios];
  }

  listAllSync(): Scenario[] {
    return [...this.scenarios];
  }

  async listByUser(userId: string): Promise<Scenario[]> {
    return this.scenarios.filter((s) => s.userId === userId || s.status === 'committed');
  }

  async findById(id: string): Promise<Scenario | undefined> {
    return this.scenarios.find((s) => s.id === id);
  }

  findByIdSync(id: string): Scenario | undefined {
    return this.scenarios.find((s) => s.id === id);
  }

  async findByNameForUser(name: string, userId: string): Promise<Scenario | undefined> {
    return this.scenarios.find((s) => s.userId === userId && s.name.trim().toLowerCase() === name.trim().toLowerCase());
  }

  async create(scenario: Scenario): Promise<Scenario> {
    if (scenario.status === 'committed') {
      this.uncommitAll();
    }
    this.scenarios.unshift(scenario);
    return scenario;
  }

  async update(id: string, updates: Partial<Scenario>): Promise<Scenario | undefined> {
    const index = this.scenarios.findIndex((s) => s.id === id);
    if (index === -1) return undefined;
    this.scenarios[index] = { ...this.scenarios[index], ...updates };
    return this.scenarios[index];
  }

  private uncommitAll(): void {
    for (const s of this.scenarios) {
      if (s.status === 'committed') {
        s.status = 'saved';
      }
    }
  }

  async commit(id: string): Promise<Scenario | undefined> {
    const scenario = await this.findById(id);
    if (!scenario) return undefined;
    this.uncommitAll();
    scenario.status = 'committed';
    scenario.lastModified = new Date().toISOString();
    return scenario;
  }

  async delete(id: string, userId: string): Promise<boolean> {
    const index = this.scenarios.findIndex((s) => s.id === id && (s.userId === userId || s.status !== 'committed'));
    if (index === -1) return false;
    this.scenarios.splice(index, 1);
    return true;
  }
}

export const scenarioRepository = new ScenarioRepository();
