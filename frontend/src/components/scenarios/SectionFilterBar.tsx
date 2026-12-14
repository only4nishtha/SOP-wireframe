import React from 'react';
import { Search } from 'lucide-react';
import { SingleFilterSelect } from '../filters/FilterSelect';

export interface ScenarioFilters {
  search: string;
  status: string;
}

export const DEFAULT_SCENARIO_FILTERS: ScenarioFilters = {
  search: '',
  status: 'all',
};

interface SectionFilterBarProps {
  filters: ScenarioFilters;
  onChange: (next: ScenarioFilters) => void;
  statusOptions: Array<{ value: string; label: string }>;
  placeholder?: string;
}

export const SectionFilterBar: React.FC<SectionFilterBarProps> = ({
  filters,
  onChange,
  statusOptions,
  placeholder = 'Search scenarios…',
}) => {
  return (
    <div className="flex items-center gap-2">
      <div className="relative flex-1 min-w-0">
        <Search className="w-3.5 h-3.5 text-text-secondary absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={filters.search}
          onChange={(e) => onChange({ ...filters, search: e.target.value })}
          placeholder={placeholder}
          className="w-full h-8 pl-8 pr-2.5 text-xs bg-surface border border-border rounded-card focus:outline-none focus:border-primary-700"
        />
      </div>
      <div className="w-36 shrink-0">
        <SingleFilterSelect
          label=""
          labelClassName="sr-only"
          options={statusOptions}
          value={filters.status}
          onChange={(status) => onChange({ ...filters, status })}
        />
      </div>
    </div>
  );
};
