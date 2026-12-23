export type ChangelogTag = 'Added' | 'Changed';

export interface ChangelogItem {
  tag: ChangelogTag;
  text: string;
}

export interface ChangelogVersion {
  version: string;
  name: string;
  date: string;
  items: ChangelogItem[];
}

/** Newest first. */
export const CHANGELOG_VERSIONS: readonly ChangelogVersion[] = [
  {
    version: 'V4',
    name: 'Entry & composition',
    date: '23 Dec 2026',
    items: [
      {
        tag: 'Changed',
        text: 'One create form: choose Risk or Opportunity first, likelihood for both, apply to forecast or keep open',
      },
      {
        tag: 'Added',
        text: 'Risk/opportunity type and likelihood editable per row, shown in green/red',
      },
      {
        tag: 'Added',
        text: 'Forecast composition grid in the entry panel',
      },
      {
        tag: 'Added',
        text: 'Live draft preview on charts and KPIs',
      },
      {
        tag: 'Added',
        text: 'Bulk upload from Excel',
      },
      {
        tag: 'Added',
        text: 'Amber/red highlight for changes above 10% / 15%',
      },
      {
        tag: 'Changed',
        text: 'Simpler entry maths with three modes that keep your values when switching views',
      },
      {
        tag: 'Changed',
        text: 'Edit reopens the last saved values',
      },
    ],
  },
  {
    version: 'V3',
    name: 'Compare & scenarios',
    date: '21 Dec 2026',
    items: [
      {
        tag: 'Changed',
        text: 'Compare redesigned, with more options (System forecast, Actuals, Forecast shifted, Plan target)',
      },
      {
        tag: 'Added',
        text: 'Convert an Assumption (R/O) to an adjustment',
      },
      {
        tag: 'Changed',
        text: 'Simpler Scenarios drawer',
      },
    ],
  },
  {
    version: 'V2',
    name: 'Demand review',
    date: '18 Dec 2026',
    items: [
      {
        tag: 'Changed',
        text: 'Summary KPI cards, with clear comparison benchmarks',
      },
      {
        tag: 'Added',
        text: 'Forecast health (accuracy, bias, actuals vs forecast)',
      },
      {
        tag: 'Changed',
        text: 'Forecast bridge with layers, drivers, FY/YTD/YTG',
      },
      {
        tag: 'Added',
        text: 'Forecast build-up by layer, with Composition in Compare',
      },
      {
        tag: 'Added',
        text: 'Layer rows in the planning table',
      },
      {
        tag: 'Added',
        text: 'Promo, ABCD segment and Scope filters',
      },
      {
        tag: 'Added',
        text: 'Chart switcher in fullscreen',
      },
      {
        tag: 'Changed',
        text: 'Simpler activity/adjustment creation',
      },
    ],
  },
  {
    version: 'V1',
    name: 'Baseline wireframe',
    date: '01 Dec 2026',
    items: [
      {
        tag: 'Added',
        text: 'First shared version',
      },
    ],
  },
];

export const CURRENT_VERSION = CHANGELOG_VERSIONS[0].version;
