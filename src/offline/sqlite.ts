import { Platform } from 'react-native';
import type { OutboxRow } from './sqlite.native';
import { offlineDb as nativeDb } from './sqlite.native';
import { offlineDb as webDb } from './sqlite.web';

export type { OutboxRow };
export const offlineDb = Platform.OS === 'web' ? webDb : nativeDb;
