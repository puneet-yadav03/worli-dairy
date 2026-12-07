import React from 'react';
import { Text } from 'react-native';
import { Card, Screen } from '@/shared/ui/Primitives';
import { colors } from '@/shared/ui/theme';

export default function RiderRouteScreen() {
  return (
    <Screen dark>
      <Card dark>
        <Text style={{ color: colors.riderText }}>Rider Route</Text>
      </Card>
    </Screen>
  );
}
