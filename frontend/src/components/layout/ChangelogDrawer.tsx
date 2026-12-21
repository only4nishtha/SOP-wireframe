import React from 'react';
import { Drawer } from './Drawer';
import { CHANGELOG_VERSIONS, ChangelogTag, CURRENT_VERSION } from '../../constants/changelog';
import { labels } from '../../constants/labels';

interface ChangelogDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

const tagClassName: Record<ChangelogTag, string> = {
  Added: 'bg-positive-bg text-positive',
  Changed: 'bg-primary-50 text-primary-700',
};

export const ChangelogDrawer: React.FC<ChangelogDrawerProps> = ({ isOpen, onClose }) => {
  const { changelog: l } = labels;

  return (
    <Drawer isOpen={isOpen} onClose={onClose} title={l.drawerTitle}>
      <div className="space-y-4">
        {CHANGELOG_VERSIONS.map((entry) => {
          const isCurrent = entry.version === CURRENT_VERSION;
          return (
            <section
              key={entry.version}
              className={`rounded-card border p-4 space-y-3 ${
                isCurrent ? 'border-primary-100 bg-primary-50/40' : 'border-border bg-surface'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${
                      isCurrent
                        ? 'bg-primary-700 text-surface border-primary-700'
                        : 'bg-bg-page text-text-secondary border-border'
                    }`}
                  >
                    {entry.version}
                  </span>
                  <h3 className="text-sm font-semibold text-text-primary truncate">{entry.name}</h3>
                  {isCurrent && (
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-2xs font-medium bg-primary-100 text-primary-700">
                      {l.currentBadge}
                    </span>
                  )}
                </div>
                <span className="text-xs text-text-secondary whitespace-nowrap">{entry.date}</span>
              </div>

              <ul className="space-y-2">
                {entry.items.map((item, idx) => (
                  <li key={`${entry.version}-${idx}`} className="flex items-start gap-2.5 text-sm leading-snug">
                    <span
                      className={`shrink-0 mt-0.5 inline-flex items-center px-1.5 py-0.5 rounded text-2xs font-semibold ${tagClassName[item.tag]}`}
                    >
                      {l.tags[item.tag]}
                    </span>
                    <span className="text-text-primary min-w-0">{item.text}</span>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </Drawer>
  );
};
