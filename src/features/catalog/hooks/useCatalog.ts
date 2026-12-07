import { useQuery } from '@tanstack/react-query';
import { catalogRepo } from '../repositories/catalogRepo';

export function useCatalogue() {
  return useQuery({
    queryKey: ['catalogue'],
    queryFn: () => catalogRepo.listActiveProducts()
  });
}
