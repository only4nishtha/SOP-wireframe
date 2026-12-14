import { request } from './apiClient';
import {
  advanceMasterDataRecordStatus,
  createMasterDataRecord,
  deleteMasterDataRecord,
  getInitialMasterDataSeed,
  MasterDataCreateInput,
  MasterDataRecord,
  MasterDataTabId,
  MasterDataUpdateInput,
  sendBackToDraftMasterDataRecord,
  updateMasterDataRecord,
} from '@shared/masterData';

const isDemoMode = (): boolean => import.meta.env.VITE_DEMO_MODE !== 'false';
const DEMO_STORAGE_KEY = 'sop_demo_master_data_v2';

function getDemoUserName(): string {
  try {
    const raw = localStorage.getItem('sop_user');
    if (raw) {
      const u = JSON.parse(raw);
      return u?.name || u?.email || 'Demo User';
    }
  } catch {}
  return 'Demo User';
}

function readDemoRecords(): MasterDataRecord[] {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as MasterDataRecord[];
    }
  } catch {}
  const seed = getInitialMasterDataSeed();
  writeDemoRecords(seed);
  return seed;
}

function writeDemoRecords(records: MasterDataRecord[]): void {
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(records));
  } catch {}
}

export const masterDataService = {
  async list(tab?: MasterDataTabId): Promise<MasterDataRecord[]> {
    const qs = tab ? `?tab=${encodeURIComponent(tab)}` : '';
    try {
      return await request<MasterDataRecord[]>(`/master-data${qs}`);
    } catch (err) {
      if (isDemoMode()) {
        const all = readDemoRecords();
        return tab ? all.filter((r) => r.tab === tab) : all;
      }
      throw err;
    }
  },

  async create(input: MasterDataCreateInput): Promise<MasterDataRecord> {
    try {
      return await request<MasterDataRecord>('/master-data', {
        method: 'POST',
        body: JSON.stringify(input),
      });
    } catch (err) {
      if (isDemoMode()) {
        const current = readDemoRecords();
        const { record, records } = createMasterDataRecord(
          current,
          input,
          getDemoUserName()
        );
        writeDemoRecords(records);
        return record;
      }
      throw err;
    }
  },

  async update(id: string, patch: MasterDataUpdateInput): Promise<MasterDataRecord> {
    try {
      return await request<MasterDataRecord>(`/master-data/${id}`, {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
    } catch (err) {
      if (isDemoMode()) {
        const current = readDemoRecords();
        const { record, records } = updateMasterDataRecord(
          current,
          id,
          patch,
          getDemoUserName()
        );
        writeDemoRecords(records);
        return record;
      }
      throw err;
    }
  },

  async advanceStatus(id: string, note?: string): Promise<MasterDataRecord> {
    try {
      return await request<MasterDataRecord>(`/master-data/${id}/advance`, {
        method: 'POST',
        body: JSON.stringify({ note }),
      });
    } catch (err) {
      if (isDemoMode()) {
        const current = readDemoRecords();
        const { record, records } = advanceMasterDataRecordStatus(
          current,
          id,
          getDemoUserName(),
          note
        );
        writeDemoRecords(records);
        return record;
      }
      throw err;
    }
  },

  async sendBackToDraft(id: string, note?: string): Promise<MasterDataRecord> {
    try {
      return await request<MasterDataRecord>(`/master-data/${id}/send-back`, {
        method: 'POST',
        body: JSON.stringify({ note }),
      });
    } catch (err) {
      if (isDemoMode()) {
        const current = readDemoRecords();
        const { record, records } = sendBackToDraftMasterDataRecord(
          current,
          id,
          getDemoUserName(),
          note
        );
        writeDemoRecords(records);
        return record;
      }
      throw err;
    }
  },

  async remove(id: string): Promise<{ success: boolean }> {
    try {
      return await request<{ success: boolean }>(`/master-data/${id}`, {
        method: 'DELETE',
      });
    } catch (err) {
      if (isDemoMode()) {
        const current = readDemoRecords();
        writeDemoRecords(deleteMasterDataRecord(current, id));
        return { success: true };
      }
      throw err;
    }
  },
};
