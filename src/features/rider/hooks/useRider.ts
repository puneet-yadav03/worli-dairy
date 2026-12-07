import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { setOnSyncComplete, startRiderSyncListeners } from '@/offline/syncEngine';
import { addDaysToDateStr, todayIstDateStr } from '@/shared/lib/time';
import { riderRepo } from '../repositories/riderRepo';
import { submitDeliveredAction, submitNotDeliveredAction } from '../services/riderService';

export function useRiderSyncRuntime() {
  const qc = useQueryClient();
  useEffect(() => {
    setOnSyncComplete(() => {
      void qc.invalidateQueries({ queryKey: ['rider_route'] });
      void qc.invalidateQueries({ queryKey: ['rider_load'] });
    });
    const stop = startRiderSyncListeners();
    return () => {
      setOnSyncComplete(null);
      stop();
    };
  }, [qc]);
}

export function useRiderTodayRoute() {
  const today = todayIstDateStr();
  return useQuery({
    queryKey: ['rider_route', today],
    queryFn: () => riderRepo.getTodayRoute(today),
    refetchInterval: 10_000
  });
}

export function useRiderTomorrowPreview() {
  const tomorrow = addDaysToDateStr(todayIstDateStr(), 1);
  return useQuery({
    queryKey: ['rider_preview', tomorrow],
    queryFn: () => riderRepo.getTomorrowPreview(tomorrow)
  });
}

export function useRiderLoadSummary() {
  const today = todayIstDateStr();
  return useQuery({
    queryKey: ['rider_load', today],
    queryFn: () => riderRepo.getLoadSummary(today)
  });
}

export function useMarkDelivered() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => submitDeliveredAction(orderId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['rider_route'] });
    }
  });
}

export function useMarkNotDelivered() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      reason
    }: {
      orderId: string;
      reason: 'customer_unavailable' | 'gate_locked' | 'address_not_found';
    }) => Promise.resolve(submitNotDeliveredAction(orderId, reason)),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['rider_route'] });
    }
  });
}
