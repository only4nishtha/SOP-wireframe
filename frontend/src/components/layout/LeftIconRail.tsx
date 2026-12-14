import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Database, Lock, ShieldCheck, FileDown, Layers } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { useViewStore } from '../../store/viewStore';
import { useTableStore } from '../../store/tableStore';
import { useUiStore } from '../../store/uiStore';
import { labels } from '../../constants/labels';
import { ROUTES } from '../../constants/routes';
import { ConfirmDialog } from './ConfirmDialog';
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
  scrollToMasterDataSection,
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

  const renderIcon = (iconName: string, isActive: boolean) => {
    const iconClass = `w-[22px] h-[22px] transition-colors shrink-0 ${
      isActive ? 'text-[#0F0E9A]' : 'text-[#5A6078]'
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
        <div className="flex-1 overflow-y-auto flex flex-col items-center gap-3 w-full py-2 no-scrollbar">
          {pages.map(page => {
            const isActive =
              location.pathname.startsWith(page.path) ||
              (page.path === ROUTES.DASHBOARD &&
                (location.pathname === ROUTES.ROOT || location.pathname.startsWith(ROUTES.SUMMARY)));
            const displayLabel = getDisplayLabel(page.label, page.id);
            const fullPageName = getFullPageName(page.label, page.id);

            return (
              <React.Fragment key={page.id}>
                <div
                  className="relative flex items-center justify-center w-full px-1.5"
                  onMouseEnter={() => setHoveredId(page.id)}
                  onMouseLeave={() => setHoveredId(null)}
                >
                  <button
                    type="button"
                    onClick={() => handleNavigate(page.path)}
                    className={`w-full min-h-[60px] py-1 rounded-lg flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer relative focus-visible:ring-2 focus-visible:ring-[#0F0E9A] focus:outline-none ${
                      isActive
                        ? 'bg-[#F3F3FB] text-[#0F0E9A]'
                        : 'text-[#5A6078] hover:bg-[#F3F3FB]'
                    }`}
                    aria-label={fullPageName}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    {/* Left active indicator bar: 3px primary */}
                    {isActive && (
                      <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-6 bg-[#0F0E9A] rounded-r" />
                    )}
                    {renderIcon(page.icon, isActive)}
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
                    <div className="absolute left-[76px] top-1/2 -translate-y-1/2 px-2.5 py-1.5 bg-gray-900 text-white text-xs font-medium rounded-md shadow-lg whitespace-nowrap z-50 pointer-events-none animate-in fade-in slide-in-from-left-1 duration-150">
                      {fullPageName}
                      {/* Tooltip arrow */}
                      <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-gray-900" />
                    </div>
                  )}
                </div>

                {/* Nested 6 sections on /data-review under Data review item */}
                {page.id === 'data-review' && isDataReview && (
                  <div className="w-full flex flex-col items-center">
                    {/* Thin divider above */}
                    <div className="w-8 h-px bg-[#E0E3EC] my-1" />

                    {/* 6 sections */}
                    <div className="w-full flex flex-col items-center gap-1">
                      {SECTIONS.map((section) => {
                        const isSectionActive = activeSectionId === section.id;
                        const secStatus = statuses[section.id] || { status: 'not_started', detail: '' };
                        const SectionIcon = section.icon;
                        const isLocked = section.id === 'signoff' && secStatus.isLocked;

                        return (
                          <div
                            key={section.id}
                            className="relative flex items-center justify-center w-full px-1.5"
                            onMouseEnter={() => setHoveredSectionId(section.id)}
                            onMouseLeave={() => setHoveredSectionId(null)}
                          >
                            <button
                              type="button"
                              onClick={() => scrollToSection(section.id)}
                              aria-label={`${section.n}. ${section.label}`}
                              aria-current={isSectionActive ? 'true' : undefined}
                              className={`w-full h-[48px] py-1 rounded-lg flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer relative focus-visible:ring-2 focus-visible:ring-[#0F0E9A] focus:outline-none ${
                                isSectionActive
                                  ? 'bg-[#F3F3FB] text-[#0F0E9A]'
                                  : 'text-[#5A6078] hover:bg-[#F3F3FB] hover:text-[#0F0E9A]'
                              }`}
                            >
                              {/* Left active indicator bar: same highlight style as rail's active item */}
                              {isSectionActive && (
                                <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 bg-[#0F0E9A] rounded-r" />
                              )}

                              {/* Icon with small status dot */}
                              <div className="relative flex items-center justify-center">
                                <SectionIcon
                                  className={`w-4 h-4 transition-colors shrink-0 ${
                                    isSectionActive ? 'text-[#0F0E9A]' : 'text-[#5A6078]'
                                  }`}
                                />
                                <span
                                  className={`absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full ring-1 ring-white ${statusDotColor(
                                    secStatus.status
                                  )}`}
                                  title={secStatus.detail}
                                />
                              </div>

                              {/* 10.5px short label, 2 lines max, no ellipsis */}
                              <span
                                className="text-[10.5px] font-medium leading-[1.1] text-center px-0.5 w-full [overflow-wrap:normal] hyphens-none"
                                style={{
                                  fontSize: '10.5px',
                                  fontWeight: 500,
                                  lineHeight: 1.1,
                                  textAlign: 'center',
                                  display: '-webkit-box',
                                  WebkitLineClamp: 2,
                                  WebkitBoxOrient: 'vertical',
                                  overflow: 'hidden',
                                  textOverflow: 'clip',
                                }}
                              >
                                {section.short}
                              </span>
                            </button>

                            {/* Tooltip on hover */}
                            {hoveredSectionId === section.id && (
                              <div className="absolute left-[76px] top-1/2 -translate-y-1/2 px-2.5 py-1.5 bg-gray-900 text-white text-xs font-medium rounded-md shadow-lg whitespace-nowrap z-50 pointer-events-none animate-in fade-in slide-in-from-left-1 duration-150">
                                <div className="flex items-center gap-1.5">
                                  <span>
                                    {section.n}. {section.label}
                                  </span>
                                  {isLocked && <Lock className="w-3 h-3 text-amber-300" />}
                                </div>
                                <div className="text-[11px] text-gray-300 font-normal">
                                  {isLocked ? 'Complete sections 1-5 first' : secStatus.detail}
                                </div>
                                <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-gray-900" />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Nested 2 sections on /master-data under Master data item */}
                {page.id === 'master-data' && isMasterData && (
                  <div className="w-full flex flex-col items-center">
                    <div className="w-8 h-px bg-border my-1" />
                    <div className="w-full flex flex-col items-center gap-1">
                      {MASTER_DATA_SECTIONS.map((section) => {
                        const isSectionActive = activeMasterDataSectionId === section.id;
                        const SectionIcon = section.icon;

                        return (
                          <div
                            key={section.id}
                            className="relative flex items-center justify-center w-full px-1.5"
                            onMouseEnter={() => setHoveredSectionId(section.id)}
                            onMouseLeave={() => setHoveredSectionId(null)}
                          >
                            <button
                              type="button"
                              onClick={() => scrollToMasterDataSection(section.id)}
                              aria-label={`${section.n}. ${section.label}`}
                              aria-current={isSectionActive ? 'true' : undefined}
                              className={`w-full h-[48px] py-1 rounded-lg flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer relative focus-visible:ring-2 focus-visible:ring-primary-700 focus:outline-none ${
                                isSectionActive
                                  ? 'bg-primary-50 text-primary-700'
                                  : 'text-text-secondary hover:bg-primary-50 hover:text-primary-700'
                              }`}
                            >
                              {isSectionActive && (
                                <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 bg-primary-700 rounded-r" />
                              )}
                              <SectionIcon
                                className={`w-4 h-4 transition-colors shrink-0 ${
                                  isSectionActive ? 'text-primary-700' : 'text-text-secondary'
                                }`}
                              />
                              <span
                                className="text-[10.5px] font-medium leading-[1.1] text-center px-0.5 w-full [overflow-wrap:normal] hyphens-none"
                                style={{
                                  fontSize: '10.5px',
                                  fontWeight: 500,
                                  lineHeight: 1.1,
                                  textAlign: 'center',
                                }}
                              >
                                {section.short}
                              </span>
                            </button>

                            {hoveredSectionId === section.id && (
                              <div className="absolute left-[76px] top-1/2 -translate-y-1/2 px-2.5 py-1.5 bg-text-primary text-white text-xs font-medium rounded-md shadow-lg whitespace-nowrap z-50 pointer-events-none">
                                {section.n}. {section.label}
                                <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-text-primary" />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* Pinned bottom Export action */}
        <div
          className="relative flex items-center justify-center w-full px-1.5 py-2 border-t border-[#E0E3EC] shrink-0"
          onMouseEnter={() => setHoveredId('__export__')}
          onMouseLeave={() => setHoveredId(null)}
        >
          <button
            type="button"
            onClick={handleExportClick}
            aria-label={exportTooltip}
            className="w-full min-h-[56px] py-1 rounded-lg flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer text-[#5A6078] hover:bg-[#F3F3FB] hover:text-[#0F0E9A] focus-visible:ring-2 focus-visible:ring-[#0F0E9A] focus:outline-none"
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
            <div className="absolute left-[76px] top-1/2 -translate-y-1/2 px-2.5 py-1.5 bg-gray-900 text-white text-xs font-medium rounded-md shadow-lg whitespace-nowrap z-50 pointer-events-none animate-in fade-in slide-in-from-left-1 duration-150">
              {exportTooltip}
              <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-gray-900" />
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
        <button
          type="button"
          onClick={handleExportClick}
          className="flex flex-col items-center justify-center flex-1 py-1 transition-colors text-[#5A6078] hover:bg-[#F3F3FB]"
          aria-label={exportTooltip}
        >
          <FileDown className="w-[22px] h-[22px] shrink-0" />
          <span className="text-[10px] mt-0.5 tracking-tight">Export</span>
        </button>
      </nav>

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
