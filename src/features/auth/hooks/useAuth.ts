import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { authService } from '../services/authService';

export function useAuthBootstrap() {
  useEffect(() => {
    void authService.hydrate();
  }, []);
}

export function useLoginMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ phone, otp }: { phone: string; otp: string }) => authService.login(phone, otp),
    onSuccess: () => {
      qc.clear();
    }
  });
}

export function useLogoutMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => authService.logout(),
    onSuccess: () => {
      qc.clear();
    }
  });
}
