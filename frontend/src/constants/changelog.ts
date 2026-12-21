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
