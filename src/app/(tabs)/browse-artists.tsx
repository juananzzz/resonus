/** Artists as a tab of the bar (Settings › Home & tabs, off by default). */
import { AsTab } from '@/components/BackChevron';
import Screen from '../browse/artists';

export default function ArtistsTab() {
  return (
    <AsTab>
      <Screen />
    </AsTab>
  );
}
