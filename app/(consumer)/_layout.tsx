import { Ionicons } from '@expo/vector-icons';
import { Redirect, Tabs } from 'expo-router';
import React from 'react';
import { useAuthStore } from '@/shared/state/authStore';
import { LoadingView } from '@/shared/ui/Primitives';
import { colors } from '@/shared/ui/theme';

export default function ConsumerLayout() {
  const { isHydrated, profile } = useAuthStore();

  if (!isHydrated) return <LoadingView />;
  if (!profile) return <Redirect href="/(auth)/login" />;
  if (profile.role !== 'consumer') {
    return <Redirect href={profile.role === 'rider' ? '/(rider)' : '/(admin)/dashboard'} />;
  }

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.primary },
        headerTintColor: '#FFFFFF',
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, size }) => <Ionicons name="home-outline" size={size} color={color ? String(color) : undefined} />
        }}
      />
      <Tabs.Screen
        name="subscriptions"
        options={{
          title: 'Plans',
          tabBarIcon: ({ color, size }) => <Ionicons name="repeat-outline" size={size} color={color ? String(color) : undefined} />
        }}
      />
      <Tabs.Screen
        name="wallet"
        options={{
          title: 'Wallet',
          tabBarIcon: ({ color, size }) => <Ionicons name="wallet-outline" size={size} color={color ? String(color) : undefined} />
        }}
      />
      <Tabs.Screen
        name="calendar"
        options={{
          title: 'Calendar',
          tabBarIcon: ({ color, size }) => <Ionicons name="calendar-outline" size={size} color={color ? String(color) : undefined} />
        }}
      />
      <Tabs.Screen
        name="offers"
        options={{
          title: 'Offers',
          tabBarIcon: ({ color, size }) => <Ionicons name="pricetag-outline" size={size} color={color ? String(color) : undefined} />
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, size }) => <Ionicons name="person-outline" size={size} color={color ? String(color) : undefined} />
        }}
      />
    </Tabs>
  );
}
