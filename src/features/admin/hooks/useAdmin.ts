import { useFocusEffect } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { addDaysToDateStr, todayIstDateStr } from '@/shared/lib/time';
import { adminRepo } from '../repositories/adminRepo';

function useScreenFocused(): boolean {
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, [])
  );
  return focused;
}

export function useAdminTodayStatus() {
  const isFocused = useScreenFocused();
  const today = todayIstDateStr();
  return useQuery({
    queryKey: ['admin_today_status', today],
    queryFn: () => adminRepo.getTodayStatus(today),
    refetchInterval: isFocused ? 10_000 : false
  });
}

export function useAdminDemand(dateStr?: string) {
  const isFocused = useScreenFocused();
  const target = dateStr ?? addDaysToDateStr(todayIstDateStr(), 1);
  return useQuery({
    queryKey: ['admin_demand', target],
    queryFn: () => adminRepo.getDemand(target),
    refetchInterval: isFocused ? 10_000 : false
  });
}

export function useAdminProducts() {
  return useQuery({
    queryKey: ['admin_products'],
    queryFn: () => adminRepo.listProducts()
  });
}

export function useAdminUpsertProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: adminRepo.upsertProduct,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin_products'] });
      void qc.invalidateQueries({ queryKey: ['catalogue'] });
    }
  });
}

export function useAdminToggleProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      adminRepo.toggleProduct(id, isActive),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin_products'] });
      void qc.invalidateQueries({ queryKey: ['catalogue'] });
    }
  });
}

export function useAdminCustomers() {
  return useQuery({
    queryKey: ['admin_customers'],
    queryFn: () => adminRepo.listCustomers()
  });
}

export function useAdminWalletAdjust() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      customerId,
      amountPaise,
      reason
    }: {
      customerId: string;
      amountPaise: number;
      reason: string;
    }) => adminRepo.adjustWallet(customerId, amountPaise, reason),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin_customers'] });
    }
  });
}

export function useAdminRidersAndRoutes() {
  return useQuery({
    queryKey: ['admin_riders_routes'],
    queryFn: () => adminRepo.listRidersAndRoutes()
  });
}

export function useAdminCreateRider() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: adminRepo.createRider,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin_riders_routes'] });
    }
  });
}

export function useAdminUpsertRoute() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: adminRepo.upsertRoute,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin_riders_routes'] });
    }
  });
}

export function useAdminAssignRoute() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      customerId,
      routeId,
      routeSeq
    }: {
      customerId: string;
      routeId: string | null;
      routeSeq: number | null;
    }) => adminRepo.assignRoute(customerId, routeId, routeSeq),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin_customers'] });
      void qc.invalidateQueries({ queryKey: ['admin_riders_routes'] });
    }
  });
}

export function useAdminSettings() {
  return useQuery({
    queryKey: ['admin_settings'],
    queryFn: () => adminRepo.getSettings()
  });
}

export function useAdminUpdateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: adminRepo.updateSettings,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin_settings'] });
      void qc.invalidateQueries({ queryKey: ['admin_today_status'] });
      void qc.invalidateQueries({ queryKey: ['admin_demand'] });
    }
  });
}

export function useDemoResetToday() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => adminRepo.demoResetToday(),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin_today_status'] });
      void qc.invalidateQueries({ queryKey: ['rider_route'] });
    }
  });
}
