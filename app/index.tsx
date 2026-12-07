import { Redirect } from 'expo-router';
import React from 'react';
import { useAuthStore } from '@/shared/state/authStore';
import { LoadingView } from '@/shared/ui/Primitives';

export default function IndexGate() {
  const { isHydrated, profile } = useAuthStore();

  if (!isHydrated) {
    return <LoadingView label="Starting Worli Dairy..." />;
  }

  if (!profile) {
    return <Redirect href="/(auth)/login" />;
  }

  if (profile.role === 'rider') {
    return <Redirect href="/(rider)" />;
  }
  if (profile.role === 'admin') {
    return <Redirect href="/(admin)/dashboard" />;
  }
  return <Redirect href="/(consumer)" />;
}
