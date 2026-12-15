'use client';

import { useEffect } from 'react';

import { useAttendanceStream } from '../hooks/useAttendanceStream';
import { installVipSoundUnlock } from '../lib/vipSound';

/**
 * Opens the session-wide attendance stream. Mounted once in the console
 * layout so gate events keep arriving on every page,
 * not only while the dashboard is open. Renders nothing.
 */
export function AttendanceStreamConnection() {
  useAttendanceStream();
  // Browsers block sound until a user gesture; unlock the VIP chime on the first one.
  useEffect(() => installVipSoundUnlock(), []);
  return null;
}
