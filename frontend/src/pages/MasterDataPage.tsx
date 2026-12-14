import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Users, Scale, IndianRupee } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { CycleFrozenBanner } from '../components/layout/CycleFrozenBanner';
import { CatalogPlanningCard } from '../components/master-data/CatalogPlanningCard';
import { MasterDataSectionCard } from '../components/master-data/MasterDataSectionCard';
import { SpecialPacksCard } from '../components/data-review/SpecialPacksCard';
import { labels } from '../constants/labels';
import { useAuthStore } from '../store/authStore';
import {
  MASTER_DATA_SECTIONS,
  useMasterDataNavStore,
} from './masterData/sections';

export const MasterDataPage: React.FC = () => {
  const { user, layoutManifest } = useAuthStore();
  const roleTitle = layoutManifest?.roleTitle || user?.roleTitle || 'Demand Planner';

  const [collapsedMap, setCollapsedMap] = useState<Record<string, boolean>>({
    catalog: false,
    packs: false,
    customer: false,
    uom: false,
    list_price: false,
  });

  const toggleSectionCollapse = useCallback((id: string) => {
    setCollapsedMap((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const isScrollingFromClick = useRef(false);
  const clickTimerRef = useRef<number | null>(null);

  useEffect(() => {
    localStorage.setItem('unilever_last_page', '/master-data');
  }, []);

  useEffect(() => {
    const handleNavClick = () => {
      isScrollingFromClick.current = true;
      if (clickTimerRef.current) window.clearTimeout(clickTimerRef.current);
      clickTimerRef.current = window.setTimeout(() => {
        isScrollingFromClick.current = false;
      }, 750);
    };
    window.addEventListener('sop-master-data-nav-click', handleNavClick);
    return () => {
      window.removeEventListener('sop-master-data-nav-click', handleNavClick);
      if (clickTimerRef.current) window.clearTimeout(clickTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (hash && MASTER_DATA_SECTIONS.some((s) => s.id === hash)) {
      useMasterDataNavStore.getState().setActiveSectionId(hash);
      setTimeout(() => {
        document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (isScrollingFromClick.current) return;
        for (const entry of entries) {
          if (entry.isIntersecting) {
            useMasterDataNavStore.getState().setActiveSectionId(entry.target.id);
          }
        }
      },
      { rootMargin: '-80px 0px -60% 0px', threshold: 0.05 }
    );

    for (const sec of MASTER_DATA_SECTIONS) {
      const el = document.getElementById(sec.id);
      if (el) observer.observe(el);
    }

    return () => observer.disconnect();
  }, []);

  return (
    <AppShell roleTitle={roleTitle} userName={user?.name || 'Nishtha Agarwal'}>
      <div className="max-w-[1500px] mx-auto p-4 md:p-6 lg:p-8">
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

        <div id="catalog" className="scroll-mt-[72px]">
          <CatalogPlanningCard
            orderNumber={1}
            isCollapsed={collapsedMap.catalog}
            onToggleCollapse={() => toggleSectionCollapse('catalog')}
          />
        </div>

        <div id="packs" className="scroll-mt-[72px]">
          <SpecialPacksCard
            orderNumber={2}
            isCollapsed={collapsedMap.packs}
            onToggleCollapse={() => toggleSectionCollapse('packs')}
          />
        </div>

        <div id="customer" className="scroll-mt-[72px]">
          <MasterDataSectionCard
            tab="customer_planning"
            orderNumber={3}
            title={labels.masterData.sections.customer.label}
            subtitle={labels.masterData.sections.customer.subtitle}
            icon={Users}
            isCollapsed={collapsedMap.customer}
            onToggleCollapse={() => toggleSectionCollapse('customer')}
          />
        </div>

        <div id="uom" className="scroll-mt-[72px]">
          <MasterDataSectionCard
            tab="uom"
            orderNumber={4}
            title={labels.masterData.sections.uom.label}
            subtitle={labels.masterData.sections.uom.subtitle}
            icon={Scale}
            isCollapsed={collapsedMap.uom}
            onToggleCollapse={() => toggleSectionCollapse('uom')}
          />
        </div>

        <div id="list_price" className="scroll-mt-[72px]">
          <MasterDataSectionCard
            tab="list_price"
            orderNumber={5}
            title={labels.masterData.sections.listPrice.label}
            subtitle={labels.masterData.sections.listPrice.subtitle}
            icon={IndianRupee}
            isCollapsed={collapsedMap.list_price}
            onToggleCollapse={() => toggleSectionCollapse('list_price')}
          />
        </div>
      </div>
    </AppShell>
  );
};
