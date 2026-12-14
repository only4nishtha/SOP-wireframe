import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '../store/authStore';
import { useViewStore } from '../store/viewStore';
import { useFilterStore } from '../store/filterStore';
import { useScenarioStore } from '../store/scenarioStore';
import { useCycle } from '../hooks/useCycle';
import { metaService } from '../services/metaService';
import { buildExportContext, ExportContextBlock } from './exportContext';

export function useExportContext(compareACycle?: string): ExportContextBlock {
  const { user } = useAuthStore();
  const { productLevel, scope, apg, measure, timeGrain, salesBasis, packView, compare } = useViewStore();
  const { appliedFilters } = useFilterStore();
  const { activeScenario, isBaselineOnly, customMixIds } = useScenarioStore();
  const { cycle } = useCycle();
  const isBaseline = isBaselineOnly || !activeScenario || activeScenario.status === 'committed';
  const viewing = isBaseline
    ? customMixIds.length > 0
      ? `Baseline + ${customMixIds.length} ${customMixIds.length === 1 ? 'item' : 'items'}`
      : 'Baseline'
    : activeScenario.name;
  const hierarchyQuery = useQuery({
    queryKey: ['hierarchy'],
    queryFn: metaService.getHierarchy,
    staleTime: 1000 * 60 * 60,
  });

  return buildExportContext({
    productLevel,
    scope,
    apg,
    measure,
    timeGrain,
    salesBasis,
    packView,
    startDate: appliedFilters.startDate,
    endDate: appliedFilters.endDate,
    planningCycle: appliedFilters.planningCycle,
    cycleName: cycle?.cycleId,
    viewing,
    compare,
    compareACycle,
    hierarchyNodes: hierarchyQuery.data,
    userName: user?.name,
    userRole: user?.roleTitle,
  });
}
