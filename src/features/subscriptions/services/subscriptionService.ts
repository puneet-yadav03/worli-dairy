import { formatIstDateLabel, formatTime12h } from '@/shared/lib/time';
import { MutationApplied } from '../schemas/subscriptionSchemas';

export function formatCutoffBanner(res: MutationApplied): string {
  const dateLabel = `${formatIstDateLabel(res.applied_from)} (${res.applied_from})`;
  if (res.was_clamped) {
    return `Order cut-off (${formatTime12h(res.cutoff_time)}) has passed. This change starts from ${dateLabel}.`;
  }
  return `Updated! Change applies from ${dateLabel}.`;
}
