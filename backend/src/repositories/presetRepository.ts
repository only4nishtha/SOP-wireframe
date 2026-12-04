import presetsData from '../data/presets.json';
import { Preset } from '../types';

export class PresetRepository {
  private presets: Preset[] = (presetsData as Preset[]).map((p) => ({ ...p }));

  async listByUser(userId: string): Promise<Preset[]> {
    return this.presets.filter((p) => p.userId === userId);
  }

  async findById(id: string, userId: string): Promise<Preset | undefined> {
    return this.presets.find((p) => p.id === id && p.userId === userId);
  }

  async findByNameForUser(name: string, userId: string, excludeId?: string): Promise<Preset | undefined> {
    const target = name.trim().toLowerCase();
    return this.presets.find(
      (p) =>
        p.userId === userId &&
        p.id !== excludeId &&
        p.name.trim().toLowerCase() === target
    );
  }

  async clearDefaultForUser(userId: string, excludeId?: string): Promise<void> {
    for (const p of this.presets) {
      if (p.userId === userId && p.id !== excludeId && p.isDefault) {
        p.isDefault = false;
      }
    }
  }

  async create(preset: Preset): Promise<Preset> {
    if (preset.isDefault && preset.userId) {
      await this.clearDefaultForUser(preset.userId, preset.id);
    }
    this.presets.unshift(preset);
    return preset;
  }

  async update(id: string, userId: string, updates: Partial<Preset>): Promise<Preset | undefined> {
    const index = this.presets.findIndex((p) => p.id === id && p.userId === userId);
    if (index === -1) return undefined;
    if (updates.isDefault) {
      await this.clearDefaultForUser(userId, id);
    }
    this.presets[index] = {
      ...this.presets[index],
      ...updates,
      id,
      userId,
    };
    return this.presets[index];
  }

  async delete(id: string, userId: string): Promise<boolean> {
    const index = this.presets.findIndex((p) => p.id === id && p.userId === userId);
    if (index === -1) return false;
    this.presets.splice(index, 1);
    return true;
  }

  reset(): void {
    Object.assign(this, new PresetRepository());
  }
}

export const presetRepository = new PresetRepository();

