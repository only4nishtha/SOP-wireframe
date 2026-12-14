import { ClipboardList, Package, Users, Scale, IndianRupee, LucideIcon } from 'lucide-react';
import { create } from 'zustand';
import { labels } from '../../constants/labels';

export interface MasterDataSection {
  id: 'catalog' | 'packs' | 'customer' | 'uom' | 'list_price';
  n: number;
  label: string;
  short: string;
  icon: LucideIcon;
}

export const MASTER_DATA_SECTIONS: MasterDataSection[] = [
  {
    id: 'catalog',
    n: 1,
    label: labels.masterData.sections.catalog.label,
    short: labels.masterData.sections.catalog.short,
    icon: ClipboardList,
  },
  {
    id: 'packs',
    n: 2,
    label: labels.masterData.sections.packs.label,
    short: labels.masterData.sections.packs.short,
    icon: Package,
  },
  {
    id: 'customer',
    n: 3,
    label: labels.masterData.sections.customer.label,
    short: labels.masterData.sections.customer.short,
    icon: Users,
  },
  {
    id: 'uom',
    n: 4,
    label: labels.masterData.sections.uom.label,
    short: labels.masterData.sections.uom.short,
    icon: Scale,
  },
  {
    id: 'list_price',
    n: 5,
    label: labels.masterData.sections.listPrice.label,
    short: labels.masterData.sections.listPrice.short,
    icon: IndianRupee,
  },
];

interface MasterDataNavStore {
  activeSectionId: string;
  setActiveSectionId: (id: string) => void;
}

export const useMasterDataNavStore = create<MasterDataNavStore>((set) => ({
  activeSectionId:
    (typeof window !== 'undefined' && window.location.hash.slice(1)) || 'catalog',
  setActiveSectionId: (id) => set({ activeSectionId: id }),
}));

export const scrollToMasterDataSection = (sectionId: string) => {
  window.dispatchEvent(
    new CustomEvent('sop-master-data-nav-click', { detail: sectionId })
  );
  const el = document.getElementById(sectionId);
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  useMasterDataNavStore.getState().setActiveSectionId(sectionId);
  if (typeof window !== 'undefined') {
    window.history.replaceState(null, '', `#${sectionId}`);
  }
};
