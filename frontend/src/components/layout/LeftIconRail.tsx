import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Database, Lock, ShieldCheck, FileDown, Layers, Sparkles, MessageSquarePlus } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { useViewStore } from '../../store/viewStore';
import { useTableStore } from '../../store/tableStore';
import { useUiStore } from '../../store/uiStore';
import { useFeedbackStore } from '../../store/feedbackStore';
import { labels } from '../../constants/labels';
import { CURRENT_VERSION } from '../../constants/changelog';
import { ROUTES } from '../../constants/routes';
import { ConfirmDialog } from './ConfirmDialog';
import { ChangelogDrawer } from './ChangelogDrawer';
import { MasterDataExportRailAction } from '../master-data/MasterDataExportRailAction';
import {
  SECTIONS,
  statusDotColor,
  useDataReviewNavStore,
  useSectionStatus,
  scrollToSection,
} from '../../pages/dataReview/sections';
import {
  MASTER_DATA_SECTIONS,
  useMasterDataNavStore,
  selectMasterDataSection,
} from '../../pages/masterData/sections';

export const NAV_RAIL_WIDTH = 72;

interface NavPageItem {
  id: string;
  label: string;
  path: string;
  icon: string;
  enabled: boolean;
}

export const LeftIconRail: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { layoutManifest, logout } = useAuthStore();
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [hoveredSectionId, setHoveredSectionId] = useState<string | null>(null);
  const [isDiscardConfirmOpen, setIsDiscardConfirmOpen] = useState(false);
  const [isChangelogOpen, setIsChangelogOpen] = useState(false);
  const isFeedbackMode = useFeedbackStore((s) => s.isFeedbackMode);
  const toggleFeedbackMode = useFeedbackStore((s) => s.toggleFeedbackMode);
  const openFeedbackCount = useFeedbackStore(
    (s) => s.entries.filter((e) => e.status === 'Open').length
  );

  const isDataReview = location.pathname.startsWith('/data-review');
  const isMasterData = location.pathname.startsWith('/master-data');
  const isLeadership = location.pathname.startsWith('/leadership');
  const activeSectionId = useDataReviewNavStore((s) => s.activeSectionId);
  const activeMasterDataSectionId = useMasterDataNavStore((s) => s.activeSectionId);
  const { statuses } = useSectionStatus();

  const exportTooltip = isDataReview
    ? 'Export readiness report'
    : isMasterData
      ? labels.masterData.exportTooltip
      : isLeadership
        ? 'Cycle review pack'
        : labels.exports.reportMenu.button;

  const handleExportClick = () => {
    if (isDataReview) {
      window.dispatchEvent(new CustomEvent('app:export-readiness'));
    } else if (isLeadership) {
      window.dispatchEvent(new CustomEvent('app:export-leadership'));
    } else {
      useUiStore.getState().setExportReportModalOpen(true);
    }
  };

  const defaultPages: NavPageItem[] = [
    {
      id: 'dashboard',
      label: 'Summary dashboard',
      path: '/dashboard',
      icon: 'dashboard',
      enabled: true,
    },
    {
      id: 'data-review',
      label: 'Data review',
      path: '/data-review',
      icon: 'data-review',
      enabled: true,
    },
    {
      id: 'master-data',
      label: labels.masterData.fullTitle,
      path: '/master-data',
      icon: 'master-data',
      enabled: true,
    },
  ];

  // Driven by the role layout manifest so roles can hide pages
  const manifestPages = layoutManifest?.pages;
  const pages: NavPageItem[] = (
    manifestPages && manifestPages.length > 0 ? manifestPages : defaultPages
  ).filter(p => p.enabled !== false);

  const handleNavigate = (path: string) => {
    localStorage.setItem('unilever_last_page', path);
    navigate(path);
  };

  const performLogout = () => {
    useTableStore.getState().discardEdits();
    useViewStore.getState().resetAll();
    logout();
    navigate(ROUTES.LOGIN, { replace: true });
  };

  const handleLogoClick = () => {
    const { activityMode, activityDraft } = useViewStore.getState();
    const hasUnsaved =
      useTableStore.getState().hasUnsavedEdits() ||
      activityMode !== 'none' ||
      activityDraft !== null;
    if (hasUnsaved) {
      setIsDiscardConfirmOpen(true);
      return;
    }
    performLogout();
  };

  const getDisplayLabel = (label: string, id: string) => {
    if (id === 'leadership' || label.toLowerCase().includes('leadership')) return 'Leadership';
    if (id === 'dashboard' || label.toLowerCase().includes('dashboard') || label.toLowerCase().includes('summary')) return 'Summary';
    if (id === 'data-review' || label.toLowerCase().includes('review')) return 'Data review';
    if (id === 'master-data' || label.toLowerCase().includes('master data')) return labels.masterData.railLabel;
    return label;
  };

  const getFullPageName = (label: string, id: string) => {
    if (id === 'leadership' || label.toLowerCase().includes('leadership')) return 'Leadership review';
    if (id === 'dashboard' || label.toLowerCase().includes('dashboard') || label.toLowerCase().includes('summary')) return 'Summary dashboard';
    if (id === 'data-review' || label.toLowerCase().includes('review')) return 'Data review';
    if (id === 'master-data' || label.toLowerCase().includes('master data')) return labels.masterData.fullTitle;
    return label;
  };

  const renderIcon = (iconName: string, isActive: boolean, isMutedActive = false) => {
    const iconClass = `w-[22px] h-[22px] transition-colors shrink-0 ${
      isActive ? (isMutedActive ? 'text-primary-500' : 'text-primary-700') : 'text-text-secondary'
    }`;
    switch (iconName) {
      case 'leadership':
        return <ShieldCheck className={iconClass} />;
      case 'dashboard':
        return <LayoutDashboard className={iconClass} />;
      case 'master-data':
        return <Layers className={iconClass} />;
      case 'data-review':
      default:
        return <Database className={iconClass} />;
    }
  };

  return (
    <>
      {/* Desktop Left Icon Rail: 72px */}
      <aside
        className="hidden md:flex flex-col items-center fixed top-0 bottom-0 left-0 w-[72px] min-w-[72px] bg-[#FFFFFF] border-r border-[#E0E3EC] select-none z-20"
        aria-label="Sidebar Navigation"
      >
        {/* Unilever Logo: height equals header bar (56px), centred, 12px padding */}
        <div className="relative flex items-center justify-center h-[56px] w-full p-3 shrink-0 border-b border-[#E0E3EC]">
          <button
            type="button"
            onClick={handleLogoClick}
            onMouseEnter={() => setHoveredId('__logo__')}
            onMouseLeave={() => setHoveredId(null)}
            aria-label={labels.app.backToLogin}
            title={labels.app.backToLogin}
            className="flex items-center justify-center rounded-lg cursor-pointer focus-visible:ring-2 focus-visible:ring-[#0F0E9A] focus:outline-none"
          >
            <div
              aria-hidden="true"
              className="w-[40px] h-[44px] max-h-[44px] max-w-[48px]"
              style={{
                backgroundColor: '#0F0E9A',
                WebkitMask: 'url(/unilever-logo.png) center/contain no-repeat',
                WebkitMaskImage: 'url(/unilever-logo.png)',
                WebkitMaskPosition: 'center',
                WebkitMaskSize: 'contain',
                WebkitMaskRepeat: 'no-repeat',
                mask: 'url(/unilever-logo.png) center/contain no-repeat',
                maskImage: 'url(/unilever-logo.png)',
                maskPosition: 'center',
                maskSize: 'contain',
                maskRepeat: 'no-repeat',
              }}
            />
          </button>
          {hoveredId === '__logo__' && (
            <div className="absolute left-[76px] top-1/2 -translate-y-1/2 px-2.5 py-1.5 bg-gray-900 text-white text-xs font-medium rounded-md shadow-lg whitespace-nowrap z-50 pointer-events-none animate-in fade-in slide-in-from-left-1 duration-150">
              {labels.app.backToLogin}
              <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-gray-900" />
            </div>
          )}
        </div>

        {/* Nav Items (12px between them) */}
        <div className="flex-1 min-h-0 overflow-y-auto flex flex-col items-center gap-3 w-full py-2 no-scrollbar">
          {pages.map(page => {
            const isActive =
              location.pathname.startsWith(page.path) ||
              (page.path === ROUTES.DASHBOARD &&
                (location.pathname === ROUTES.ROOT || location.pathname.startsWith(ROUTES.SUMMARY)));
            const displayLabel = getDisplayLabel(page.label, page.id);
            const fullPageName = getFullPageName(page.label, page.id);
            const hasOpenSubsections =
              (page.id === 'data-review' && isDataReview) ||
              (page.id === 'master-data' && isMasterData);
            const isMutedParentActive = isActive && hasOpenSubsections;

            const subsectionItems =
              page.id === 'data-review' && isDataReview
                ? SECTIONS.map((s) => ({
                    id: s.id,
                    n: s.n,
                    label: s.label,
                    short: s.short,
                    icon: s.icon,
                    onClick: () => scrollToSection(s.id),
                    isActive: activeSectionId === s.id,
                    status: statuses[s.id] || { status: 'not_started' as const, detail: '', isLocked: false },
                  }))
                : page.id === 'master-data' && isMasterData
                  ? MASTER_DATA_SECTIONS.map((s) => ({
                      id: s.id,
                      n: null as number | null,
                      label: s.label,
                      short: s.short,
                      icon: s.icon,
                      onClick: () => selectMasterDataSection(s.id),
                      isActive: activeMasterDataSectionId === s.id,
                      status: null,
                    }))
                  : null;

            return (
              <div key={page.id} className="flex flex-col items-center w-full">
                <div
                  className="relative flex items-center justify-center w-full px-1.5"
                  onMouseEnter={() => setHoveredId(page.id)}
                  onMouseLeave={() => setHoveredId(null)}
                >
                  <button
                    type="button"
                    onClick={() => handleNavigate(page.path)}
                    className={`w-full min-h-[60px] py-1 rounded-lg flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer relative focus-visible:ring-2 focus-visible:ring-primary-700 focus:outline-none ${
                      isMutedParentActive
                        ? 'bg-primary-50/70 text-primary-500'
                        : isActive
                          ? 'bg-primary-50 text-primary-700'
                          : 'text-text-secondary hover:bg-primary-50'
                    }`}
                    aria-label={fullPageName}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    {/* Left active indicator bar */}
                    {isActive && (
                      <span
                        className={`absolute left-0 top-1/2 -translate-y-1/2 rounded-r ${
                          isMutedParentActive
                            ? 'w-[2px] h-5 bg-primary-300'
                            : 'w-[3px] h-6 bg-primary-700'
                        }`}
                      />
                    )}
                    {renderIcon(page.icon, isActive, isMutedParentActive)}
                    <span
                      className="text-[10.5px] font-medium leading-[1.15] text-center px-1 whitespace-normal line-clamp-2 w-full [overflow-wrap:normal] hyphens-none"
                      style={{
                        fontSize: '10.5px',
                        fontWeight: 500,
                        lineHeight: 1.15,
                        paddingLeft: '4px',
                        paddingRight: '4px',
                        whiteSpace: 'normal',
                        overflowWrap: 'normal',
                        hyphens: 'none',
                        textAlign: 'center',
                      }}
                    >
                      {displayLabel}
                    </span>
                  </button>

                  {/* Label on Hover: floating tooltip to the right */}
                  {hoveredId === page.id && (
                    <div className="absolute left-[76px] top-1/2 -translate-y-1/2 px-2.5 py-1.5 bg-text-primary text-white text-xs font-medium rounded-md shadow-lg whitespace-nowrap z-50 pointer-events-none animate-in fade-in slide-in-from-left-1 duration-150">
                      {fullPageName}
                      <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-text-primary" />
                    </div>
                  )}
                </div>

                {/* Child subsections wrapped in one light tinted rounded block directly under open parent */}
                {subsectionItems && (
                  <div className="w-full px-1.5 mt-1 flex flex-col items-center">
                    <div className="w-full rounded-xl bg-primary-50 border border-primary-100 p-1 flex flex-col items-center gap-0.5">
                      {subsectionItems.map((section) => {
                        const SectionIcon = section.icon;
                        const isLocked = section.id === 'signoff' && section.status?.isLocked;

                        return (
                          <div
                            key={section.id}
                            className="relative flex items-center justify-center w-full"
                            onMouseEnter={() => setHoveredSectionId(section.id)}
                            onMouseLeave={() => setHoveredSectionId(null)}
                          >
                            <button
                              type="button"
                              onClick={section.onClick}
                              aria-label={section.n != null ? `${section.n}. ${section.label}` : section.label}
                              aria-current={section.isActive ? 'true' : undefined}
                              className={`w-full min-h-[38px] py-1 rounded-lg flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer relative focus-visible:ring-2 focus-visible:ring-primary-700 focus:outline-none ${
                                section.isActive
                                  ? 'bg-primary-100 text-primary-700 font-semibold'
                                  : 'text-text-secondary hover:bg-primary-100/60 hover:text-primary-700'
                              }`}
                            >
                              {section.isActive && (
                                <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-4 bg-primary-700 rounded-r" />
                              )}

                              <div className="relative flex items-center justify-center">
                                <SectionIcon
                                  className={`w-3.5 h-3.5 transition-colors shrink-0 ${
                                    section.isActive ? 'text-primary-700' : 'text-text-secondary'
                                  }`}
                                />
                                {section.status && (
                                  <span
                                    className={`absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full ring-1 ring-surface ${statusDotColor(
                                      section.status.status
                                    )}`}
                                    title={section.status.detail}
                                  />
                                )}
                              </div>

                              <span className="text-[9.5px] font-medium leading-[1.1] text-center px-0.5 w-full [overflow-wrap:normal] hyphens-none line-clamp-2">
                                {section.short}
                              </span>
                            </button>

                            {hoveredSectionId === section.id && (
                              <div className="absolute left-[76px] top-1/2 -translate-y-1/2 px-2.5 py-1.5 bg-text-primary text-white text-xs font-medium rounded-md shadow-lg whitespace-nowrap z-50 pointer-events-none animate-in fade-in slide-in-from-left-1 duration-150">
                                <div className="flex items-center gap-1.5">
                                  <span>
                                    {section.n != null ? `${section.n}. ${section.label}` : section.label}
                                  </span>
                                  {isLocked && <Lock className="w-3 h-3 text-warning" />}
                                </div>
                                {section.status && (
                                  <div className="text-[11px] text-white/75 font-normal">
                                    {isLocked ? 'Complete sections 1-5 first' : section.status.detail}
                                  </div>
                                )}
                                <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-text-primary" />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    {/* Divider after the block */}
                    <div className="w-8 h-px bg-border mt-2.5" />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Pinned bottom Feedback, Export & What's new actions */}
        <div
          className="relative flex items-center justify-center w-full px-1.5 py-2 border-t border-border shrink-0"
          onMouseEnter={() => setHoveredId('__feedback__')}
          onMouseLeave={() => setHoveredId(null)}
        >
          <button
            type="button"
            onClick={toggleFeedbackMode}
            aria-pressed={isFeedbackMode}
            aria-label={isFeedbackMode ? labels.feedback.toggleOnTooltip : labels.feedback.toggleOffTooltip}
            className={`w-full min-h-[48px] py-1 rounded-lg flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer relative focus-visible:ring-2 focus-visible:ring-primary-700 focus:outline-none ${
              isFeedbackMode
                ? 'bg-primary-50 text-primary-700 ring-1 ring-primary-300'
                : 'text-text-secondary hover:bg-primary-50 hover:text-primary-700'
            }`}
          >
            <div className="relative flex items-center justify-center">
              <MessageSquarePlus className="w-[18px] h-[18px] transition-colors shrink-0" />
              {openFeedbackCount > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-primary-700 text-surface text-2xs font-semibold leading-none flex items-center justify-center">
                  {openFeedbackCount}
                </span>
              )}
            </div>
            <span className="text-[10px] font-medium leading-[1.15] text-center whitespace-nowrap">
              {labels.feedback.railLabel}
            </span>
          </button>

          {hoveredId === '__feedback__' && (
            <div className="absolute left-[76px] top-1/2 -translate-y-1/2 px-2.5 py-1.5 bg-text-primary text-surface text-xs font-medium rounded-md shadow-lg whitespace-nowrap z-50 pointer-events-none animate-in fade-in slide-in-from-left-1 duration-150">
              {isFeedbackMode ? labels.feedback.toggleOnTooltip : labels.feedback.toggleOffTooltip}
              <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-text-primary" />
            </div>
          )}
        </div>

        {isMasterData ? (
          <MasterDataExportRailAction variant="desktop" />
        ) : (
        <div
          className="relative flex items-center justify-center w-full px-1.5 py-2 border-t border-border shrink-0"
          onMouseEnter={() => setHoveredId('__export__')}
          onMouseLeave={() => setHoveredId(null)}
        >
          <button
            type="button"
            onClick={handleExportClick}
            aria-label={exportTooltip}
            className="w-full min-h-[56px] py-1 rounded-lg flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer text-text-secondary hover:bg-primary-50 hover:text-primary-700 focus-visible:ring-2 focus-visible:ring-primary-700 focus:outline-none"
          >
            <FileDown className="w-[22px] h-[22px] transition-colors shrink-0" />
            <span
              className="text-[10.5px] font-medium leading-[1.15] text-center px-1"
              style={{ fontSize: '10.5px', fontWeight: 500, lineHeight: 1.15 }}
            >
              Export
            </span>
          </button>

          {hoveredId === '__export__' && (
            <div className="absolute left-[76px] top-1/2 -translate-y-1/2 px-2.5 py-1.5 bg-text-primary text-surface text-xs font-medium rounded-md shadow-lg whitespace-nowrap z-50 pointer-events-none animate-in fade-in slide-in-from-left-1 duration-150">
              {exportTooltip}
              <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-text-primary" />
            </div>
          )}
        </div>
        )}

        <div
          className="relative flex items-center justify-center w-full px-1.5 py-2 border-t border-border shrink-0"
          onMouseEnter={() => setHoveredId('__changelog__')}
          onMouseLeave={() => setHoveredId(null)}
        >
          <button
            type="button"
            onClick={() => setIsChangelogOpen(true)}
            aria-label={labels.changelog.tooltip(CURRENT_VERSION)}
            className="w-full min-h-[44px] py-1 rounded-lg flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer text-text-secondary hover:bg-primary-50 hover:text-primary-700 focus-visible:ring-2 focus-visible:ring-primary-700 focus:outline-none"
          >
            <div className="flex items-center gap-1">
              <Sparkles className="w-4 h-4 transition-colors shrink-0" />
              <span className="text-2xs font-semibold leading-none text-primary-700 bg-primary-50 border border-primary-100 px-1 py-0.5 rounded">
                {CURRENT_VERSION}
              </span>
            </div>
            <span className="text-[10px] font-medium leading-[1.15] text-center whitespace-nowrap">
              {labels.changelog.buttonLabel}
            </span>
          </button>

          {hoveredId === '__changelog__' && (
            <div className="absolute left-[76px] top-1/2 -translate-y-1/2 px-2.5 py-1.5 bg-text-primary text-surface text-xs font-medium rounded-md shadow-lg whitespace-nowrap z-50 pointer-events-none animate-in fade-in slide-in-from-left-1 duration-150">
              {labels.changelog.tooltip(CURRENT_VERSION)}
              <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-text-primary" />
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Bottom Tab Bar */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 h-14 pb-[env(safe-area-inset-bottom)] bg-[#FFFFFF] border-t border-[#E0E3EC] flex items-center justify-around z-40 px-2"
        aria-label="Mobile Navigation"
      >
        {pages.map(page => {
          const isActive =
            location.pathname === page.path ||
            (page.path === ROUTES.DASHBOARD &&
              (location.pathname === ROUTES.ROOT || location.pathname.startsWith(ROUTES.SUMMARY)));
          const displayLabel = getDisplayLabel(page.label, page.id);
          const fullPageName = getFullPageName(page.label, page.id);

          return (
            <button
              key={page.id}
              type="button"
              onClick={() => handleNavigate(page.path)}
              className={`flex flex-col items-center justify-center flex-1 py-1 transition-colors ${
                isActive ? 'text-[#0F0E9A] font-semibold' : 'text-[#5A6078] hover:bg-[#F3F3FB]'
              }`}
              aria-label={fullPageName}
              aria-current={isActive ? 'page' : undefined}
            >
              {renderIcon(page.icon, isActive)}
              <span className="text-[10px] mt-0.5 tracking-tight">{displayLabel}</span>
            </button>
          );
        })}
        {isMasterData ? (
          <MasterDataExportRailAction variant="mobile" />
        ) : (
        <button
          type="button"
          onClick={handleExportClick}
          className="flex flex-col items-center justify-center flex-1 py-1 transition-colors text-[#5A6078] hover:bg-[#F3F3FB]"
          aria-label={exportTooltip}
        >
          <FileDown className="w-[22px] h-[22px] shrink-0" />
          <span className="text-[10px] mt-0.5 tracking-tight">Export</span>
        </button>
        )}
        <button
          type="button"
          onClick={toggleFeedbackMode}
          aria-pressed={isFeedbackMode}
          aria-label={isFeedbackMode ? labels.feedback.toggleOnTooltip : labels.feedback.toggleOffTooltip}
          className={`flex flex-col items-center justify-center flex-1 py-1 transition-colors ${
            isFeedbackMode
              ? 'text-primary-700 font-semibold'
              : 'text-text-secondary hover:bg-primary-50 hover:text-primary-700'
          }`}
        >
          <div className="relative flex items-center justify-center">
            <MessageSquarePlus className="w-5 h-5 shrink-0" />
            {openFeedbackCount > 0 && (
              <span className="absolute -top-1 -right-2 min-w-[14px] h-3.5 px-1 rounded-full bg-primary-700 text-surface text-2xs font-semibold leading-none flex items-center justify-center">
                {openFeedbackCount}
              </span>
            )}
          </div>
          <span className="text-[10px] mt-0.5 tracking-tight whitespace-nowrap">
            {labels.feedback.railLabel}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setIsChangelogOpen(true)}
          className="flex flex-col items-center justify-center flex-1 py-1 transition-colors text-text-secondary hover:bg-primary-50 hover:text-primary-700"
          aria-label={labels.changelog.tooltip(CURRENT_VERSION)}
          title={labels.changelog.tooltip(CURRENT_VERSION)}
        >
          <div className="flex items-center gap-0.5">
            <Sparkles className="w-5 h-5 shrink-0" />
            <span className="text-2xs font-semibold leading-none text-primary-700">
              {CURRENT_VERSION}
            </span>
          </div>
          <span className="text-[10px] mt-0.5 tracking-tight whitespace-nowrap">
            {labels.changelog.buttonLabel}
          </span>
        </button>
      </nav>

      <ChangelogDrawer
        isOpen={isChangelogOpen}
        onClose={() => setIsChangelogOpen(false)}
      />

      <ConfirmDialog
        isOpen={isDiscardConfirmOpen}
        onClose={() => setIsDiscardConfirmOpen(false)}
        onConfirm={() => {
          setIsDiscardConfirmOpen(false);
          performLogout();
        }}
        title={labels.dialogs.discard.title}
        message={labels.dialogs.discard.body}
        confirmLabel={labels.dialogs.discard.confirm}
        cancelLabel={labels.dialogs.discard.cancel}
        isDestructive
      />
    </>
  );
};
