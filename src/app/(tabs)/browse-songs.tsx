/** Songs as a tab of the bar (Settings › Home & tabs, off by default). */
import { AsTab } from '@/components/BackChevron';
import Screen from '../browse/songs';

export default function SongsTab() {
  return (
    <AsTab>
      <Screen />
    </AsTab>
  );
}
