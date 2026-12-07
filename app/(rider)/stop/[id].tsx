import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { Text } from 'react-native';
import { Card, Screen } from '@/shared/ui/Primitives';
import { colors } from '@/shared/ui/theme';

export default function RiderStopDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Screen dark>
      <Card dark>
        <Text style={{ color: colors.riderText }}>Stop {id}</Text>
      </Card>
    </Screen>
  );
}
