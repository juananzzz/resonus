/** Podcasts as a tab of the bar (Settings › Home & tabs, off by default). */
import { AsTab } from '@/components/BackChevron';
import Screen from '../podcasts';

export default function PodcastsTab() {
  return (
    <AsTab>
      <Screen />
    </AsTab>
  );
}
