import { Ionicons } from '@expo/vector-icons';
import { Redirect, Slot, usePathname, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuthStore } from '@/shared/state/authStore';
import { LoadingView } from '@/shared/ui/Primitives';
import { colors } from '@/shared/ui/theme';

const ADMIN_NAV = [
  { href: '/(admin)/dashboard', label: 'Dashboard', icon: 'speedometer-outline' },
  { href: '/(admin)/demand', label: 'Demand', icon: 'stats-chart-outline' },
  { href: '/(admin)/products', label: 'Products', icon: 'cube-outline' },
  { href: '/(admin)/customers', label: 'Customers', icon: 'people-outline' },
  { href: '/(admin)/riders', label: 'Riders', icon: 'bicycle-outline' },
  { href: '/(admin)/routes', label: 'Routes', icon: 'map-outline' },
  { href: '/(admin)/offers', label: 'Offers', icon: 'pricetag-outline' },
  { href: '/(admin)/settings', label: 'Settings', icon: 'settings-outline' }
] as const;

export default function AdminLayout() {
  const { isHydrated, profile, clear } = useAuthStore();
  const { width } = useWindowDimensions();
  const isWide = width >= 768;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();

  if (!isHydrated) return <LoadingView />;
  if (!profile) return <Redirect href="/(auth)/login" />;
  if (profile.role !== 'admin') {
    return <Redirect href={profile.role === 'rider' ? '/(rider)' : '/(consumer)'} />;
  }

  const sidebarContent = (
    <View style={styles.sidebar}>
      <View style={styles.brand}>
        <Text style={styles.brandTitle}>Worli Dairy</Text>
        <Text style={styles.brandSub}>Admin Console</Text>
      </View>
      <ScrollView style={styles.navList}>
        {ADMIN_NAV.map((item) => {
          const slug = item.href.replace('/(admin)', '');
          const active = pathname === slug || pathname === item.href;
          return (
            <Pressable
              key={item.href}
              onPress={() => {
                setDrawerOpen(false);
                router.push(item.href as never);
              }}
              style={[styles.navItem, active && styles.navItemActive]}
            >
              <Ionicons
                name={item.icon as keyof typeof Ionicons.glyphMap}
                size={18}
                color={active ? '#FFFFFF' : '#CBD5E1'}
              />
              <Text style={[styles.navLabel, active && styles.navLabelActive]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <Pressable
        onPress={async () => {
          const { supabase } = await import('@/shared/lib/supabase');
          await supabase.auth.signOut();
          clear();
          router.replace('/(auth)/login');
        }}
        style={styles.logoutBtn}
      >
        <Ionicons name="log-out-outline" size={18} color="#FCA5A5" />
        <Text style={styles.logoutText}>Sign out</Text>
      </Pressable>
    </View>
  );

  return (
    <SafeAreaView style={styles.root}>
      {!isWide ? (
        <View style={styles.mobileHeader}>
          <Pressable onPress={() => setDrawerOpen((v) => !v)} style={styles.menuBtn}>
            <Ionicons name={drawerOpen ? 'close' : 'menu'} size={24} color="#FFFFFF" />
          </Pressable>
          <Text style={styles.mobileTitle}>Worli Dairy Admin</Text>
        </View>
      ) : null}

      <View style={styles.shell}>
        {isWide ? sidebarContent : null}
        {!isWide && drawerOpen ? <View style={styles.mobileDrawer}>{sidebarContent}</View> : null}
        <View style={styles.content}>
          <Slot />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  shell: { flex: 1, flexDirection: 'row' },
  sidebar: {
    width: 228,
    backgroundColor: '#0F172A',
    paddingVertical: 16,
    paddingHorizontal: 12,
    justifyContent: 'space-between'
  },
  brand: { paddingHorizontal: 8, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: '#1E293B' },
  brandTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  brandSub: { color: '#94A3B8', fontSize: 12, marginTop: 2 },
  navList: { marginTop: 12, flex: 1 },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginBottom: 4
  },
  navItemActive: { backgroundColor: colors.primary },
  navLabel: { color: '#CBD5E1', fontSize: 14, fontWeight: '600' },
  navLabelActive: { color: '#FFFFFF' },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderTopWidth: 1,
    borderTopColor: '#1E293B'
  },
  logoutText: { color: '#FCA5A5', fontSize: 14, fontWeight: '600' },
  mobileHeader: {
    height: 52,
    backgroundColor: '#0F172A',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 12
  },
  menuBtn: { padding: 6 },
  mobileTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  mobileDrawer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    zIndex: 50,
    elevation: 10
  },
  content: { flex: 1, backgroundColor: colors.bg }
});
