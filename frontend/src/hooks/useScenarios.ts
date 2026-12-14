import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { scenarioService } from '../services/scenarioService';
import { useScenarioStore } from '../store/scenarioStore';
import { CreateScenarioDto, Scenario, UpdateScenarioDto } from '../types';

const SUMMARY_KEYS = ['kpis', 'forecast-line', 'forecast-lines', 'stacked-bar', 'waterfall', 'buildup', 'treemap', 'table'];

function dedupeById(list: Scenario[]): Scenario[] {
  const seen = new Set<string>();
  return list.filter((s) => {
    if (seen.has(s.id)) return false;
    seen.add(s.id);
    return true;
  });
}

export function useScenarios() {
  const queryClient = useQueryClient();
  const { setScenarios, setActiveScenario, setBaselineOnly, activeScenario, isBaselineOnly } = useScenarioStore();

  const invalidateSummary = () => {
    for (const key of SUMMARY_KEYS) {
      queryClient.invalidateQueries({ queryKey: [key] });
    }
  };

  const query = useQuery({
    queryKey: ['scenarios'],
    queryFn: async () => {
      const data = dedupeById(await scenarioService.list());
      setScenarios(data);
      const current = useScenarioStore.getState();
      if (!current.isBaselineOnly && current.activeScenario) {
        const refreshed = data.find((s) => s.id === current.activeScenario?.id);
        if (!refreshed || refreshed.status === 'committed') {
          setBaselineOnly();
        } else {
          setActiveScenario(refreshed);
        }
      }
      return data;
    },
  });

  const createMutation = useMutation({
    mutationFn: (dto: CreateScenarioDto) => scenarioService.create(dto),
    onSuccess: (newScenario: Scenario) => {
      queryClient.setQueryData<Scenario[]>(['scenarios'], (old = []) => {
        const base =
          newScenario.status === 'committed'
            ? old.map((s) => (s.status === 'committed' ? { ...s, status: 'saved' as const } : s))
            : old;
        const next = dedupeById([newScenario, ...base]);
        setScenarios(next);
        return next;
      });
      if (newScenario.status === 'committed') {
        setBaselineOnly();
      } else {
        setActiveScenario(newScenario);
      }
      queryClient.invalidateQueries({ queryKey: ['scenarios'] });
      invalidateSummary();
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: UpdateScenarioDto }) => scenarioService.update(id, dto),
    onSuccess: (updated: Scenario) => {
      queryClient.setQueryData<Scenario[]>(['scenarios'], (old = []) => {
        const next = dedupeById(old.map((s) => (s.id === updated.id ? updated : s)));
        setScenarios(next);
        return next;
      });
      if (useScenarioStore.getState().activeScenario?.id === updated.id) {
        if (updated.status === 'committed') {
          setBaselineOnly();
        } else {
          setActiveScenario(updated);
        }
      }
      queryClient.invalidateQueries({ queryKey: ['scenarios'] });
      invalidateSummary();
    },
  });

  const commitMutation = useMutation({
    mutationFn: (id: string) => scenarioService.commit(id),
    onSuccess: (committed: Scenario) => {
      queryClient.setQueryData<Scenario[]>(['scenarios'], (old = []) => {
        const next = dedupeById(
          old.map((s) =>
            s.id === committed.id
              ? committed
              : s.status === 'committed'
                ? { ...s, status: 'saved' as const }
                : s
          )
        );
        setScenarios(next);
        return next;
      });
      setBaselineOnly();
      queryClient.invalidateQueries({ queryKey: ['scenarios'] });
      invalidateSummary();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => scenarioService.delete(id),
    onSuccess: (_resp, id) => {
      queryClient.setQueryData<Scenario[]>(['scenarios'], (old = []) => {
        const next = old.filter((s) => s.id !== id);
        setScenarios(next);
        return next;
      });
      if (useScenarioStore.getState().activeScenario?.id === id) {
        const remaining = useScenarioStore.getState().scenarios.filter((s) => s.id !== id);
        const committed = remaining.find((s) => s.status === 'committed') || null;
        setBaselineOnly();
      }
      queryClient.invalidateQueries({ queryKey: ['scenarios'] });
      invalidateSummary();
    },
  });

  return {
    scenarios: query.data || [],
    isLoading: query.isLoading,
    error: query.error,
    isBaselineOnly,
    createScenario: createMutation.mutateAsync,
    isCreating: createMutation.isPending,
    createError: createMutation.error,
    updateScenario: updateMutation.mutateAsync,
    isUpdating: updateMutation.isPending,
    commitScenario: commitMutation.mutateAsync,
    isCommitting: commitMutation.isPending,
    deleteScenario: deleteMutation.mutateAsync,
    isDeleting: deleteMutation.isPending,
  };
}

