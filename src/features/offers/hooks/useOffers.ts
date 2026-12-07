import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { offersRepo } from '../repositories/offersRepo';

export function useActiveOffers() {
  return useQuery({
    queryKey: ['offers_list'],
    queryFn: () => offersRepo.listActive()
  });
}

export function useAdminOfferStats() {
  return useQuery({
    queryKey: ['admin_offer_stats'],
    queryFn: () => offersRepo.adminStats()
  });
}

export function useAdminUpsertOffer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: offersRepo.adminUpsertOffer,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin_offer_stats'] });
      void qc.invalidateQueries({ queryKey: ['offers_list'] });
    }
  });
}

export function useAdminToggleOffer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      offersRepo.adminToggleOffer(id, isActive),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin_offer_stats'] });
      void qc.invalidateQueries({ queryKey: ['offers_list'] });
    }
  });
}
