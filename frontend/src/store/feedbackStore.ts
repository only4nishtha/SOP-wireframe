import { create } from 'zustand';
import { CURRENT_VERSION } from '../constants/changelog';
import { feedbackSyncConfig, isFeedbackSyncEnabled } from '../config/feedbackSync';

export type FeedbackType = 'Change' | 'Question' | 'Looks good';
export type FeedbackStatus = 'Open' | 'Done';

export interface FeedbackEntry {
  id: string;
  date: string;
  time: string;
  page: string;
  section: string;
  version: string;
  name: string;
  type: FeedbackType;
  comment: string;
  status: FeedbackStatus;
  changedAt: string;
  syncedAt: string | null;
}

export interface FeedbackSyncRow {
  id: string;
  date: string;
  time: string;
  page: string;
  section: string;
  version: string;
  name: string;
  type: FeedbackType;
  comment: string;
  status: FeedbackStatus;
}

export interface FeedbackTarget {
  page: string;
  section: string;
}

const ENTRIES_STORAGE_KEY = 'sop_wireframe_feedback_entries_v1';
const AUTHOR_STORAGE_KEY = 'sop_wireframe_feedback_author_v1';

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function formatLocalDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function formatLocalTime(d: Date): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function createEntryId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function nextTimestamp(previous?: string | null): string {
  const now = Date.now();
  const prev = previous ? Date.parse(previous) : 0;
  return new Date(Math.max(now, Number.isNaN(prev) ? 0 : prev + 1)).toISOString();
}

function normalizeEntry(raw: Record<string, unknown>): FeedbackEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const legacyCreated = typeof raw.createdAt === 'string' ? raw.createdAt : '';
  const parsedDate = legacyCreated ? new Date(legacyCreated) : new Date();
  const validDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

  const date = typeof raw.date === 'string' && raw.date ? raw.date : formatLocalDate(validDate);
  const time = typeof raw.time === 'string' && raw.time ? raw.time : formatLocalTime(validDate);
  const name =
    typeof raw.name === 'string'
      ? raw.name
      : typeof raw.author === 'string'
        ? raw.author
        : '';
  const changedAt =
    typeof raw.changedAt === 'string' && raw.changedAt
      ? raw.changedAt
      : legacyCreated || validDate.toISOString();
  const syncedAt = typeof raw.syncedAt === 'string' && raw.syncedAt ? raw.syncedAt : null;

  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : createEntryId(),
    date,
    time,
    page: typeof raw.page === 'string' ? raw.page : '',
    section: typeof raw.section === 'string' ? raw.section : '',
    version: typeof raw.version === 'string' ? raw.version : CURRENT_VERSION,
    name,
    type:
      raw.type === 'Question' || raw.type === 'Looks good' || raw.type === 'Change'
        ? raw.type
        : 'Change',
    comment: typeof raw.comment === 'string' ? raw.comment : '',
    status: raw.status === 'Done' ? 'Done' : 'Open',
    changedAt,
    syncedAt,
  };
}

function loadEntries(): FeedbackEntry[] {
  try {
    const raw = localStorage.getItem(ENTRIES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => normalizeEntry(item as Record<string, unknown>))
      .filter((entry): entry is FeedbackEntry => entry !== null);
  } catch {
    return [];
  }
}

function saveEntries(entries: FeedbackEntry[]): void {
  try {
    localStorage.setItem(ENTRIES_STORAGE_KEY, JSON.stringify(entries));
  } catch {}
}

function loadAuthor(): string {
  try {
    return localStorage.getItem(AUTHOR_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function saveAuthor(author: string): void {
  try {
    localStorage.setItem(AUTHOR_STORAGE_KEY, author);
  } catch {}
}

export function isEntryPending(entry: FeedbackEntry): boolean {
  if (!entry.syncedAt) return true;
  return Date.parse(entry.changedAt) > Date.parse(entry.syncedAt);
}

function toSyncRow(entry: FeedbackEntry): FeedbackSyncRow {
  return {
    id: entry.id,
    date: entry.date,
    time: entry.time,
    page: entry.page,
    section: entry.section,
    version: entry.version,
    name: entry.name,
    type: entry.type,
    comment: entry.comment,
    status: entry.status,
  };
}

function applySyncedSnapshot(
  entries: FeedbackEntry[],
  sentMap: Map<string, string>
): FeedbackEntry[] {
  return entries.map((entry) => {
    const sentChangedAt = sentMap.get(entry.id);
    if (!sentChangedAt || entry.changedAt !== sentChangedAt) return entry;
    return { ...entry, syncedAt: sentChangedAt };
  });
}

let inFlightSync: Promise<'synced' | 'skipped' | 'failed'> | null = null;

interface FeedbackState {
  isFeedbackMode: boolean;
  isTrackerOpen: boolean;
  draftTarget: FeedbackTarget | null;
  authorName: string;
  entries: FeedbackEntry[];
  isSyncing: boolean;
  lastSyncFailed: boolean;

  toggleFeedbackMode: () => void;
  setFeedbackMode: (enabled: boolean) => void;
  setTrackerOpen: (open: boolean) => void;
  openFeedbackForm: (target: FeedbackTarget) => void;
  closeFeedbackForm: () => void;
  setAuthorName: (name: string) => void;
  addEntry: (input: {
    page: string;
    section: string;
    name: string;
    type: FeedbackType;
    comment: string;
  }) => FeedbackEntry;
  toggleEntryStatus: (id: string) => void;
  updateEntryComment: (id: string, comment: string) => void;
  deleteEntry: (id: string) => void;
  syncPending: () => Promise<'synced' | 'skipped' | 'failed'>;
  syncPendingBeacon: () => void;
}

export const useFeedbackStore = create<FeedbackState>((set, get) => ({
  isFeedbackMode: false,
  isTrackerOpen: false,
  draftTarget: null,
  authorName: loadAuthor(),
  entries: loadEntries(),
  isSyncing: false,
  lastSyncFailed: false,

  toggleFeedbackMode: () => {
    const wasOn = get().isFeedbackMode;
    set({ isFeedbackMode: !wasOn });
    if (wasOn) {
      void get().syncPending();
    }
  },

  setFeedbackMode: (enabled) => {
    const wasOn = get().isFeedbackMode;
    set({ isFeedbackMode: enabled });
    if (wasOn && !enabled) {
      void get().syncPending();
    }
  },

  setTrackerOpen: (open) => {
    const wasOpen = get().isTrackerOpen;
    set({ isTrackerOpen: open });
    if (wasOpen && !open) {
      void get().syncPending();
    }
  },

  openFeedbackForm: (target) => set({ draftTarget: target }),

  closeFeedbackForm: () => set({ draftTarget: null }),

  setAuthorName: (name) => {
    saveAuthor(name);
    set({ authorName: name });
  },

  addEntry: ({ page, section, name, type, comment }) => {
    const now = new Date();
    const trimmedName = name.trim();
    const entry: FeedbackEntry = {
      id: createEntryId(),
      date: formatLocalDate(now),
      time: formatLocalTime(now),
      page,
      section,
      version: CURRENT_VERSION,
      name: trimmedName,
      type,
      comment: comment.trim(),
      status: 'Open',
      changedAt: now.toISOString(),
      syncedAt: null,
    };
    const next = [entry, ...get().entries];
    saveEntries(next);
    saveAuthor(trimmedName);
    set({ entries: next, authorName: trimmedName, draftTarget: null });
    return entry;
  },

  toggleEntryStatus: (id) => {
    const next = get().entries.map((entry) =>
      entry.id === id
        ? {
            ...entry,
            status: (entry.status === 'Open' ? 'Done' : 'Open') as FeedbackStatus,
            changedAt: nextTimestamp(entry.syncedAt || entry.changedAt),
          }
        : entry
    );
    saveEntries(next);
    set({ entries: next });
  },

  updateEntryComment: (id, comment) => {
    const trimmed = comment.trim();
    if (!trimmed) return;
    const next = get().entries.map((entry) =>
      entry.id === id && entry.comment !== trimmed
        ? {
            ...entry,
            comment: trimmed,
            changedAt: nextTimestamp(entry.syncedAt || entry.changedAt),
          }
        : entry
    );
    saveEntries(next);
    set({ entries: next });
  },

  deleteEntry: (id) => {
    const next = get().entries.filter((entry) => entry.id !== id);
    saveEntries(next);
    set({ entries: next });
  },

  syncPending: async () => {
    if (!isFeedbackSyncEnabled()) return 'skipped';
    if (inFlightSync) return inFlightSync;

    const pending = get().entries.filter(isEntryPending);
    if (pending.length === 0) return 'skipped';

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      set({ lastSyncFailed: true });
      return 'failed';
    }

    const sentMap = new Map(pending.map((entry) => [entry.id, entry.changedAt]));
    const body = JSON.stringify({
      token: feedbackSyncConfig.token,
      rows: pending.map(toSyncRow),
    });

    set({ isSyncing: true });
    inFlightSync = (async () => {
      try {
        await fetch(feedbackSyncConfig.url, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'text/plain' },
          body,
        });
        const next = applySyncedSnapshot(get().entries, sentMap);
        saveEntries(next);
        set({ entries: next, lastSyncFailed: false });
        return 'synced' as const;
      } catch {
        set({ lastSyncFailed: true });
        return 'failed' as const;
      } finally {
        set({ isSyncing: false });
        inFlightSync = null;
      }
    })();

    return inFlightSync;
  },

  syncPendingBeacon: () => {
    if (!isFeedbackSyncEnabled()) return;
    if (typeof navigator === 'undefined' || typeof navigator.sendBeacon !== 'function') return;
    if (navigator.onLine === false) return;

    const pending = get().entries.filter(isEntryPending);
    if (pending.length === 0) return;

    const sentMap = new Map(pending.map((entry) => [entry.id, entry.changedAt]));
    const blob = new Blob(
      [
        JSON.stringify({
          token: feedbackSyncConfig.token,
          rows: pending.map(toSyncRow),
        }),
      ],
      { type: 'text/plain' }
    );

    const queued = navigator.sendBeacon(feedbackSyncConfig.url, blob);
    if (queued) {
      const next = applySyncedSnapshot(get().entries, sentMap);
      saveEntries(next);
      set({ entries: next, lastSyncFailed: false });
    }
  },
}));
