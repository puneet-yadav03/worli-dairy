import { useFocusEffect } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { homeRepo } from '../repositories/homeRepo';

export function useConsumerHome() {
  const [isFocused, setIsFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      return () => setIsFocused(false);
    }, [])
  );
  return useQuery({
    queryKey: ['consumer_home'],
    queryFn: () => homeRepo.getHome(),
    refetchInterval: isFocused ? 10_000 : false
  });
}

export function useMarkNotificationsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => homeRepo.markNotificationsRead(),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['consumer_home'] });
    }
  });
}
