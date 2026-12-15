'use client';

import { useSyncExternalStore, type CSSProperties } from 'react';

import { Icon } from '@/shared/ui';

import {
  getVipSoundMutedSnapshot,
  setVipSoundMuted,
  subscribeVipSoundMuted,
} from '../lib/vipSound';

/** Mute / unmute the VIP gate chime. Remembered per browser. */
export function VipSoundToggle({ style }: { style?: CSSProperties }) {
  const muted = useSyncExternalStore(
    subscribeVipSoundMuted,
    getVipSoundMutedSnapshot,
    () => false,
  );
  const label = muted ? 'Unmute VIP alert sound' : 'Mute VIP alert sound';

  return (
    <button
      type="button"
      onClick={() => setVipSoundMuted(!muted)}
      aria-label={label}
      aria-pressed={muted}
      title={label}
      style={style}
    >
      <Icon name={muted ? 'volume-x' : 'volume-2'} size={18} />
    </button>
  );
}
