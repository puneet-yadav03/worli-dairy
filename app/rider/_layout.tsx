import { Ionicons } from '@expo/vector-icons';
import { Redirect, Tabs, useRouter } from 'expo-router';
import React from 'react';
import { Platform } from 'react-native';
import { useLogoutMutation } from '@/features/auth/hooks/useAuth';
import { useRiderSyncRuntime } from '@/features/rider/hooks/useRider';
import { useAuthStore } from '@/shared/state/authStore';
import { Banner, Button, Card, LoadingView, PageHeader, Screen } from '@/shared/ui/Primitives';
import { colors } from '@/shared/ui/theme';

function RiderSyncRunner() {
  useRiderSyncRuntime();
  return null;
}

export default function RiderLayout() {
  const router = useRouter();
  const { isHydrated, profile } = useAuthStore();
  const logout = useLogoutMutation();

  if (!isHydrated) return <LoadingView dark />;
  if (!profile) return <Redirect href="/login" />;
  if (profile.role !== 'rider') {
    return <Redirect href={profile.role === 'admin' ? '/admin/dashboard' : '/consumer'} />;
  }

  if (Platform.OS === 'web') {
    return (
      <Screen dark maxWidth={520}>
        <PageHeader
          dark
          title="Worli Dairy Rider App"
          subtitle="Rider route & offline sync run on the Android Mobile App"
        />
        <Card dark>
          <Banner
            dark
            tone="warning"
            title="Web is dedicated to Admin Console"
            message={`You are signed in as Rider (${profile.phone}). Install the Android APK for GPS proof & offline SQLite sync, or sign out to log into the Admin Web Panel.`}
          />
          <Button
            label="Sign Out & Switch to Admin"
            leftIcon="log-out-outline"
            loading={logout.isPending}
            onPress={async () => {
              await logout.mutateAsync();
              router.replace('/login');
            }}
          />
        </Card>
      </Screen>
    );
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
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="navigate-outline" size={size} color={color ? String(color) : undefined} />
            )
          }}
        />
        <Tabs.Screen
          name="load"
          options={{
            title: 'Load',
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="cube-outline" size={size} color={color ? String(color) : undefined} />
            )
          }}
        />
        <Tabs.Screen
          name="sync"
          options={{
            title: 'Sync',
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="sync-outline" size={size} color={color ? String(color) : undefined} />
            )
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
