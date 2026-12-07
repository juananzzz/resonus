/** Albums as a tab of the bar (Settings › Home & tabs, off by default). */
import { AsTab } from '@/components/BackChevron';
import Screen from '../browse/albums';

export default function AlbumsTab() {
  return (
    <AsTab>
      <Screen />
    </AsTab>
  );
}
