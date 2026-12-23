import { create } from 'zustand';
import { CURRENT_VERSION } from '../constants/changelog';
import { feedbackSyncConfig, isFeedbackSyncEnabled } from '../config/feedbackSync';
import { labels } from '../constants/labels';
import { useUiStore } from './uiStore';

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
      .filter((entry): entry is FeedbackEntry => entry !== null && !entry.syncedAt);
  } catch {
    return [];
  }
}

function saveEntries(entries: FeedbackEntry[]): void {
  try {
    if (entries.length === 0) {
      localStorage.removeItem(ENTRIES_STORAGE_KEY);
    } else {
      localStorage.setItem(ENTRIES_STORAGE_KEY, JSON.stringify(entries));
    }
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
    status: 'Open',
  };
}

function removeSyncedSnapshot(
  entries: FeedbackEntry[],
  sentMap: Map<string, string>
): FeedbackEntry[] {
  return entries.filter((entry) => {
    const sentChangedAt = sentMap.get(entry.id);
    return !sentChangedAt || entry.changedAt !== sentChangedAt;
  });
}

export interface FeedbackSyncResult {
  status: 'synced' | 'skipped' | 'failed';
  count: number;
}

let inFlightSync: Promise<FeedbackSyncResult> | null = null;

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
  updateEntryComment: (id: string, comment: string) => void;
  deleteEntry: (id: string) => void;
  syncPending: () => Promise<FeedbackSyncResult>;
  submitPending: () => Promise<void>;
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

  toggleFeedbackMode: () => set((s) => ({ isFeedbackMode: !s.isFeedbackMode })),

  setFeedbackMode: (enabled) => set({ isFeedbackMode: enabled }),

  setTrackerOpen: (open) => set({ isTrackerOpen: open }),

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
    if (!isFeedbackSyncEnabled()) return { status: 'skipped', count: 0 };
    if (inFlightSync) return inFlightSync;

    const pending = get().entries;
    if (pending.length === 0) return { status: 'skipped', count: 0 };

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      set({ lastSyncFailed: true });
      return { status: 'failed', count: pending.length };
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
        const next = removeSyncedSnapshot(get().entries, sentMap);
        saveEntries(next);
        set({ entries: next, lastSyncFailed: false });
        return { status: 'synced' as const, count: pending.length };
      } catch {
        set({ lastSyncFailed: true });
        return { status: 'failed' as const, count: pending.length };
      } finally {
        set({ isSyncing: false });
        inFlightSync = null;
      }
    })();

    return inFlightSync;
  },

  submitPending: async () => {
    const f = labels.feedback;
    const { isSyncing, entries, setFeedbackMode, setTrackerOpen, syncPending } = get();
    if (isSyncing || inFlightSync) return;
    if (entries.length === 0) {
      setTrackerOpen(false);
      setFeedbackMode(false);
      return;
    }
    const result = await syncPending();
    if (result.status === 'synced') {
      useUiStore.getState().addToast(f.sentToast(result.count), 'success');
      setTrackerOpen(false);
      setFeedbackMode(false);
    } else if (result.status === 'skipped') {
      setTrackerOpen(false);
      setFeedbackMode(false);
    } else {
      useUiStore.getState().addToast(f.sendFailedToast, 'error');
    }
  },

  syncPendingBeacon: () => {
    if (!isFeedbackSyncEnabled()) return;
    if (typeof navigator === 'undefined' || typeof navigator.sendBeacon !== 'function') return;
    if (navigator.onLine === false) return;

    const pending = get().entries;
    if (pending.length === 0) return;

    const blob = new Blob(
      [
        JSON.stringify({
          token: feedbackSyncConfig.token,
          rows: pending.map(toSyncRow),
        }),
      ],
      { type: 'text/plain' }
    );

    navigator.sendBeacon(feedbackSyncConfig.url, blob);
  },
}));
