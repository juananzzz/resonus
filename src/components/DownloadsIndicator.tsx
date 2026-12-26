/**
 * The way into "Downloads in progress", in the Library's header. There only
 * while something is downloading, waiting or failed; red when all that is left
 * is what failed.
 */
import { useRouter } from 'expo-router';
import { Pressable } from 'react-native';

import Icon from '@/components/Icon';
import { useT } from '@/i18n';
import { useMyDownloadJobs } from '@/store/downloadJobs';
import { useTheme } from '@/theme';

export function DownloadsIndicator() {
  const t = useT();
  const router = useRouter();
  const { accent, danger } = useTheme();
  const jobs = Object.values(useMyDownloadJobs());
  if (jobs.length === 0) return null;
  return (
    <Pressable
      hitSlop={12}
      accessibilityRole="button"
      accessibilityLabel={t('Downloads in progress')}
      onPress={() => router.push('/settings/active-downloads')}
    >
      <Icon
        name="arrow-down-circle-outline"
        size={24}
        color={jobs.every((j) => j.failed) ? danger : accent}
      />
    </Pressable>
  );
}
