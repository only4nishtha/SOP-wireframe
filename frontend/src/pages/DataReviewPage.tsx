import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AppShell } from '../components/layout/AppShell';
import { CycleFrozenBanner } from '../components/layout/CycleFrozenBanner';
import { PipelineStepperCard } from '../components/data-review/PipelineStepperCard';
import { HistoryTableCard } from '../components/data-review/HistoryTableCard';
import { DataReviewCard } from '../components/data-review/DataReviewCard';
import { DataValidationCard } from '../components/data-review/DataValidationCard';
import { InnovationCard } from '../components/data-review/InnovationCard';
import { SpecialPacksCard } from '../components/data-review/SpecialPacksCard';
import { SignoffCard } from '../components/data-review/SignoffCard';
import { FeedbackAnchor } from '../components/feedback/FeedbackAnchor';
import { SECTIONS, useDataReviewNavStore } from './dataReview/sections';
import { FEED_TARGETS, OPEN_FEED_EVENT, openFeed } from '../constants/feedConfig';
import { DataReviewFeed } from '../types';

import {
  useDataReviewPipeline,
  useDataReviewHistory,
  useDataReviewReadiness,
} from '../hooks/useDataReview';
import { useSnapshots } from '../hooks/useCycle';
import { useAuthStore } from '../store/authStore';
import { labels } from '../constants/labels';

export const DataReviewPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, layoutManifest } = useAuthStore();
  const roleTitle = layoutManifest?.roleTitle || user?.roleTitle || 'Demand Planner';
  const { data: snapshots = [] } = useSnapshots();
  const liveCycleLabel = snapshots.find((s) => !s.frozen)?.label || labels.snapshot.currentName;
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);

  // Lifted DataReviewCard view state so pipeline checkpoints & calendar feeds can navigate directly
  const [reviewMainTab, setReviewMainTab] = useState<'master' | 'transactional'>('master');
  const [reviewMasterSubTab, setReviewMasterSubTab] = useState<'product' | 'customer'>('product');
  const [reviewTxChartType, setReviewTxChartType] = useState<'bar' | 'line'>('bar');
  const [reviewTxGroupBy, setReviewTxGroupBy] = useState<'category' | 'sop' | 'brand' | 'units'>('category');
  const [isReviewFullscreen, setIsReviewFullscreen] = useState(false);
  const [isReviewHighlighted, setIsReviewHighlighted] = useState(false);
  const highlightTimerRef = useRef<number | null>(null);
  const [scrollToReviewTrigger, setScrollToReviewTrigger] = useState(0);

  // Track collapsed states for each section
  const [collapsedMap, setCollapsedMap] = useState<Record<string, boolean>>({
    pipeline: false,
    review: false,
    validation: false,
    innovation: false,
    packs: false,
    signoff: false,
  });

  const toggleSectionCollapse = useCallback((id: string) => {
    setCollapsedMap((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const applyFeedDeepLink = useCallback((feedId: string) => {
    const target = FEED_TARGETS[feedId];
    const section = target?.section || 'review';

    setCollapsedMap((prev) => (prev[section] ? { ...prev, [section]: false } : prev));
    useDataReviewNavStore.getState().setActiveSectionId(section);

    if (target) {
      setReviewMainTab(target.tab);
      if (target.tab === 'master' && target.sub) {
        setReviewMasterSubTab(target.sub);
      }
      setIsReviewFullscreen(true);
    }

    setScrollToReviewTrigger((c) => c + 1);

    const url = new URL(window.location.href);
    if (url.searchParams.has('feed')) {
      url.searchParams.delete('feed');
      const cleanUrl = `${url.pathname}${url.search}${url.hash || `#${section}`}`;
      window.history.replaceState(null, '', cleanUrl);
    }
  }, []);

  const handleCheckpointClick = useCallback((feed: DataReviewFeed) => {
    openFeed(feed.id, navigate);
  }, [navigate]);

  useEffect(() => {
    const feedParam = new URLSearchParams(location.search).get('feed');
    if (feedParam) {
      applyFeedDeepLink(feedParam);
    }
  }, [location.search, applyFeedDeepLink]);

  useEffect(() => {
    const handleOpenFeed = (e: Event) => {
      const feedId = (e as CustomEvent<string>).detail;
      if (feedId) {
        applyFeedDeepLink(feedId);
      }
    };
    window.addEventListener(OPEN_FEED_EVENT, handleOpenFeed);
    return () => window.removeEventListener(OPEN_FEED_EVENT, handleOpenFeed);
  }, [applyFeedDeepLink]);

  useEffect(() => {
    if (scrollToReviewTrigger === 0) return;

    const rafId = requestAnimationFrame(() => {
      const el = document.getElementById('review');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      setIsReviewHighlighted(true);
      if (highlightTimerRef.current) {
        window.clearTimeout(highlightTimerRef.current);
      }
      highlightTimerRef.current = window.setTimeout(() => {
        setIsReviewHighlighted(false);
      }, 1000);
    });

    return () => cancelAnimationFrame(rafId);
  }, [scrollToReviewTrigger]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  // Listen for nav button clicks to auto-expand collapsed target section
  useEffect(() => {
    const handleNavClick = (e: Event) => {
      const customEvent = e as CustomEvent<string>;
      const targetId = customEvent.detail;
      if (targetId) {
        setCollapsedMap((prev) => {
          if (prev[targetId]) {
            return { ...prev, [targetId]: false };
          }
          return prev;
        });
      }
    };

    window.addEventListener('sop-data-review-nav-click', handleNavClick);
    return () => {
      window.removeEventListener('sop-data-review-nav-click', handleNavClick);
    };
  }, []);

  // Opening with a hash scrolls to that section and expands it if collapsed
  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (hash && SECTIONS.some((s) => s.id === hash)) {
      setCollapsedMap((prev) => ({ ...prev, [hash]: false }));
      useDataReviewNavStore.getState().setActiveSectionId(hash);
      const timer = setTimeout(() => {
        const el = document.getElementById(hash);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 150);
      return () => clearTimeout(timer);
    }
  }, []);

  // IntersectionObserver scroll-spy to set active section for both navs and update URL hash
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visibleEntries = entries.filter((entry) => entry.isIntersecting);
        if (visibleEntries.length > 0) {
          visibleEntries.sort(
            (a, b) => Math.abs(a.boundingClientRect.top) - Math.abs(b.boundingClientRect.top)
          );
          const activeId = visibleEntries[0].target.id;
          if (SECTIONS.some((s) => s.id === activeId)) {
            useDataReviewNavStore.getState().setActiveSectionId(activeId);
            if (!new URLSearchParams(window.location.search).has('feed')) {
              window.history.replaceState(null, '', `${window.location.search}#${activeId}`);
            }
          }
        }
      },
      {
        rootMargin: '-80px 0px -40% 0px',
        threshold: [0, 0.2, 0.5],
      }
    );

    SECTIONS.forEach((section) => {
      const el = document.getElementById(section.id);
      if (el) observer.observe(el);
    });

    return () => {
      observer.disconnect();
    };
  }, []);

  // Persist current page as last used
  useEffect(() => {
    localStorage.setItem('unilever_last_page', '/data-review');
  }, []);

  const { data: pipeline = [], isLoading: isPipelineLoading } = useDataReviewPipeline();
  const { data: history = [], isLoading: isHistoryLoading } = useDataReviewHistory();
  const { data: readiness, isLoading: isReadinessLoading } = useDataReviewReadiness();

  const renderSection = (id: string, index: number) => {
    switch (id) {
      case 'pipeline':
        return (
          <div key="pipeline" id="pipeline" className="scroll-mt-[72px]">
            {/* Section 1: Integration pipeline & schedule */}
            <FeedbackAnchor
              page={labels.feedback.pages.dataReview}
              section={labels.feedback.sections.pipeline}
              inline
            >
              <PipelineStepperCard
                feeds={pipeline}
                history={history}
                isLoading={isPipelineLoading}
                orderNumber={index}
                isHistoryOpen={isHistoryOpen}
                onToggleHistory={() => setIsHistoryOpen((prev) => !prev)}
                isCollapsed={collapsedMap['pipeline']}
                onToggleCollapse={() => toggleSectionCollapse('pipeline')}
                onCheckpointClick={handleCheckpointClick}
              />
            </FeedbackAnchor>

            {/* Section 1 sub-panel: Integration status & history */}
            <div
              className={`overflow-hidden transition-all duration-300 ease-in-out ${isHistoryOpen
                ? 'max-h-[2000px] opacity-100 mb-5'
                : 'max-h-0 opacity-0 mb-0 pointer-events-none'
                }`}
              aria-hidden={!isHistoryOpen}
            >
              <HistoryTableCard
                history={history}
                isLoading={isHistoryLoading}
                isExpanded={isHistoryOpen}
                onToggleExpand={() => setIsHistoryOpen((prev) => !prev)}
              />
            </div>
          </div>
        );
      case 'review':
        return (
          <div
            key="review"
            id="review"
            className={`scroll-mt-[84px] rounded-xl transition-all duration-500 ${isReviewHighlighted ? 'ring-2 ring-primary-500 ring-offset-2' : ''
              }`}
          >
            <FeedbackAnchor
              page={labels.feedback.pages.dataReview}
              section={labels.feedback.sections.review}
              inline
            >
              <DataReviewCard
                orderNumber={index}
                isCollapsed={collapsedMap['review']}
                onToggleCollapse={() => toggleSectionCollapse('review')}
                mainTab={reviewMainTab}
                onMainTabChange={setReviewMainTab}
                masterSubTab={reviewMasterSubTab}
                onMasterSubTabChange={setReviewMasterSubTab}
                txChartType={reviewTxChartType}
                onTxChartTypeChange={setReviewTxChartType}
                txGroupBy={reviewTxGroupBy}
                onTxGroupByChange={setReviewTxGroupBy}
                isFullscreen={isReviewFullscreen}
                onFullscreenChange={setIsReviewFullscreen}
              />
            </FeedbackAnchor>
          </div>
        );
      case 'validation':
        return (
          <div key="validation" id="validation" className="scroll-mt-[72px]">
            <FeedbackAnchor
              page={labels.feedback.pages.dataReview}
              section={labels.feedback.sections.validation}
              inline
            >
              <DataValidationCard
                orderNumber={index}
                isCollapsed={collapsedMap['validation']}
                onToggleCollapse={() => toggleSectionCollapse('validation')}
              />
            </FeedbackAnchor>
          </div>
        );
      case 'innovation':
        return (
          <div key="innovation" id="innovation" className="scroll-mt-[72px]">
            <FeedbackAnchor
              page={labels.feedback.pages.dataReview}
              section={labels.feedback.sections.innovation}
              inline
            >
              <InnovationCard
                orderNumber={index}
                isCollapsed={collapsedMap['innovation']}
                onToggleCollapse={() => toggleSectionCollapse('innovation')}
              />
            </FeedbackAnchor>
          </div>
        );
      case 'packs':
        return (
          <div key="packs" id="packs" className="scroll-mt-[72px]">
            <FeedbackAnchor
              page={labels.feedback.pages.dataReview}
              section={labels.feedback.sections.packs}
              inline
            >
              <SpecialPacksCard
                orderNumber={index}
                isCollapsed={collapsedMap['packs']}
                onToggleCollapse={() => toggleSectionCollapse('packs')}
              />
            </FeedbackAnchor>
          </div>
        );
      case 'signoff':
        return (
          <div key="signoff" id="signoff" className="scroll-mt-[72px]">
            <FeedbackAnchor
              page={labels.feedback.pages.dataReview}
              section={labels.feedback.sections.signoff}
              inline
            >
              <SignoffCard
                orderNumber={index}
                readiness={readiness}
                isLoading={isReadinessLoading}
                isCollapsed={collapsedMap['signoff']}
                onToggleCollapse={() => toggleSectionCollapse('signoff')}
              />
            </FeedbackAnchor>
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <AppShell roleTitle={roleTitle} userName={user?.name || 'Nishtha Agarwal'}>
      <div className="max-w-[1500px] mx-auto p-4 md:p-6 lg:p-8">
        <CycleFrozenBanner className="mb-4" />
        {/* Page Title & Breadcrumb */}
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs text-gray-500 mb-1">
              <span>S&OP Planning Cycle</span>
              <span>/</span>
              <span className="text-gray-900 font-medium">Data Readiness</span>
            </div>
            <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
              Data Review & Ingestion
            </h1>
            <p className="text-xs text-gray-500 mt-0.5">
              Verify feed ingestion pipelines, data quality checks, and sign off readiness for the cycle
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-primary-50 text-primary-800 border border-primary-200">
              <span className="w-2 h-2 rounded-full bg-primary-600 animate-pulse" />
              Cycle: {liveCycleLabel}
            </span>
          </div>
        </div>

        {/* Dynamically rendered 6 sections */}
        {SECTIONS.map((section) => renderSection(section.id, section.n))}
      </div>
    </AppShell>
  );
};
