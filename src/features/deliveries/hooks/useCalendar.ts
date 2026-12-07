import { useMutation, useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/shared/state/authStore';
import { calendarRepo } from '../repositories/calendarRepo';

export function useDeliveryCalendar(month: string) {
  return useQuery({
    queryKey: ['calendar', month],
    queryFn: () => calendarRepo.getCalendar(month)
  });
}

export function useUpdateDeliveryInstructions() {
  const setProfile = useAuthStore((s) => s.setProfile);
  return useMutation({
    mutationFn: calendarRepo.updateDeliveryInstructions,
    onSuccess: (updated) => {
      setProfile(updated);
    }
  });
}
