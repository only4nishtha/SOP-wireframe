import { create } from 'zustand';
import { ROW_DEFS } from '../constants/tableRows';

export type TableMode = 'view' | 'edit' | 'delta';
export type RowDensity = 'compact' | 'default' | 'comfortable';

export const DEFAULT_HIDDEN_ROWS: string[] = [
  'opportunity',
  'risk',
  'actualsPY2',
];
const VALID_ROW_IDS = new Set<string>(ROW_DEFS.map((d) => d.id));

export interface DraftCellEdit {
  forecastUnit: string;
  apg: string;
  period: string;
  forecast?: number;
  opportunity?: number;
  risk?: number;
  fuId?: string;
  brand?: string;
  category?: string;
  sop?: string;
  forecastGroup?: string;
  unitsPerCase?: number;
  kgPerUnit?: number;
  price?: number;
}

export interface CellEditKey {
  forecastUnit: string;
  apg: string;
  period: string;
  defType: 'opportunity' | 'actualFcst' | 'risk' | 'forecast';
  rowMeta?: Partial<DraftCellEdit>;
}

interface TableState {
  mode: TableMode;
  draftEdits: Record<string, DraftCellEdit>;
  savedEdits: Record<string, DraftCellEdit>;
  isDesegregated: boolean;
  desegregatedParent?: string;
  hiddenRows: string[];
  preEditHiddenRows: string[] | null;
  columnWidths: Record<string, number>;
  wrapText: boolean;
  rowDensity: RowDensity;
  fitColumnsNonce: number;
  dockHeight: number;
  expandedLayerNodes: string[];

  setMode: (mode: TableMode) => void;
  setCellEdit: (key: CellEditKey, deltaBase: number) => void;
  revertCellEdit: (key: CellEditKey) => void;
  saveEdits: () => void;
  discardEdits: () => void;
  hasUnsavedEdits: () => boolean;
  setDesegregated: (desegregated: boolean, parent?: string) => void;
  toggleRowVisibility: (rowId: string) => void;
  resetRowVisibility: () => void;
  setColumnWidth: (colKey: string, width: number) => void;
  setColumnWidths: (widths: Record<string, number>) => void;
  resetColumnWidths: () => void;
  toggleWrapText: () => void;
  setRowDensity: (density: RowDensity) => void;
  requestFitColumns: () => void;
  setDockHeight: (height: number) => void;
  toggleLayerNode: (nodeKey: string) => void;
}

const LEGACY_HIDDEN_ROWS_KEY = 'planning_table_hidden_rows';
const PREV_HIDDEN_ROWS_KEY = 'planning_table_hidden_rows_v3';
const HIDDEN_ROWS_STORAGE_KEY = 'planning_table_hidden_rows_v4';
const VIEW_SETTINGS_STORAGE_KEY = 'planning_table_view_v3';
const DOCK_HEIGHT_STORAGE_KEY = 'planning_table_dock_height_v1';
export const DEFAULT_DOCK_HEIGHT = typeof window !== 'undefined' ? Math.max(140, Math.round(window.innerHeight * 0.4)) : 360;

interface PersistedViewSettings {
  version: 3;
  columnWidths: Record<string, number>;
  wrapText: boolean;
  rowDensity: RowDensity;
}

function sanitizeHiddenRows(list: unknown): string[] {
  if (!Array.isArray(list)) return [...DEFAULT_HIDDEN_ROWS];
  return Array.from(new Set(list.filter((id): id is string => typeof id === 'string' && VALID_ROW_IDS.has(id))));
}

function loadHiddenRows(): string[] {
  try {
    const rawV4 = localStorage.getItem(HIDDEN_ROWS_STORAGE_KEY);
    if (rawV4) {
      return sanitizeHiddenRows(JSON.parse(rawV4));
    }
    const rawPrev = localStorage.getItem(PREV_HIDDEN_ROWS_KEY);
    if (rawPrev) {
      const parsed = JSON.parse(rawPrev);
      if (Array.isArray(parsed)) {
        const migrated = Array.from(new Set([...sanitizeHiddenRows(parsed), 'actualsPY2']));
        localStorage.setItem(HIDDEN_ROWS_STORAGE_KEY, JSON.stringify(migrated));
        return migrated;
      }
    }
    const rawLegacy = localStorage.getItem(LEGACY_HIDDEN_ROWS_KEY);
    if (rawLegacy) {
      const parsed = JSON.parse(rawLegacy);
      if (Array.isArray(parsed)) {
        const migrated = Array.from(new Set([...sanitizeHiddenRows(parsed), ...DEFAULT_HIDDEN_ROWS]));
        localStorage.setItem(HIDDEN_ROWS_STORAGE_KEY, JSON.stringify(migrated));
        return migrated;
      }
    }
    return [...DEFAULT_HIDDEN_ROWS];
  } catch {
    return [...DEFAULT_HIDDEN_ROWS];
  }
}

function loadViewSettings(): PersistedViewSettings {
  const defaults: PersistedViewSettings = {
    version: 3,
    columnWidths: {},
    wrapText: true,
    rowDensity: 'default',
  };
  try {
    const raw = localStorage.getItem(VIEW_SETTINGS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== 3) return defaults;
    return {
      version: 3,
      columnWidths: parsed.columnWidths && typeof parsed.columnWidths === 'object' ? parsed.columnWidths : {},
      wrapText: typeof parsed.wrapText === 'boolean' ? parsed.wrapText : true,
      rowDensity:
        parsed.rowDensity === 'compact' || parsed.rowDensity === 'default' || parsed.rowDensity === 'comfortable'
          ? parsed.rowDensity
          : 'default',
    };
  } catch {
    return defaults;
  }
}

function saveViewSettings(s: { columnWidths: Record<string, number>; wrapText: boolean; rowDensity: RowDensity }) {
  try {
    const payload: PersistedViewSettings = {
      version: 3,
      columnWidths: s.columnWidths,
      wrapText: s.wrapText,
      rowDensity: s.rowDensity,
    };
    localStorage.setItem(VIEW_SETTINGS_STORAGE_KEY, JSON.stringify(payload));
  } catch {}
}

function loadDockHeight(): number {
  try {
    const raw = localStorage.getItem(DOCK_HEIGHT_STORAGE_KEY);
    if (!raw) return DEFAULT_DOCK_HEIGHT;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.version === 1 && typeof parsed.height === 'number' && Number.isFinite(parsed.height)) {
      return Math.max(140, Math.round(parsed.height));
    }
    return DEFAULT_DOCK_HEIGHT;
  } catch {
    return DEFAULT_DOCK_HEIGHT;
  }
}

function saveDockHeight(height: number) {
  try {
    localStorage.setItem(DOCK_HEIGHT_STORAGE_KEY, JSON.stringify({ version: 1, height }));
  } catch {}
}

export function makeDraftKey(forecastUnit: string, apg: string, period: string): string {
  return `${forecastUnit}__${apg}__${period}`;
}

export const useTableStore = create<TableState>((set, get) => {
  const initialView = loadViewSettings();
  return {
    mode: 'view',
    draftEdits: {},
    savedEdits: {},
    isDesegregated: false,
    desegregatedParent: undefined,
    hiddenRows: loadHiddenRows(),
    preEditHiddenRows: null,
    columnWidths: initialView.columnWidths,
    wrapText: initialView.wrapText,
    rowDensity: initialView.rowDensity,
    fitColumnsNonce: 0,
    dockHeight: loadDockHeight(),
    expandedLayerNodes: [],

    setMode: (mode) =>
      set((s) => {
        if (mode === 'edit' && s.mode !== 'edit') {
          return {
            mode,
            preEditHiddenRows: s.hiddenRows,
            hiddenRows: s.hiddenRows.filter((id) => id !== 'opportunity' && id !== 'risk'),
          };
        }
        if (mode !== 'edit' && s.mode === 'edit' && s.preEditHiddenRows !== null) {
          return {
            mode,
            hiddenRows: s.preEditHiddenRows,
            preEditHiddenRows: null,
          };
        }
        return { mode };
      }),

  setCellEdit: (key, deltaBase) => {
    const draftKey = makeDraftKey(key.forecastUnit, key.apg, key.period);
    const field: 'forecast' | 'opportunity' | 'risk' =
      key.defType === 'actualFcst' ? 'forecast' : (key.defType as any);

    set((s) => {
      const existing = s.draftEdits[draftKey] || {
        forecastUnit: key.forecastUnit,
        apg: key.apg,
        period: key.period,
        ...key.rowMeta,
      };

      if (deltaBase === 0) {
        const updated = { ...existing };
        delete updated[field];
        const nextEdits = { ...s.draftEdits };
        if (!updated.forecast && !updated.opportunity && !updated.risk) {
          delete nextEdits[draftKey];
        } else {
          nextEdits[draftKey] = updated;
        }
        return { draftEdits: nextEdits };
      }

      return {
        draftEdits: {
          ...s.draftEdits,
          [draftKey]: {
            ...existing,
            ...key.rowMeta,
            forecastUnit: key.forecastUnit,
            apg: key.apg,
            period: key.period,
            [field]: deltaBase,
          },
        },
      };
    });
  },

  revertCellEdit: (key) => {
    const draftKey = makeDraftKey(key.forecastUnit, key.apg, key.period);
    const field: 'forecast' | 'opportunity' | 'risk' =
      key.defType === 'actualFcst' ? 'forecast' : (key.defType as any);

    set((s) => {
      const existing = s.draftEdits[draftKey];
      if (!existing) return s;
      const updated = { ...existing };
      delete updated[field];
      const nextEdits = { ...s.draftEdits };
      if (!updated.forecast && !updated.opportunity && !updated.risk) {
        delete nextEdits[draftKey];
      } else {
        nextEdits[draftKey] = updated;
      }
      return { draftEdits: nextEdits };
    });
  },

    saveEdits: () => {
      const { draftEdits, mode, preEditHiddenRows, hiddenRows } = get();
      set({
        savedEdits: JSON.parse(JSON.stringify(draftEdits)),
        draftEdits: {},
        mode: 'view',
        hiddenRows: mode === 'edit' && preEditHiddenRows !== null ? preEditHiddenRows : hiddenRows,
        preEditHiddenRows: null,
      });
    },

    discardEdits: () => {
      const { mode, preEditHiddenRows, hiddenRows } = get();
      set({
        draftEdits: {},
        savedEdits: {},
        mode: 'view',
        hiddenRows: mode === 'edit' && preEditHiddenRows !== null ? preEditHiddenRows : hiddenRows,
        preEditHiddenRows: null,
      });
    },

    hasUnsavedEdits: () => {
      const { draftEdits } = get();
      return Object.keys(draftEdits).length > 0;
    },

    setDesegregated: (desegregated, parent) => {
      set({
        isDesegregated: desegregated,
        desegregatedParent: parent,
      });
    },

    toggleRowVisibility: (rowId) => {
      set((s) => {
        const exists = s.hiddenRows.includes(rowId);
        const next = exists
          ? s.hiddenRows.filter((id) => id !== rowId)
          : [...s.hiddenRows, rowId];
        if (s.mode !== 'edit') {
          try {
            localStorage.setItem(HIDDEN_ROWS_STORAGE_KEY, JSON.stringify(next));
          } catch {}
        }
        return { hiddenRows: next };
      });
    },

    resetRowVisibility: () => {
      const next = [...DEFAULT_HIDDEN_ROWS];
      try {
        localStorage.setItem(HIDDEN_ROWS_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      set({ hiddenRows: next, preEditHiddenRows: null });
    },

    setColumnWidth: (colKey, width) => {
      const clamped = Math.min(480, Math.max(56, Math.round(width)));
      set((s) => {
        const nextWidths = { ...s.columnWidths, [colKey]: clamped };
        saveViewSettings({ columnWidths: nextWidths, wrapText: s.wrapText, rowDensity: s.rowDensity });
        return { columnWidths: nextWidths };
      });
    },

    setColumnWidths: (widths) => {
      set((s) => {
        const nextWidths = { ...s.columnWidths, ...widths };
        saveViewSettings({ columnWidths: nextWidths, wrapText: s.wrapText, rowDensity: s.rowDensity });
        return { columnWidths: nextWidths };
      });
    },

    resetColumnWidths: () => {
      set((s) => {
        saveViewSettings({ columnWidths: {}, wrapText: s.wrapText, rowDensity: s.rowDensity });
        return { columnWidths: {} };
      });
    },

    toggleWrapText: () => {
      set((s) => {
        const nextWrap = !s.wrapText;
        saveViewSettings({ columnWidths: s.columnWidths, wrapText: nextWrap, rowDensity: s.rowDensity });
        return { wrapText: nextWrap };
      });
    },

    setRowDensity: (density) => {
      set((s) => {
        saveViewSettings({ columnWidths: s.columnWidths, wrapText: s.wrapText, rowDensity: density });
        return { rowDensity: density };
      });
    },

    requestFitColumns: () => {
      set((s) => ({ fitColumnsNonce: s.fitColumnsNonce + 1 }));
    },

    setDockHeight: (height) => {
      const next = Math.max(140, Math.round(height));
      saveDockHeight(next);
      set({ dockHeight: next });
    },

    toggleLayerNode: (nodeKey) => {
      set((s) => {
        const exists = s.expandedLayerNodes.includes(nodeKey);
        return {
          expandedLayerNodes: exists
            ? s.expandedLayerNodes.filter((k) => k !== nodeKey)
            : [...s.expandedLayerNodes, nodeKey],
        };
      });
    },
  };
});
