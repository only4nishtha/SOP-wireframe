import React from 'react';
import { labels } from '../../constants/labels';
import {
  MASTER_DATA_SECTIONS,
  scrollToMasterDataSection,
  useMasterDataNavStore,
} from '../../pages/masterData/sections';

export const MasterDataNav: React.FC = () => {
  const activeSectionId = useMasterDataNavStore((s) => s.activeSectionId);

  return (
    <nav
      aria-label={labels.masterData.navAriaLabel}
      className="flex items-center justify-center"
    >
      {/* Below 768px: Jump to section select */}
      <div className="flex md:hidden items-center">
        <label htmlFor="master-data-jump-select" className="sr-only">
          {labels.masterData.jumpToSection}
        </label>
        <select
          id="master-data-jump-select"
          aria-label={labels.masterData.jumpToSection}
          value={activeSectionId}
          onChange={(e) => scrollToMasterDataSection(e.target.value)}
          className="bg-primary-900/90 text-white text-xs font-medium rounded-md px-2.5 py-1.5 border border-white/20 focus:outline-none focus:ring-1 focus:ring-white cursor-pointer"
        >
          {MASTER_DATA_SECTIONS.map((section) => (
            <option
              key={section.id}
              value={section.id}
              className="bg-primary-900 text-white"
            >
              {section.n}. {section.label}
            </option>
          ))}
        </select>
      </div>

      {/* 768px and up: Numbered Stepper */}
      <div className="hidden md:flex items-center gap-1.5 lg:gap-2">
        {MASTER_DATA_SECTIONS.map((section, idx) => {
          const isActive = activeSectionId === section.id;
          return (
            <React.Fragment key={section.id}>
              <button
                type="button"
                onClick={() => scrollToMasterDataSection(section.id)}
                aria-current={isActive ? 'true' : undefined}
                className={`group flex items-center gap-1.5 px-2 py-1 rounded transition-all cursor-pointer relative focus-visible:ring-2 focus-visible:ring-white focus:outline-none ${
                  isActive
                    ? 'text-white font-semibold'
                    : 'text-white/75 hover:text-white hover:bg-white/10'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold transition-all shrink-0 ${
                    isActive
                      ? 'bg-white text-primary-700 shadow-xs'
                      : 'bg-white/20 text-white group-hover:bg-white/30'
                  }`}
                >
                  {section.n}
                </span>
                <span className="text-xs whitespace-nowrap hidden min-[1200px]:inline">
                  {section.label}
                </span>
                <span className="text-xs whitespace-nowrap inline min-[1200px]:hidden">
                  {section.short}
                </span>
                {isActive && (
                  <span className="absolute bottom-0 left-2 right-2 h-0.5 bg-white rounded-full" />
                )}
              </button>
              {idx < MASTER_DATA_SECTIONS.length - 1 && (
                <span className="text-white/35 text-xs select-none px-0.5" aria-hidden="true">
                  ›
                </span>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </nav>
  );
};
