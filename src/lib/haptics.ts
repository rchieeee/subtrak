import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

// Web falls back to the Vibration API (buzzy, permission-gated), so native only.
const enabled = Platform.OS === 'ios' || Platform.OS === 'android';

/** A light tick, for touching something playful like Trak or toggling a choice. */
export function tapFeedback(): void {
  if (!enabled) return;
  Haptics.selectionAsync().catch(() => {});
}

/** A soft bump, for a committed action such as adding a plan. */
export function impactFeedback(): void {
  if (!enabled) return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

/** The system success pattern, for wins like cancelling a subscription. */
export function successFeedback(): void {
  if (!enabled) return;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}
