import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { masterDataService } from '../services/masterDataService';
import type {
  MasterDataCreateInput,
  MasterDataTabId,
  MasterDataUpdateInput,
} from '@shared/masterData';

export const MASTER_DATA_QUERY_KEY = ['master-data-records'] as const;

export function useMasterDataRecords(tab?: MasterDataTabId) {
  return useQuery({
    queryKey: tab ? [...MASTER_DATA_QUERY_KEY, tab] : MASTER_DATA_QUERY_KEY,
    queryFn: () => masterDataService.list(tab),
  });
}

export function useMasterDataMutations() {
  const queryClient = useQueryClient();

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: MASTER_DATA_QUERY_KEY });
  };

  const createMutation = useMutation({
    mutationFn: (input: MasterDataCreateInput) => masterDataService.create(input),
    onSuccess: invalidate,
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: MasterDataUpdateInput }) =>
      masterDataService.update(id, patch),
    onSuccess: invalidate,
  });

  const advanceMutation = useMutation({
    mutationFn: ({ id, note }: { id: string; note?: string }) =>
      masterDataService.advanceStatus(id, note),
    onSuccess: invalidate,
  });

  const sendBackMutation = useMutation({
    mutationFn: ({ id, note }: { id: string; note?: string }) =>
      masterDataService.sendBackToDraft(id, note),
    onSuccess: invalidate,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => masterDataService.remove(id),
    onSuccess: invalidate,
  });

  return {
    createRecord: createMutation.mutateAsync,
    isCreatePending: createMutation.isPending,
    updateRecord: updateMutation.mutateAsync,
    isUpdatePending: updateMutation.isPending,
    advanceStatus: advanceMutation.mutateAsync,
    isAdvancePending: advanceMutation.isPending,
    sendBackToDraft: sendBackMutation.mutateAsync,
    isSendBackPending: sendBackMutation.isPending,
    deleteRecord: deleteMutation.mutateAsync,
    isDeletePending: deleteMutation.isPending,
  };
}
