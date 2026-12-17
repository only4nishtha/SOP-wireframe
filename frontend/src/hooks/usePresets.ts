import { useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { presetService } from '../services/presetService';
import { usePresetStore } from '../store/presetStore';
import { useViewStore } from '../store/viewStore';
import { useFilterStore } from '../store/filterStore';
import { useUiStore } from '../store/uiStore';
import { CreatePresetDto, HierarchyNode, Preset, UpdatePresetDto } from '../types';
import { computeTargetProductLevel, resolvePresetScope } from '../utils/presetUtils';
import { DEFAULT_CURRENCY } from '@shared/measure';
import { getDefaultRangeForGrain } from '../utils/dateRange';

export function usePresets() {
  const queryClient = useQueryClient();
  const { activePresetId, setActivePresetId } = usePresetStore();

  const query = useQuery({
    queryKey: ['presets'],
    queryFn: () => presetService.list(),
  });

  const createMutation = useMutation({
    mutationFn: (dto: CreatePresetDto) => presetService.create(dto),
    onSuccess: (created: Preset) => {
      queryClient.invalidateQueries({ queryKey: ['presets'] });
      setActivePresetId(created.id);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: UpdatePresetDto }) =>
      presetService.update(id, dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['presets'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => presetService.delete(id),
    onSuccess: (_resp, id) => {
      queryClient.invalidateQueries({ queryKey: ['presets'] });
      if (activePresetId === id) {
        setActivePresetId(null);
      }
    },
  });

  const presets = query.data || [];
  const activePreset = presets.find((p) => p.id === activePresetId) || null;

  return {
    presets,
    activePreset,
    activePresetId,
    isLoading: query.isLoading,
    error: query.error,
    createPreset: createMutation.mutateAsync,
    isCreating: createMutation.isPending,
    updatePreset: updateMutation.mutateAsync,
    isUpdating: updateMutation.isPending,
    deletePreset: deleteMutation.mutateAsync,
    isDeleting: deleteMutation.isPending,
  };
}

export function useApplyPreset(hierarchyNodes: HierarchyNode[]) {
  const { setActivePresetId } = usePresetStore();
  const { setScope, setApg, setProductLevel, setTimeGrain, setMeasure, setCurrency, setCustomerView, setSalesBasis, setPackView, setPromoFilter, setAbcdFilter, setScopeFilter, timeGrain, productLevel } =
    useViewStore();
  const { replaceAppliedFilters, resetAll } = useFilterStore();
  const { setFilterDrawerOpen, addToast } = useUiStore();

  const applyPreset = useCallback(
    (preset: Preset, options?: { toastMessage?: string }) => {
      const { validScope, missingCount } = resolvePresetScope(
        preset.filters.scope || [],
        hierarchyNodes
      );

      const targetGrain = preset.view ? preset.view.timeGrain : timeGrain;
      const desiredLevel = preset.view ? preset.view.productLevel : productLevel;
      const nextLevel = computeTargetProductLevel(desiredLevel, validScope, hierarchyNodes);

      setScope(validScope);
      setApg([...(preset.filters.apg || [])]);
      setPromoFilter(preset.filters.promo ?? 'all');
      setAbcdFilter(preset.filters.abcd ?? 'all');
      setScopeFilter(preset.filters.layerScope ?? 'all');

      if (preset.view) {
        setTimeGrain(preset.view.timeGrain);
        setMeasure(preset.view.measure);
        setCurrency(preset.view.currency ?? DEFAULT_CURRENCY);
        setCustomerView(preset.view.customerView);
        setSalesBasis(preset.view.salesBasis ?? 'primary');
        setPackView(preset.view.packView ?? 'unexploded');
      }
      setProductLevel(nextLevel);

      const timeRangePatch = preset.filters.timeRange
        ? {
          timeRange: preset.filters.timeRange.timeRange,
          startDate: preset.filters.timeRange.startDate,
          endDate: preset.filters.timeRange.endDate,
        }
        : (() => {
          const def = getDefaultRangeForGrain(targetGrain);
          return { timeRange: def.range, startDate: def.from, endDate: def.to };
        })();

      replaceAppliedFilters(
        {
          planningCycle: preset.filters.planningCycle || 'Current cycle',
          activity: preset.filters.activity || 'Demand driver',
          ...timeRangePatch,
        },
        targetGrain
      );

      setFilterDrawerOpen(false);
      setActivePresetId(preset.id);

      if (missingCount > 0) {
        addToast('Some items in this preset no longer exist', 'info');
      }
      addToast(options?.toastMessage || `Applied '${preset.name}'`, 'success');
    },
    [
      hierarchyNodes,
      timeGrain,
      productLevel,
      setScope,
      setApg,
      setTimeGrain,
      setMeasure,
      setCustomerView,
      setSalesBasis,
      setPackView,
      setProductLevel,
      replaceAppliedFilters,
      setFilterDrawerOpen,
      setActivePresetId,
      addToast,
    ]
  );

  const resetToAllData = useCallback(() => {
    setScope([]);
    setApg([]);
    resetAll();
    setFilterDrawerOpen(false);
    setActivePresetId(null);
    addToast('Cleared preset filters', 'info');
  }, [setScope, setApg, resetAll, setFilterDrawerOpen, setActivePresetId, addToast]);

  return { applyPreset, resetToAllData };
}
