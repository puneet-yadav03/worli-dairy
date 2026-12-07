import React from 'react';
import { Text } from 'react-native';
import { Card, Screen } from '@/shared/ui/Primitives';
import { colors } from '@/shared/ui/theme';

export default function RiderLoadScreen() {
  return (
    <Screen dark>
      <Card dark>
        <Text style={{ color: colors.riderText }}>Load Summary</Text>
      </Card>
    </Screen>
  );
}
