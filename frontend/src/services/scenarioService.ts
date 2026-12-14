import { request } from './apiClient';
import { CreateScenarioDto, Scenario, UpdateScenarioDto } from '../types';

export const scenarioService = {
  async list(): Promise<Scenario[]> {
    return request<Scenario[]>('/scenarios');
  },

  async create(dto: CreateScenarioDto): Promise<Scenario> {
    return request<Scenario>('/scenarios', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  },

  async update(id: string, dto: UpdateScenarioDto): Promise<Scenario> {
    return request<Scenario>(`/scenarios/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(dto),
    });
  },

  async commit(id: string): Promise<Scenario> {
    return request<Scenario>(`/scenarios/${id}/commit`, {
      method: 'POST',
    });
  },

  async delete(id: string): Promise<{ success: boolean; message: string }> {
    return request<{ success: boolean; message: string }>(`/scenarios/${id}`, {
      method: 'DELETE',
    });
  },
};

