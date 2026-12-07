import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { subscriptionRepo } from '../repositories/subscriptionRepo';

export function useMySubscriptions() {
  return useQuery({
    queryKey: ['my_subscriptions'],
    queryFn: () => subscriptionRepo.getMySubscriptions()
  });
}

export function usePreviewSubscriptionOffer(productId: string | null, quantity: number) {
  return useQuery({
    queryKey: ['preview_sub_offer', productId, quantity],
    enabled: Boolean(productId && quantity > 0),
    queryFn: () => subscriptionRepo.previewSubscriptionOffer(productId!, quantity)
  });
}

function useInvalidateSubDependent() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ['my_subscriptions'] });
    void qc.invalidateQueries({ queryKey: ['consumer_home'] });
    void qc.invalidateQueries({ queryKey: ['calendar'] });
    void qc.invalidateQueries({ queryKey: ['wallet_summary'] });
  };
}

export function useCreateSubscription() {
  const invalidate = useInvalidateSubDependent();
  return useMutation({
    mutationFn: subscriptionRepo.createSubscription,
    onSuccess: invalidate
  });
}

export function useUpdateSubscriptionQty() {
  const invalidate = useInvalidateSubDependent();
  return useMutation({
    mutationFn: ({ id, quantity }: { id: string; quantity: number }) =>
      subscriptionRepo.updateQuantity(id, quantity),
    onSuccess: invalidate
  });
}

export function useCancelSubscription() {
  const invalidate = useInvalidateSubDependent();
  return useMutation({
    mutationFn: (id: string) => subscriptionRepo.cancelSubscription(id),
    onSuccess: invalidate
  });
}

export function useSkipDay() {
  const invalidate = useInvalidateSubDependent();
  return useMutation({
    mutationFn: (targetDate: string) => subscriptionRepo.skipDay(targetDate),
    onSuccess: invalidate
  });
}

export function usePauseRange() {
  const invalidate = useInvalidateSubDependent();
  return useMutation({
    mutationFn: ({ dateFrom, dateTo }: { dateFrom: string; dateTo: string }) =>
      subscriptionRepo.pauseRange(dateFrom, dateTo),
    onSuccess: invalidate
  });
}

export function useAddOneTimeAddon() {
  const invalidate = useInvalidateSubDependent();
  return useMutation({
    mutationFn: ({
      productId,
      quantity,
      targetDate
    }: {
      productId: string;
      quantity: number;
      targetDate: string;
    }) => subscriptionRepo.addOneTimeAddon(productId, quantity, targetDate),
    onSuccess: invalidate
  });
}
