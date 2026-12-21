import { create } from 'zustand';
import { CURRENT_VERSION } from '../constants/changelog';

export type FeedbackType = 'Change' | 'Question' | 'Looks good';
export type FeedbackStatus = 'Open' | 'Done';

export interface FeedbackEntry {
  id: string;
  createdAt: string;
  page: string;
  section: string;
  version: string;
  author: string;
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

function loadEntries(): FeedbackEntry[] {
  try {
    const raw = localStorage.getItem(ENTRIES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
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

function createEntryId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `fb_${Date.now()}_${rand}`;
}

interface FeedbackState {
  isFeedbackMode: boolean;
  isTrackerOpen: boolean;
  draftTarget: FeedbackTarget | null;
  authorName: string;
  entries: FeedbackEntry[];

  toggleFeedbackMode: () => void;
  setFeedbackMode: (enabled: boolean) => void;
  setTrackerOpen: (open: boolean) => void;
  openFeedbackForm: (target: FeedbackTarget) => void;
  closeFeedbackForm: () => void;
  setAuthorName: (name: string) => void;
  addEntry: (input: {
    page: string;
    section: string;
    author: string;
    type: FeedbackType;
    comment: string;
  }) => FeedbackEntry;
  toggleEntryStatus: (id: string) => void;
  deleteEntry: (id: string) => void;
  mergeEntries: (incoming: FeedbackEntry[]) => { added: number; skipped: number };
}

export const useFeedbackStore = create<FeedbackState>((set, get) => ({
  isFeedbackMode: false,
  isTrackerOpen: false,
  draftTarget: null,
  authorName: loadAuthor(),
  entries: loadEntries(),

  toggleFeedbackMode: () =>
    set((state) => ({ isFeedbackMode: !state.isFeedbackMode })),

  setFeedbackMode: (enabled) => set({ isFeedbackMode: enabled }),

  setTrackerOpen: (open) => set({ isTrackerOpen: open }),

  openFeedbackForm: (target) => set({ draftTarget: target }),

  closeFeedbackForm: () => set({ draftTarget: null }),

  setAuthorName: (name) => {
    saveAuthor(name);
    set({ authorName: name });
  },

  addEntry: ({ page, section, author, type, comment }) => {
    const trimmedAuthor = author.trim();
    const entry: FeedbackEntry = {
      id: createEntryId(),
      createdAt: new Date().toISOString(),
      page,
      section,
      version: CURRENT_VERSION,
      author: trimmedAuthor,
      type,
      comment: comment.trim(),
      status: 'Open',
    };
    const next = [entry, ...get().entries];
    saveEntries(next);
    saveAuthor(trimmedAuthor);
    set({ entries: next, authorName: trimmedAuthor, draftTarget: null });
    return entry;
  },

  toggleEntryStatus: (id) => {
    const next = get().entries.map((entry) =>
      entry.id === id
        ? { ...entry, status: (entry.status === 'Open' ? 'Done' : 'Open') as FeedbackStatus }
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

  mergeEntries: (incoming) => {
    const current = get().entries;
    const existingIds = new Set(current.map((e) => e.id));
    const toAdd: FeedbackEntry[] = [];
    let skipped = 0;

    for (const item of incoming) {
      if (!item.id || existingIds.has(item.id)) {
        skipped += 1;
        continue;
      }
      existingIds.add(item.id);
      toAdd.push(item);
    }

    if (toAdd.length > 0) {
      const merged = [...toAdd, ...current].sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      );
      saveEntries(merged);
      set({ entries: merged });
    }

    return { added: toAdd.length, skipped };
  },
}));
