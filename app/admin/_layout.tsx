import { Ionicons } from '@expo/vector-icons';
import { Redirect, Slot, usePathname, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLogoutMutation } from '@/features/auth/hooks/useAuth';
import { useAuthStore } from '@/shared/state/authStore';
import { Badge, Banner, Button, Card, LoadingView, PageHeader, Screen } from '@/shared/ui/Primitives';
import { colors, radii, spacing } from '@/shared/ui/theme';

const ADMIN_NAV = [
  { href: '/admin/dashboard', label: 'Dashboard', icon: 'speedometer-outline' },
  { href: '/admin/demand', label: 'Demand Sheet', icon: 'stats-chart-outline' },
  { href: '/admin/products', label: 'Products', icon: 'cube-outline' },
  { href: '/admin/customers', label: 'Customers', icon: 'people-outline' },
  { href: '/admin/riders', label: 'Riders', icon: 'bicycle-outline' },
  { href: '/admin/routes', label: 'Routes', icon: 'map-outline' },
  { href: '/admin/offers', label: 'Offers', icon: 'pricetag-outline' },
  { href: '/admin/settings', label: 'Settings', icon: 'settings-outline' }
] as const;

export default function AdminLayout() {
  const { isHydrated, profile, clear } = useAuthStore();
  const logout = useLogoutMutation();
  const { width } = useWindowDimensions();
  const isWide = width >= 768;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();

  if (!isHydrated) return <LoadingView />;
  if (!profile) return <Redirect href="/login" />;
  if (profile.role !== 'admin') {
    return <Redirect href={profile.role === 'rider' ? '/rider' : '/consumer'} />;
  }

  if (Platform.OS !== 'web') {
    return (
      <Screen maxWidth={480}>
        <PageHeader
          title="Admin Console Runs on Web"
          subtitle="This mobile app is dedicated to Consumer & Rider workflows"
        />
        <Card>
          <Banner
            tone="info"
            title="Open the Web Admin Panel"
            message="Open https://worli-assignment.vercel.app in your browser for the full Admin Console, or sign out to log in as a Consumer or Rider on mobile."
          />
          <Button
            label="Sign Out & Switch to Mobile User"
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

  const currentNav = ADMIN_NAV.find((n) => pathname === n.href) ?? ADMIN_NAV[0];

  const sidebarContent = (
    <View style={styles.sidebar}>
      <View>
        <View style={styles.brand}>
          <View style={styles.brandIcon}>
            <Ionicons name="water" size={20} color="#FFFFFF" />
          </View>
          <View>
            <Text style={styles.brandTitle}>Worli Dairy</Text>
            <Text style={styles.brandSub}>Operations Console</Text>
          </View>
        </View>
        <ScrollView style={styles.navList}>
          {ADMIN_NAV.map((item) => {
            const active = pathname === item.href;
            return (
              <Pressable
                key={item.href}
                onPress={() => {
                  setDrawerOpen(false);
                  router.push(item.href as never);
                }}
                style={[
                  styles.navItem,
                  active && styles.navItemActive,
                  Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null
                ]}
              >
                <Ionicons
                  name={item.icon as keyof typeof Ionicons.glyphMap}
                  size={18}
                  color={active ? '#FFFFFF' : '#94A3B8'}
                />
                <Text style={[styles.navLabel, active && styles.navLabelActive]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <View style={styles.sidebarFooter}>
        <View style={styles.userMini}>
          <Text style={styles.userMiniName}>{profile.name}</Text>
          <Text style={styles.userMiniPhone}>{profile.phone}</Text>
        </View>
        <Pressable
          onPress={async () => {
            const { supabase } = await import('@/shared/lib/supabase');
            await supabase.auth.signOut();
            clear();
            router.replace('/login');
          }}
          style={styles.logoutBtn}
        >
          <Ionicons name="log-out-outline" size={18} color="#FCA5A5" />
          <Text style={styles.logoutText}>Sign out</Text>
        </Pressable>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.root}>
      {!isWide ? (
        <View style={styles.mobileHeader}>
          <Pressable onPress={() => setDrawerOpen((v) => !v)} style={styles.menuBtn}>
            <Ionicons name={drawerOpen ? 'close' : 'menu'} size={24} color="#FFFFFF" />
          </Pressable>
          <Text style={styles.mobileTitle}>{currentNav.label}</Text>
          <Badge label="ADMIN" tone="primary" />
        </View>
      ) : null}

      <View style={styles.shell}>
        {isWide ? sidebarContent : null}
        {!isWide && drawerOpen ? (
          <View style={styles.drawerBackdrop}>
            <View style={styles.mobileDrawer}>{sidebarContent}</View>
            <Pressable style={styles.backdropPress} onPress={() => setDrawerOpen(false)} />
          </View>
        ) : null}
        <View style={styles.main}>
          {isWide ? (
            <View style={styles.topBar}>
              <Text style={styles.topBarTitle}>{currentNav.label}</Text>
              <View style={styles.topBarRight}>
                <Badge label="IST · Asia/Kolkata" tone="info" />
                <Badge label="Admin" tone="primary" />
              </View>
            </View>
          ) : null}
          <View style={styles.content}>
            <Slot />
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  shell: { flex: 1, flexDirection: 'row' },
  sidebar: {
    width: 244,
    backgroundColor: '#0B1324',
    paddingVertical: 18,
    paddingHorizontal: 14,
    justifyContent: 'space-between'
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 6,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B'
  },
  brandIcon: {
    width: 36,
    height: 36,
    borderRadius: radii.md,
    backgroundColor: colors.primaryMid,
    alignItems: 'center',
    justifyContent: 'center'
  },
  brandTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  brandSub: { color: '#94A3B8', fontSize: 11, marginTop: 1 },
  navList: { marginTop: 14 },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: radii.md,
    marginBottom: 4
  },
  navItemActive: { backgroundColor: colors.primaryMid },
  navLabel: { color: '#CBD5E1', fontSize: 14, fontWeight: '600' },
  navLabelActive: { color: '#FFFFFF', fontWeight: '700' },
  sidebarFooter: {
    borderTopWidth: 1,
    borderTopColor: '#1E293B',
    paddingTop: 12,
    gap: 8
  },
  userMini: { paddingHorizontal: 8 },
  userMiniName: { color: '#F8FAFC', fontSize: 13, fontWeight: '700' },
  userMiniPhone: { color: '#94A3B8', fontSize: 11, marginTop: 1 },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: radii.sm,
    backgroundColor: 'rgba(239,68,68,0.12)'
  },
  logoutText: { color: '#FCA5A5', fontSize: 13, fontWeight: '700' },
  mobileHeader: {
    height: 54,
    backgroundColor: '#0B1324',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 10
  },
  menuBtn: { padding: 6 },
  mobileTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '800', flex: 1 },
  drawerBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    flexDirection: 'row',
    zIndex: 50,
    elevation: 10
  },
  mobileDrawer: { height: '100%' },
  backdropPress: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)' },
  main: { flex: 1, backgroundColor: colors.bg },
  topBar: {
    height: 58,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingHorizontal: spacing.xl,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  topBarTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
  topBarRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  content: { flex: 1 }
});
