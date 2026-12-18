import React, { useState } from 'react';
import {
  Copy,
  Edit2,
  Eye,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  canDeleteMasterDataRecord,
  canEditMasterDataRecord,
  canSendBackToDraft,
  getNextMasterDataStatus,
  MasterDataRecord,
} from '@shared/masterData';
import { labels } from '../../constants/labels';

interface MasterDataRowActionsProps {
  record: MasterDataRecord;
  isBusy: boolean;
  onOpenRecord: (record: MasterDataRecord) => void;
  onDuplicate: (record: MasterDataRecord) => void;
  onAdvance: (id: string) => void;
  onSendBackToDraft: (id: string) => void;
  onDelete: (id: string) => Promise<void> | void;
}

const iconBtnBase =
  'w-8 h-8 rounded inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-50';

export const MasterDataRowActions: React.FC<MasterDataRowActionsProps> = ({
  record,
  isBusy,
  onOpenRecord,
  onDuplicate,
  onAdvance,
  onSendBackToDraft,
  onDelete,
}) => {
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const canEdit = canEditMasterDataRecord(record);
  const canDelete = canDeleteMasterDataRecord(record);
  const canSendBack = canSendBackToDraft(record);
  const nextStatus = getNextMasterDataStatus(record.status);
  const nextStepLabel =
    record.status !== 'Applied'
      ? labels.masterData.actions.nextStep[record.status]
      : undefined;

  if (confirmingDelete && canDelete) {
    return (
      <td className="py-2 px-3 text-right whitespace-nowrap align-middle">
        <div className="inline-flex items-center justify-end gap-1.5 flex-nowrap">
          <span className="text-[11px] font-medium text-negative hidden sm:inline">
            {labels.masterData.drawer.deleteConfirmPrompt}
          </span>
          <button
            type="button"
            disabled={isBusy}
            onClick={async () => {
              await onDelete(record.id);
              setConfirmingDelete(false);
            }}
            className="h-8 px-2.5 rounded border border-negative/40 bg-negative-bg text-negative text-[11px] font-semibold hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            {labels.masterData.actions.confirmDelete}
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => setConfirmingDelete(false)}
            className="h-8 px-2.5 rounded border border-border bg-surface text-text-secondary text-[11px] font-medium hover:bg-bg-page transition-colors cursor-pointer whitespace-nowrap"
          >
            {labels.masterData.actions.cancel}
          </button>
        </div>
      </td>
    );
  }

  return (
    <td className="py-2 px-3 text-right whitespace-nowrap align-middle">
      <div className="inline-flex items-center justify-end gap-1 flex-nowrap">
        {nextStatus && nextStepLabel ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onAdvance(record.id)}
            title={labels.masterData.actions.advance(nextStatus)}
            aria-label={labels.masterData.actions.advance(nextStatus)}
            className="w-[5.15rem] h-8 px-2 rounded border border-primary-300 bg-primary-50 text-primary-700 text-[11px] font-semibold hover:bg-primary-100 transition-colors cursor-pointer inline-flex items-center justify-center shrink-0 whitespace-nowrap disabled:opacity-50"
          >
            {nextStepLabel}
          </button>
        ) : (
          <span className="w-[5.15rem] h-8 shrink-0" aria-hidden="true" />
        )}

        <button
          type="button"
          onClick={() => onOpenRecord(record)}
          title={canEdit ? labels.masterData.actions.edit : labels.masterData.actions.view}
          aria-label={canEdit ? labels.masterData.actions.edit : labels.masterData.actions.view}
          className={`${iconBtnBase} text-text-secondary hover:text-primary-700 hover:bg-primary-50`}
        >
          {canEdit ? <Edit2 className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>

        {canSendBack ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onSendBackToDraft(record.id)}
            title={labels.masterData.actions.sendBackToDraft}
            aria-label={labels.masterData.actions.sendBackToDraft}
            className={`${iconBtnBase} text-text-secondary hover:text-primary-700 hover:bg-primary-50`}
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        ) : (
          <span className="w-8 h-8 shrink-0" aria-hidden="true" />
        )}

        <button
          type="button"
          disabled={isBusy}
          onClick={() => onDuplicate(record)}
          title={labels.masterData.actions.duplicate}
          aria-label={labels.masterData.actions.duplicate}
          className={`${iconBtnBase} text-text-secondary hover:text-primary-700 hover:bg-primary-50`}
        >
          <Copy className="w-4 h-4" />
        </button>

        {canDelete ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => setConfirmingDelete(true)}
            title={labels.masterData.actions.delete}
            aria-label={labels.masterData.actions.delete}
            className={`${iconBtnBase} text-negative hover:bg-negative-bg`}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        ) : (
          <span className="w-8 h-8 shrink-0" aria-hidden="true" />
        )}
      </div>
    </td>
  );
};
