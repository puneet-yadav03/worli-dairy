import { Ionicons } from '@expo/vector-icons';
import { Redirect, Tabs } from 'expo-router';
import React from 'react';
import { useRiderSyncRuntime } from '@/features/rider/hooks/useRider';
import { useAuthStore } from '@/shared/state/authStore';
import { LoadingView } from '@/shared/ui/Primitives';
import { colors } from '@/shared/ui/theme';

function RiderSyncRunner() {
  useRiderSyncRuntime();
  return null;
}

export default function RiderLayout() {
  const { isHydrated, profile } = useAuthStore();

  if (!isHydrated) return <LoadingView dark />;
  if (!profile) return <Redirect href="/(auth)/login" />;
  if (profile.role !== 'rider') {
    return <Redirect href={profile.role === 'admin' ? '/(admin)/dashboard' : '/(consumer)'} />;
  }

  return (
    <>
      <RiderSyncRunner />
      <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.riderSurface },
        headerTintColor: colors.riderText,
        tabBarStyle: {
          backgroundColor: colors.riderSurface,
          borderTopColor: colors.riderBorder
        },
        tabBarActiveTintColor: colors.riderPrimary,
        tabBarInactiveTintColor: colors.riderMuted
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Route',
          tabBarIcon: ({ color, size }) => <Ionicons name="navigate-outline" size={size} color={color ? String(color) : undefined} />
        }}
      />
      <Tabs.Screen
        name="load"
        options={{
          title: 'Load',
          tabBarIcon: ({ color, size }) => <Ionicons name="cube-outline" size={size} color={color ? String(color) : undefined} />
        }}
      />
      <Tabs.Screen
        name="sync"
        options={{
          title: 'Sync',
          tabBarIcon: ({ color, size }) => <Ionicons name="sync-outline" size={size} color={color ? String(color) : undefined} />
        }}
      />
      <Tabs.Screen
        name="stop/[id]"
        options={{
          href: null,
          title: 'Stop Details'
        }}
      />
    </Tabs>
    </>
  );
}
