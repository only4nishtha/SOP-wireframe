const AUDIT_USER_NAMES: Record<string, string> = {
  usr_dp_1: 'Nishtha Agarwal',
  usr_lead_1: 'Pranshu Raghuvansh',
};

const AUDIT_ACTION_LABELS: Record<string, string> = {
  freeze: 'Froze cycle',
  unfreeze: 'Unfroze cycle',
  lock: 'Locked cycle',
  'action_run:integrations': 'Started integrations',
  'action_run:cashup': 'Started cashup',
  'action_run:snapshot': 'Started snapshot',
  'action_done:integrations': 'Completed integrations',
  'action_done:cashup': 'Completed cashup',
  'action_done:snapshot': 'Completed snapshot',
  readiness_override_set: 'Set readiness override',
  readiness_override_removed: 'Removed readiness override',
};

export function formatAuditUser(userId?: string | null): string {
  if (!userId) return 'Unknown user';
  return AUDIT_USER_NAMES[userId] || userId;
}

export function formatAuditAction(action?: string | null): string {
  if (!action) return 'Unknown action';
  if (AUDIT_ACTION_LABELS[action]) return AUDIT_ACTION_LABELS[action];
  const normalized = action.replace(/[:_]+/g, ' ').trim();
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}
