import React from 'react';
import { StickyHeader } from './StickyHeader';
import { LeftIconRail } from './LeftIconRail';
import { ScrollRegion } from './ScrollRegion';
import { FilterDrawer } from '../filters/FilterDrawer';
import { CommentsDrawer } from '../comments/CommentsDrawer';
import { ScenarioSelectorDrawer } from '../scenarios/ScenarioSelectorDrawer';
import { ConfirmDialog } from './ConfirmDialog';
import { ToastContainer } from './ToastContainer';
import {
  MetaOptions,
  HierarchyNode,
  Uom,
  TimeGrain,
  ProductLevelNum,
  ActivityKind,
} from '../../types';
import { CustomerViewOption } from '../../store/viewStore';
import { useUiStore } from '../../store/uiStore';
import { labels } from '../../constants/labels';

interface AppShellProps {
  children: React.ReactNode;
  selectionRow?: React.ReactNode;
  roleTitle?: string;
  userName?: string;
  metaOptions?: MetaOptions | null;
  hierarchyNodes?: HierarchyNode[];
  productLevel?: ProductLevelNum;
  allowedLevels?: ProductLevelNum[];
  customerView?: CustomerViewOption;
  measure?: Uom;
  timeGrain?: TimeGrain;
  apg?: string[];
  onProductLevelChange?: (val: ProductLevelNum) => void;
  onCustomerViewChange?: (val: CustomerViewOption) => void;
  onMeasureChange?: (val: Uom) => void;
  onTimeGrainChange?: (val: TimeGrain) => void;
  onApgChange?: (val: string[]) => void;
  onResetHeaderOnly?: () => void;

  isTableActive?: boolean;
  activeFilterCount?: number;

  isFilterOpen?: boolean;
  onCloseFilter?: () => void;
  onApplyFilter?: () => void;
  onResetFilter?: () => void;

  isScenarioOpen?: boolean;
  onCloseScenario?: () => void;
  isSaveModalOpen?: boolean;
  onCloseSaveModal?: () => void;
  onSaveScenario?: (name: string) => Promise<void>;
  isCommitModalOpen?: boolean;
  onCloseCommitModal?: () => void;
  onConfirmCommit?: () => Promise<void>;

  deleteTarget?: { id: string; name: string } | null;
  onCloseDeleteModal?: () => void;
  onConfirmDelete?: () => Promise<void>;

  isDiscardModalOpen?: boolean;
  onCloseDiscardModal?: () => void;
  onConfirmDiscard?: () => void;

  onCreateActivity?: (kind: ActivityKind) => void;
  plannerOptions?: Array<{ id: string; name: string }>;
  isReviewMode?: boolean;
  reviewAdjustmentId?: string | null;
}

export const AppShell: React.FC<AppShellProps> = ({
  children,
  selectionRow,
  roleTitle = 'Demand Planner',
  userName = 'Nishtha Agarwal',
  metaOptions = null,
  hierarchyNodes = [],
  productLevel = 1,
  allowedLevels = [1, 2, 3, 4, 5],
  customerView = 'apg',
  measure = 'cases',
  timeGrain = 'month',
  apg = [],
  onProductLevelChange = () => {},
  onCustomerViewChange = () => {},
  onMeasureChange = () => {},
  onTimeGrainChange = () => {},
  onApgChange = () => {},
  onResetHeaderOnly = () => {},
  isTableActive = false,
  activeFilterCount = 0,
  isFilterOpen = false,
  onCloseFilter = () => {},
  onApplyFilter = () => {},
  onResetFilter = () => {},
  isScenarioOpen = false,
  onCloseScenario = () => {},
  isSaveModalOpen = false,
  onCloseSaveModal = () => {},
  onSaveScenario = async () => {},
  isCommitModalOpen = false,
  onCloseCommitModal = () => {},
  onConfirmCommit = async () => {},
  deleteTarget = null,
  onCloseDeleteModal = () => {},
  onConfirmDelete = async () => {},
  isDiscardModalOpen = false,
  onCloseDiscardModal = () => {},
  onConfirmDiscard = () => {},
  onCreateActivity,
  plannerOptions,
  isReviewMode = false,
  reviewAdjustmentId = null,
}) => {
  const { dialogs: d } = labels;
  const { isCommentsDrawerOpen, setCommentsDrawerOpen, fullscreenChartId } = useUiStore();

  return (
    <div className="min-h-screen bg-bg-page flex flex-col font-sans text-text-primary">
      <LeftIconRail />

      <div className="md:ml-[72px] flex flex-col flex-1 min-w-0">
        <StickyHeader
          roleTitle={roleTitle}
          userName={userName}
          productLevel={productLevel}
          allowedLevels={allowedLevels}
          customerView={customerView}
          measure={measure}
          measureOptions={metaOptions?.measures || metaOptions?.uoms}
          timeGrain={timeGrain}
          timeGrainOptions={metaOptions?.timeGrains}
          onProductLevelChange={onProductLevelChange}
          onCustomerViewChange={onCustomerViewChange}
          onMeasureChange={onMeasureChange}
          onTimeGrainChange={onTimeGrainChange}
          onResetHeaderOnly={onResetHeaderOnly}
          onOpenFilter={() => onCloseFilter()}
          onOpenScenarios={() => onCloseScenario()}
          onCreateActivity={onCreateActivity}
          activeFilterCount={activeFilterCount}
          selectionRow={selectionRow}
          isReviewMode={isReviewMode}
          onOpenComments={() => setCommentsDrawerOpen(true, reviewAdjustmentId ?? null)}
        />

        <div className="flex flex-1 min-h-[calc(100vh-56px)] pb-14 md:pb-0 overflow-hidden">
          <main className="flex-1 min-w-0 flex flex-col overflow-hidden">
            <ScrollRegion hasBottomDock={isTableActive && !fullscreenChartId}>
              {children}
            </ScrollRegion>
          </main>
        </div>
      </div>

      <FilterDrawer
        isOpen={isFilterOpen}
        onClose={onCloseFilter}
        onApply={onApplyFilter}
        onReset={onResetFilter}
        hierarchyNodes={hierarchyNodes}
        plannerOptions={plannerOptions}
      />

      <CommentsDrawer
        isOpen={isCommentsDrawerOpen}
        onClose={() => setCommentsDrawerOpen(false)}
      />

      <ScenarioSelectorDrawer
        isOpen={isScenarioOpen}
        onClose={onCloseScenario}
        hierarchyNodes={hierarchyNodes}
      />

      <ConfirmDialog
        isOpen={!!deleteTarget}
        onClose={onCloseDeleteModal}
        onConfirm={onConfirmDelete}
        title={d.delete.title}
        message={deleteTarget ? d.delete.body(deleteTarget.name) : ''}
        confirmLabel={d.delete.confirm}
        cancelLabel={d.delete.cancel}
        isDestructive
      />

      <ConfirmDialog
        isOpen={isDiscardModalOpen}
        onClose={onCloseDiscardModal}
        onConfirm={onConfirmDiscard}
        title={d.discard.title}
        message={d.discard.body}
        confirmLabel={d.discard.confirm}
        cancelLabel={d.discard.cancel}
        isDestructive
      />

      <ToastContainer />
    </div>
  );
};
