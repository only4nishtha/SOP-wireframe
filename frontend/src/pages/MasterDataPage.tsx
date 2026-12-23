import React, { useEffect } from 'react';
import { Users, Scale, IndianRupee } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { CycleFrozenBanner } from '../components/layout/CycleFrozenBanner';
import { CatalogPlanningCard } from '../components/master-data/CatalogPlanningCard';
import { MasterDataSectionCard } from '../components/master-data/MasterDataSectionCard';
import { SpecialPacksCard } from '../components/data-review/SpecialPacksCard';
import { FeedbackAnchor } from '../components/feedback/FeedbackAnchor';
import { labels } from '../constants/labels';
import { useAuthStore } from '../store/authStore';
import { DEFAULT_MD_APPLIED_SESSION_KEY } from '../store/masterDataPresetStore';
import {
  useApplyMasterDataPreset,
  useMasterDataPresets,
} from '../hooks/useMasterDataPresets';
import {
  getMasterDataFiltersFromSearch,
  getMasterDataSectionFromSearch,
  useMasterDataNavStore,
} from './masterData/sections';

export const MasterDataPage: React.FC = () => {
  const { user, layoutManifest } = useAuthStore();
  const roleTitle = layoutManifest?.roleTitle || user?.roleTitle || 'Demand Planner';
  const activeSectionId = useMasterDataNavStore((s) => s.activeSectionId);
  const { presets, isLoading: isPresetsLoading } = useMasterDataPresets();
  const { applyPreset } = useApplyMasterDataPreset();

  useEffect(() => {
    localStorage.setItem('unilever_last_page', '/master-data');
  }, []);

  useEffect(() => {
    const syncFromUrl = () => {
      const store = useMasterDataNavStore.getState();
      store.setActiveSectionId(getMasterDataSectionFromSearch());
      const { categories, brands } = getMasterDataFiltersFromSearch();
      store.setHeaderFiltersFromUrl(categories, brands);
    };
    syncFromUrl();
    window.addEventListener('popstate', syncFromUrl);
    return () => window.removeEventListener('popstate', syncFromUrl);
  }, []);

  useEffect(() => {
    if (!user || isPresetsLoading) return;
    try {
      if (sessionStorage.getItem(DEFAULT_MD_APPLIED_SESSION_KEY)) return;
      sessionStorage.setItem(DEFAULT_MD_APPLIED_SESSION_KEY, '1');
      const { categories, brands } = getMasterDataFiltersFromSearch();
      if (categories.length > 0 || brands.length > 0) return;
      const defaultPreset = presets.find((p) => p.isDefault);
      if (defaultPreset) {
        applyPreset(defaultPreset, {
          toastMessage: labels.masterData.presets.toastDefaultApplied(defaultPreset.name),
        });
      }
    } catch {}
  }, [user, isPresetsLoading, presets, applyPreset]);

  return (
    <AppShell roleTitle={roleTitle} userName={user?.name || 'Nishtha Agarwal'}>
      <div className="max-w-[var(--page-max-width)] mx-auto p-4 md:p-6 lg:p-8 min-w-0">
        <CycleFrozenBanner className="mb-4" />

        <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs text-text-secondary mb-1">
              <span>{labels.masterData.breadcrumbGroup}</span>
              <span>/</span>
              <span className="text-text-primary font-medium">
                {labels.masterData.breadcrumbPage}
              </span>
            </div>
            <h1 className="text-2xl font-bold text-text-primary tracking-tight">
              {labels.masterData.fullTitle}
            </h1>
            <p className="text-xs text-text-secondary mt-0.5">
              {labels.masterData.subtitle}
            </p>
          </div>
        </div>

        {activeSectionId === 'catalog' && (
          <FeedbackAnchor
            page={labels.feedback.pages.masterData}
            section={labels.feedback.sections.catalog}
            inline
          >
            <CatalogPlanningCard />
          </FeedbackAnchor>
        )}

        {activeSectionId === 'packs' && (
          <FeedbackAnchor
            page={labels.feedback.pages.masterData}
            section={labels.feedback.sections.packs}
            inline
          >
            <SpecialPacksCard standalone />
          </FeedbackAnchor>
        )}

        {activeSectionId === 'customer' && (
          <FeedbackAnchor
            page={labels.feedback.pages.masterData}
            section={labels.feedback.sections.customer}
            inline
          >
            <MasterDataSectionCard
              tab="customer_planning"
              title={labels.masterData.sections.customer.label}
              subtitle={labels.masterData.sections.customer.subtitle}
              icon={Users}
            />
          </FeedbackAnchor>
        )}

        {activeSectionId === 'uom' && (
          <FeedbackAnchor
            page={labels.feedback.pages.masterData}
            section={labels.feedback.sections.uom}
            inline
          >
            <MasterDataSectionCard
              tab="uom"
              title={labels.masterData.sections.uom.label}
              subtitle={labels.masterData.sections.uom.subtitle}
              icon={Scale}
            />
          </FeedbackAnchor>
        )}

        {activeSectionId === 'list_price' && (
          <FeedbackAnchor
            page={labels.feedback.pages.masterData}
            section={labels.feedback.sections.listPrice}
            inline
          >
            <MasterDataSectionCard
              tab="list_price"
              title={labels.masterData.sections.listPrice.label}
              subtitle={labels.masterData.sections.listPrice.subtitle}
              icon={IndianRupee}
            />
          </FeedbackAnchor>
        )}
      </div>
    </AppShell>
  );
};
