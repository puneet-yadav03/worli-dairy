import { Ionicons } from '@expo/vector-icons';
import { Redirect, Tabs, useRouter } from 'expo-router';
import React from 'react';
import { Platform } from 'react-native';
import { useLogoutMutation } from '@/features/auth/hooks/useAuth';
import { useAuthStore } from '@/shared/state/authStore';
import { Banner, Button, Card, LoadingView, PageHeader, Screen } from '@/shared/ui/Primitives';
import { colors } from '@/shared/ui/theme';

export default function ConsumerLayout() {
  const router = useRouter();
  const { isHydrated, profile } = useAuthStore();
  const logout = useLogoutMutation();

  if (!isHydrated) return <LoadingView />;
  if (!profile) return <Redirect href="/login" />;
  if (profile.role !== 'consumer') {
    return <Redirect href={profile.role === 'rider' ? '/rider' : '/admin/dashboard'} />;
  }

  if (Platform.OS === 'web') {
    return (
      <Screen maxWidth={520}>
        <PageHeader
          title="Worli Dairy Mobile App"
          subtitle="Consumer and Rider portals run on the Android Mobile App"
        />
        <Card>
          <Banner
            tone="info"
            title="Web is dedicated to Admin Console"
            message={`You are signed in as Consumer (${profile.phone}). Install the Android APK to test the Consumer & Rider mobile experience, or sign out to log into the Admin Web Panel.`}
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
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.primary },
        headerTintColor: '#FFFFFF',
        headerTitleStyle: { fontWeight: '800', fontSize: 17 },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          height: 62,
          paddingBottom: 6,
          paddingTop: 4
        }
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="home-outline" size={size} color={color ? String(color) : undefined} />
          )
        }}
      />
      <Tabs.Screen
        name="subscriptions"
        options={{
          title: 'Plans',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="repeat-outline" size={size} color={color ? String(color) : undefined} />
          )
        }}
      />
      <Tabs.Screen
        name="wallet"
        options={{
          title: 'Wallet',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="wallet-outline" size={size} color={color ? String(color) : undefined} />
          )
        }}
      />
      <Tabs.Screen
        name="calendar"
        options={{
          title: 'Calendar',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="calendar-outline" size={size} color={color ? String(color) : undefined} />
          )
        }}
      />
      <Tabs.Screen
        name="offers"
        options={{
          title: 'Offers',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="pricetag-outline" size={size} color={color ? String(color) : undefined} />
          )
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person-outline" size={size} color={color ? String(color) : undefined} />
          )
        }}
      />
    </Tabs>
  );
}
