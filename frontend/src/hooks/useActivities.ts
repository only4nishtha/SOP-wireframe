import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { activityService } from '../services/activityService';
import { Activity, ActivityPreviewRequest, CreateActivityDto, UpdateActivityDto } from '../types';

export function useActivities() {
  const queryClient = useQueryClient();

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['activities'] });
    queryClient.invalidateQueries({ queryKey: ['scenarios'] });
    queryClient.invalidateQueries({ queryKey: ['table'] });
    queryClient.invalidateQueries({ queryKey: ['entry-composition-base'] });
    queryClient.invalidateQueries({ queryKey: ['entry-composition-draft'] });
    queryClient.invalidateQueries({ queryKey: ['kpis'] });
    queryClient.invalidateQueries({ queryKey: ['forecast-line'] });
    queryClient.invalidateQueries({ queryKey: ['forecast-lines'] });
    queryClient.invalidateQueries({ queryKey: ['stacked-bar'] });
    queryClient.invalidateQueries({ queryKey: ['waterfall'] });
    queryClient.invalidateQueries({ queryKey: ['treemap'] });
    queryClient.invalidateQueries({ queryKey: ['buildup'] });
    queryClient.invalidateQueries({ queryKey: ['leadership'] });
  };

  const driversQuery = useQuery({
    queryKey: ['activity-drivers'],
    queryFn: () => activityService.getDrivers(),
    staleTime: Infinity,
  });

  const activitiesQuery = useQuery({
    queryKey: ['activities'],
    queryFn: () => activityService.list(),
  });

  const previewMutation = useMutation({
    mutationFn: (payload: ActivityPreviewRequest) => activityService.preview(payload),
  });

  const createMutation = useMutation({
    mutationFn: (payload: CreateActivityDto) => activityService.create(payload),
    onSuccess: (created) => {
      queryClient.setQueryData<Activity[]>(['activities'], (prev) =>
        prev ? [created, ...prev.filter((a) => a.id !== created.id)] : [created]
      );
      invalidateAll();
    },
  });

  const bulkCreateMutation = useMutation({
    mutationFn: ({ items, batchId }: { items: CreateActivityDto[]; batchId?: string }) =>
      activityService.bulkCreate(items, batchId),
    onSuccess: invalidateAll,
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateActivityDto }) =>
      activityService.update(id, payload),
    onSuccess: (updated, vars) => {
      queryClient.setQueryData<Activity[]>(['activities'], (prev) =>
        prev ? prev.map((a) => (a.id === updated.id ? updated : a)) : [updated]
      );
      invalidateAll();
      queryClient.invalidateQueries({ queryKey: ['activity-versions', vars.id] });
    },
  });

  const duplicateMutation = useMutation({
    mutationFn: (id: string) => activityService.duplicate(id),
    onSuccess: invalidateAll,
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      activityService.toggleEnabled(id, enabled),
    onSuccess: invalidateAll,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => activityService.delete(id),
    onSuccess: invalidateAll,
  });

  const convertMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: CreateActivityDto & { conversionOriginNote?: string } }) =>
      activityService.convertAssumption(id, payload),
    onSuccess: (res) => {
      queryClient.setQueryData<Activity[]>(['activities'], (prev) => {
        if (!prev) return [res.adjustment, res.assumption];
        const next = prev.map((a) => (a.id === res.assumption.id ? res.assumption : a));
        return [res.adjustment, ...next.filter((a) => a.id !== res.adjustment.id)];
      });
      invalidateAll();
    },
  });

  return {
    drivers: driversQuery.data || [],
    isLoadingDrivers: driversQuery.isLoading,
    activities: activitiesQuery.data || [],
    isLoadingActivities: activitiesQuery.isLoading,
    previewActivity: previewMutation.mutateAsync,
    isPreviewing: previewMutation.isPending,
    createActivity: createMutation.mutateAsync,
    isCreating: createMutation.isPending,
    bulkCreateActivities: bulkCreateMutation.mutateAsync,
    isBulkCreating: bulkCreateMutation.isPending,
    updateActivity: updateMutation.mutateAsync,
    isUpdating: updateMutation.isPending,
    duplicateActivity: duplicateMutation.mutateAsync,
    isDuplicating: duplicateMutation.isPending,
    toggleActivity: toggleMutation.mutateAsync,
    deleteActivity: deleteMutation.mutateAsync,
    isDeleting: deleteMutation.isPending,
    convertAssumption: convertMutation.mutateAsync,
    isConverting: convertMutation.isPending,
    getActivityVersions: (id: string) => activityService.getVersions(id),
  };
}
