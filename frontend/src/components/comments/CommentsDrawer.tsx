import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  ExternalLink,
  MessageSquare,
  Pencil,
  RotateCcw,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { Drawer } from '../layout/Drawer';
import { ConfirmDialog } from '../layout/ConfirmDialog';
import { SingleFilterSelect } from '../filters/FilterSelect';
import { CommentLinkPicker, LinkKindChip, resolveCommentLinkMeta } from './CommentLinkPicker';
import { useComments } from '../../hooks/useComments';
import { useAuthStore } from '../../store/authStore';
import { useScenarioStore } from '../../store/scenarioStore';
import { useUiStore } from '../../store/uiStore';
import { formatRelativeTime } from '../../utils/relativeTime';
import { CommentThread, CommentThreadLink } from '../../types';

type ThreadFilterTab = 'all' | 'assigned' | 'open' | 'resolved';

interface CommentsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CommentsDrawer: React.FC<CommentsDrawerProps> = ({ isOpen, onClose }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuthStore();
  const { activeScenario, isBaselineOnly } = useScenarioStore();
  const { commentsLinkFilter, setCommentsDrawerOpen } = useUiStore();
  const {
    threads,
    isLoading,
    users,
    adjustments,
    createThread,
    addReply,
    updateComment,
    deleteComment,
    updateThreadStatus,
    deleteThread,
  } = useComments();

  const [filterTab, setFilterTab] = useState<ThreadFilterTab>('all');
  const [search, setSearch] = useState('');
  const [newText, setNewText] = useState('');
  const [newAssigneeId, setNewAssigneeId] = useState('');
  const [newLink, setNewLink] = useState<CommentThreadLink>({ type: 'general', id: null });
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [editingComment, setEditingComment] = useState<{ threadId: string; commentId: string; text: string } | null>(null);
  const [deleteThreadTarget, setDeleteThreadTarget] = useState<CommentThread | null>(null);
  const composerTextareaRef = useRef<HTMLTextAreaElement>(null);
  const prefilledForRef = useRef<string | null>(null);

  const scenarioItemIdsByScenarioId = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const a of adjustments) {
      map.set(a.id, new Set((a.items || []).map((it) => it.id)));
    }
    return map;
  }, [adjustments]);

  const contextualDefaultLink = useMemo<CommentThreadLink>(() => {
    if (commentsLinkFilter) return commentsLinkFilter;
    const params = new URLSearchParams(location.search);
    const reviewId = params.get('review');
    const reviewItemId = params.get('item');
    if (reviewId && reviewItemId) {
      const scen = adjustments.find((a) => a.id === reviewId);
      const item = scen?.items?.find((it) => it.id === reviewItemId);
      if (item) {
        return { type: item.kind === 'adjustment' ? 'adjustment' : 'activity', id: item.id };
      }
    }
    if (reviewId) {
      return { type: 'scenario', id: reviewId };
    }
    if (!isBaselineOnly && activeScenario && activeScenario.status !== 'committed') {
      return { type: 'scenario', id: activeScenario.id };
    }
    return { type: 'general', id: null };
  }, [commentsLinkFilter, location.search, adjustments, isBaselineOnly, activeScenario]);

  useEffect(() => {
    if (!isOpen) {
      prefilledForRef.current = null;
      return;
    }
    setNewLink(contextualDefaultLink);
    const filterKey = commentsLinkFilter ? `${commentsLinkFilter.type}:${commentsLinkFilter.id || ''}` : null;
    if (filterKey && prefilledForRef.current !== filterKey) {
      const targetId = commentsLinkFilter?.id;
      const adj = targetId
        ? adjustments.find((a) => a.id === targetId || (a.items || []).some((it) => it.id === targetId))
        : undefined;
      if (adj) {
        setNewAssigneeId(adj.plannerId && adj.plannerId !== user?.id ? adj.plannerId : '');
      }
      prefilledForRef.current = filterKey;
      requestAnimationFrame(() => composerTextareaRef.current?.focus());
    } else if (!filterKey) {
      prefilledForRef.current = null;
    }
  }, [isOpen, contextualDefaultLink, commentsLinkFilter, adjustments, user?.id]);

  useEffect(() => {
    if (!commentsLinkFilter && !newAssigneeId && users.length > 0) {
      const other = users.find((u) => u.id !== user?.id) || users[0];
      setNewAssigneeId(other.id);
    }
  }, [commentsLinkFilter, users, user?.id, newAssigneeId]);

  const filteredThreads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return threads.filter((t) => {
      if (commentsLinkFilter) {
        if (commentsLinkFilter.type === 'general') {
          if (t.link.type !== 'general') return false;
        } else if (commentsLinkFilter.type === 'scenario' && commentsLinkFilter.id) {
          const itemIds = scenarioItemIdsByScenarioId.get(commentsLinkFilter.id);
          const matchesScenario = t.link.type === 'scenario' && t.link.id === commentsLinkFilter.id;
          const matchesChildItem = Boolean(t.link.id && itemIds?.has(t.link.id));
          if (!matchesScenario && !matchesChildItem) return false;
        } else if (commentsLinkFilter.id) {
          if (t.link.id !== commentsLinkFilter.id) return false;
        }
      }
      if (filterTab === 'assigned' && t.assigneeId !== user?.id) return false;
      if (filterTab === 'open' && t.status !== 'open') return false;
      if (filterTab === 'resolved' && t.status !== 'resolved') return false;

      if (!q) return true;
      const linkName = resolveCommentLinkMeta(t.link, adjustments).name.toLowerCase();
      const assignee = (t.assigneeName || t.assigneeId).toLowerCase();
      const commentHit = t.comments.some(
        (c) =>
          c.text.toLowerCase().includes(q) ||
          (c.authorName || c.authorId).toLowerCase().includes(q)
      );
      return linkName.includes(q) || assignee.includes(q) || commentHit;
    });
  }, [threads, commentsLinkFilter, filterTab, search, user?.id, adjustments, scenarioItemIdsByScenarioId]);

  const handleCreateThread = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = newText.trim();
    if (!text) return;
    await createThread.mutateAsync({
      text,
      assigneeId: newAssigneeId || undefined,
      link: newLink,
    });
    setNewText('');
  };

  const handleSendReply = async (threadId: string) => {
    const text = (replyDrafts[threadId] || '').trim();
    if (!text) return;
    await addReply.mutateAsync({ threadId, text });
    setReplyDrafts((prev) => ({ ...prev, [threadId]: '' }));
  };

  const handleSaveEdit = async () => {
    if (!editingComment) return;
    const text = editingComment.text.trim();
    if (!text) return;
    await updateComment.mutateAsync({
      threadId: editingComment.threadId,
      commentId: editingComment.commentId,
      text,
    });
    setEditingComment(null);
  };

  const handleNavigateLink = (to: string) => {
    onClose();
    navigate(to);
  };

  const activeFilterMeta = commentsLinkFilter ? resolveCommentLinkMeta(commentsLinkFilter, adjustments) : null;

  const tabs: Array<{ id: ThreadFilterTab; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'assigned', label: 'Assigned to me' },
    { id: 'open', label: 'Open' },
    { id: 'resolved', label: 'Resolved' },
  ];

  return (
    <>
      <Drawer isOpen={isOpen} onClose={onClose} title="Comments">
        <div className="flex flex-col h-full min-h-0 min-w-0 -mx-5 -my-4">
          {/* Filters & Search */}
          <div className="px-4 pt-3 pb-2.5 border-b border-border bg-bg-subtle space-y-2.5">
            {commentsLinkFilter && activeFilterMeta && (
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-card bg-primary-50 border border-primary-200 text-[11px] text-primary-900">
                <span className="flex items-center gap-1.5 min-w-0">
                  <span className="shrink-0">Filtered:</span>
                  <strong className="font-semibold truncate">{activeFilterMeta.name}</strong>
                  <LinkKindChip kind={activeFilterMeta.kind} />
                </span>
                <button
                  type="button"
                  onClick={() => setCommentsDrawerOpen(true, null)}
                  className="text-primary-700 hover:text-primary-900 font-semibold shrink-0 cursor-pointer"
                >
                  Show all
                </button>
              </div>
            )}

            <div className="flex items-center gap-1 flex-wrap">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterTab(tab.id)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors ${
                    filterTab === tab.id
                      ? 'bg-primary-700 text-white'
                      : 'bg-surface text-text-secondary border border-border hover:bg-bg-page'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <CommentLinkPicker
              adjustments={adjustments}
              value={commentsLinkFilter}
              onChange={(link) => setCommentsDrawerOpen(true, link)}
              allowAll
              placement="bottom"
            />

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-text-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search comments, adjustments, people..."
                className="w-full h-8 pl-8 pr-7 text-xs bg-surface border border-border rounded-card text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary-500"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Threads list */}
          <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
            {isLoading ? (
              <div className="text-xs text-text-muted py-6 text-center">Loading comments...</div>
            ) : filteredThreads.length === 0 ? (
              <div className="text-xs text-text-muted py-8 text-center flex flex-col items-center gap-2">
                <MessageSquare className="w-6 h-6 text-text-muted/50" />
                <span>No matching comment threads</span>
              </div>
            ) : (
              filteredThreads.map((thread) => {
                const linkMeta = resolveCommentLinkMeta(thread.link, adjustments);
                const isCreator = thread.createdById === user?.id;
                const isResolved = thread.status === 'resolved';

                return (
                  <div
                    key={thread.id}
                    className={`rounded-card border p-3 space-y-2.5 ${
                      isResolved ? 'bg-bg-subtle/70 border-border' : 'bg-surface border-border-strong'
                    }`}
                  >
                    {/* Thread header */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        {linkMeta.kind !== 'general' ? (
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-xs font-semibold text-text-primary truncate">
                              {linkMeta.name}
                            </span>
                            <LinkKindChip kind={linkMeta.kind} />
                            {linkMeta.navigateTo && (
                              <button
                                type="button"
                                onClick={() => handleNavigateLink(linkMeta.navigateTo!)}
                                title={`Open ${linkMeta.name}`}
                                aria-label={`Open ${linkMeta.name}`}
                                className="p-0.5 rounded text-primary-700 hover:bg-primary-50 shrink-0 cursor-pointer"
                              >
                                <ExternalLink className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs font-semibold text-text-secondary">General</span>
                        )}
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-primary-50 text-primary-800 border border-primary-200">
                            Assigned: {thread.assigneeName || thread.assigneeId}
                          </span>
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium ${
                              isResolved
                                ? 'bg-bg-subtle text-text-muted border border-border'
                                : 'bg-warning-bg text-warning border border-warning/30'
                            }`}
                          >
                            {isResolved ? 'Resolved' : 'Open'}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            updateThreadStatus.mutate({
                              threadId: thread.id,
                              status: isResolved ? 'open' : 'resolved',
                            })
                          }
                          title={isResolved ? 'Reopen thread' : 'Resolve thread'}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border border-border bg-surface text-text-secondary hover:text-primary-700 hover:border-primary-500 transition-colors"
                        >
                          {isResolved ? (
                            <>
                              <RotateCcw className="w-3 h-3" />
                              <span>Reopen</span>
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Resolve</span>
                            </>
                          )}
                        </button>
                        {isCreator && (
                          <button
                            type="button"
                            onClick={() => setDeleteThreadTarget(thread)}
                            title="Delete thread"
                            aria-label="Delete thread"
                            className="p-1 rounded text-text-muted hover:text-negative hover:bg-negative/10 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Comments */}
                    <div className="space-y-2 border-t border-border pt-2">
                      {thread.comments.map((c) => {
                        const isAuthor = c.authorId === user?.id;
                        const isEditing =
                          editingComment?.threadId === thread.id && editingComment?.commentId === c.id;

                        return (
                          <div key={c.id} className="text-xs space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="font-semibold text-text-primary truncate">
                                  {c.authorName || c.authorId}
                                </span>
                                <span className="text-[10px] text-text-muted shrink-0">
                                  {formatRelativeTime(c.createdAt)}
                                </span>
                                {c.editedAt && (
                                  <span className="text-[10px] italic text-text-muted shrink-0">(edited)</span>
                                )}
                              </div>
                              {isAuthor && !isEditing && (
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditingComment({ threadId: thread.id, commentId: c.id, text: c.text })
                                    }
                                    aria-label="Edit comment"
                                    className="p-0.5 text-text-muted hover:text-primary-700"
                                  >
                                    <Pencil className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      deleteComment.mutate({ threadId: thread.id, commentId: c.id })
                                    }
                                    aria-label="Delete comment"
                                    className="p-0.5 text-text-muted hover:text-negative"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              )}
                            </div>

                            {isEditing ? (
                              <div className="space-y-1.5">
                                <textarea
                                  value={editingComment.text}
                                  onChange={(e) =>
                                    setEditingComment({ ...editingComment, text: e.target.value })
                                  }
                                  rows={2}
                                  className="w-full p-2 text-xs bg-surface border border-primary-500 rounded-card focus:outline-none"
                                />
                                <div className="flex justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setEditingComment(null)}
                                    className="px-2 py-0.5 text-[11px] rounded border border-border text-text-secondary hover:bg-bg-subtle"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    onClick={handleSaveEdit}
                                    disabled={updateComment.isPending}
                                    className="px-2.5 py-0.5 text-[11px] font-semibold rounded bg-primary-700 text-white hover:bg-primary-900 disabled:opacity-50"
                                  >
                                    Save
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <p className="text-text-secondary whitespace-pre-wrap leading-relaxed">{c.text}</p>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Reply box */}
                    <div className="flex items-center gap-1.5 pt-1">
                      <input
                        type="text"
                        value={replyDrafts[thread.id] || ''}
                        onChange={(e) =>
                          setReplyDrafts((prev) => ({ ...prev, [thread.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            handleSendReply(thread.id);
                          }
                        }}
                        placeholder="Reply..."
                        className="flex-1 h-8 px-3 text-xs bg-surface border border-border rounded-card text-text-primary placeholder:text-text-muted hover:border-border-strong focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-700 transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => handleSendReply(thread.id)}
                        disabled={!(replyDrafts[thread.id] || '').trim() || addReply.isPending}
                        aria-label="Send reply"
                        className="h-7 px-2.5 rounded-card bg-primary-700 text-white hover:bg-primary-900 disabled:opacity-40 transition-colors flex items-center justify-center"
                      >
                        <Send className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* New comment composer */}
          <form onSubmit={handleCreateThread} className="p-3.5 border-t border-border bg-bg-subtle space-y-2">
            <div className="text-[11px] font-semibold text-text-primary">New comment</div>
            <textarea
              ref={composerTextareaRef}
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              rows={2}
              placeholder="Write a comment..."
              className="w-full px-3 py-2 text-xs bg-surface border border-border rounded-card text-text-primary placeholder:text-text-muted hover:border-border-strong focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-700 transition-colors"
            />
            <div className="grid grid-cols-2 gap-2">
              <SingleFilterSelect
                label="Assign to"
                value={newAssigneeId}
                onChange={setNewAssigneeId}
                labelClassName="block text-[10px] font-medium text-text-muted mb-0.5"
                options={[
                  { value: '', label: 'Unassigned' },
                  ...users.map((u) => ({ value: u.id, label: u.name })),
                ]}
              />
              <CommentLinkPicker
                label="Link to (optional)"
                labelClassName="block text-[10px] font-medium text-text-muted mb-0.5"
                adjustments={adjustments}
                value={newLink}
                onChange={(next) => setNewLink(next || { type: 'general', id: null })}
                allowAll={false}
                placement="top"
              />
            </div>
            <button
              type="submit"
              disabled={!newText.trim() || createThread.isPending}
              className="w-full h-8 rounded-card bg-primary-700 text-white text-xs font-semibold hover:bg-primary-900 disabled:opacity-50 transition-colors"
            >
              {createThread.isPending ? 'Posting...' : 'Post comment'}
            </button>
          </form>
        </div>
      </Drawer>

      <ConfirmDialog
        isOpen={!!deleteThreadTarget}
        onClose={() => setDeleteThreadTarget(null)}
        onConfirm={async () => {
          if (!deleteThreadTarget) return;
          await deleteThread.mutateAsync(deleteThreadTarget.id);
          setDeleteThreadTarget(null);
        }}
        title="Delete comment thread?"
        message="This will permanently delete the entire thread and all its replies."
        confirmLabel="Delete thread"
        isDestructive
      />
    </>
  );
};

