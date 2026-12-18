import { useQuery } from '@tanstack/react-query';
import { metaService } from '../services/metaService';

export function useMetaOptions() {
  return useQuery({
    queryKey: ['meta-options'],
    queryFn: () => metaService.getOptions(),
  });
}

export function useHierarchy() {
  return useQuery({
    queryKey: ['hierarchy'],
    queryFn: () => metaService.getHierarchy(),
  });
}
