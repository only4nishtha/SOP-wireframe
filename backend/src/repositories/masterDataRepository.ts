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
} from '../shared/masterData';

class MasterDataRepository {
  private records: MasterDataRecord[] = getInitialMasterDataSeed();

  list(tab?: MasterDataTabId): MasterDataRecord[] {
    const filtered = tab ? this.records.filter((r) => r.tab === tab) : this.records;
    return JSON.parse(JSON.stringify(filtered));
  }

  create(input: MasterDataCreateInput, userName: string): MasterDataRecord {
    const { record, records } = createMasterDataRecord(this.records, input, userName);
    this.records = records;
    return JSON.parse(JSON.stringify(record));
  }

  update(id: string, patch: MasterDataUpdateInput, userName: string): MasterDataRecord {
    const { record, records } = updateMasterDataRecord(this.records, id, patch, userName);
    this.records = records;
    return JSON.parse(JSON.stringify(record));
  }

  advanceStatus(id: string, userName: string, note?: string): MasterDataRecord {
    const { record, records } = advanceMasterDataRecordStatus(
      this.records,
      id,
      userName,
      note
    );
    this.records = records;
    return JSON.parse(JSON.stringify(record));
  }

  sendBackToDraft(id: string, userName: string, note?: string): MasterDataRecord {
    const { record, records } = sendBackToDraftMasterDataRecord(
      this.records,
      id,
      userName,
      note
    );
    this.records = records;
    return JSON.parse(JSON.stringify(record));
  }

  remove(id: string): boolean {
    const before = this.records.length;
    this.records = deleteMasterDataRecord(this.records, id);
    return this.records.length < before;
  }
}

export const masterDataRepository = new MasterDataRepository();
