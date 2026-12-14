import React, { useState } from 'react';
import {
  ArrowRightCircle,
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

  if (confirmingDelete && canDelete) {
    return (
      <td className="py-2.5 px-3 text-right whitespace-nowrap">
        <div className="inline-flex items-center gap-1.5">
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
            className="px-2 py-1 rounded border border-negative/40 bg-negative-bg text-negative text-[11px] font-semibold hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
          >
            {labels.masterData.actions.confirmDelete}
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => setConfirmingDelete(false)}
            className="px-2 py-1 rounded border border-border bg-surface text-text-secondary text-[11px] font-medium hover:bg-bg-page transition-colors cursor-pointer"
          >
            {labels.masterData.actions.cancel}
          </button>
        </div>
      </td>
    );
  }

  return (
    <td className="py-2.5 px-3 text-right whitespace-nowrap">
      <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
        {nextStatus && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onAdvance(record.id)}
            title={labels.masterData.actions.advance(nextStatus)}
            className="px-2 py-1 rounded border border-primary-300 bg-primary-50 text-primary-700 text-[11px] font-semibold hover:bg-primary-100 transition-colors cursor-pointer inline-flex items-center gap-1 disabled:opacity-50"
          >
            <ArrowRightCircle className="w-3 h-3" />
            <span className="hidden sm:inline">{nextStatus}</span>
          </button>
        )}

        {canEdit ? (
          <button
            type="button"
            onClick={() => onOpenRecord(record)}
            className="px-2 py-1 rounded border border-border bg-surface text-text-secondary hover:text-primary-700 hover:border-primary-300 text-[11px] font-medium transition-colors cursor-pointer inline-flex items-center gap-1"
            title={labels.masterData.actions.edit}
          >
            <Edit2 className="w-3 h-3" />
            <span>{labels.masterData.actions.edit}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onOpenRecord(record)}
            className="px-2 py-1 rounded border border-border bg-surface text-text-secondary hover:text-primary-700 hover:border-primary-300 text-[11px] font-medium transition-colors cursor-pointer inline-flex items-center gap-1"
            title={labels.masterData.actions.view}
          >
            <Eye className="w-3 h-3" />
            <span>{labels.masterData.actions.view}</span>
          </button>
        )}

        {canSendBack && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onSendBackToDraft(record.id)}
            title={labels.masterData.actions.sendBackToDraft}
            className="px-2 py-1 rounded border border-warning/30 bg-warning-bg text-warning text-[11px] font-medium hover:opacity-90 transition-opacity cursor-pointer inline-flex items-center gap-1 disabled:opacity-50"
          >
            <RotateCcw className="w-3 h-3" />
            <span className="hidden md:inline">{labels.masterData.actions.sendBackToDraft}</span>
          </button>
        )}

        <button
          type="button"
          disabled={isBusy}
          onClick={() => onDuplicate(record)}
          title={labels.masterData.actions.duplicate}
          className="px-2 py-1 rounded border border-border bg-surface text-text-secondary hover:text-primary-700 hover:border-primary-300 text-[11px] font-medium transition-colors cursor-pointer inline-flex items-center gap-1 disabled:opacity-50"
        >
          <Copy className="w-3 h-3" />
          <span className="hidden lg:inline">{labels.masterData.actions.duplicate}</span>
        </button>

        {canDelete && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => setConfirmingDelete(true)}
            title={labels.masterData.actions.delete}
            className="px-2 py-1 rounded border border-negative/30 bg-negative-bg text-negative text-[11px] font-medium hover:opacity-90 transition-opacity cursor-pointer inline-flex items-center gap-1 disabled:opacity-50"
          >
            <Trash2 className="w-3 h-3" />
            <span className="hidden lg:inline">{labels.masterData.actions.delete}</span>
          </button>
        )}
      </div>
    </td>
  );
};
