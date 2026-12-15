/**
 * VIP gate chime, synthesized with the Web Audio API (no audio file).
 *
 * Browsers keep audio locked until the user interacts with the page, so
 * installVipSoundUnlock() resumes the AudioContext on the first click, tap or
 * key press. Until then a chime is skipped silently; the toast still shows.
 *
 * The mute choice is stored per browser in localStorage.
 */

const MUTE_STORAGE_KEY = 'facetrack:vip-sound-muted';

/** At most one chime in this window, so a burst of VIP events doesn't stack. */
const MIN_GAP_MS = 2_000;

/** Entry rises, exit falls. Frequencies in Hz (E5 → A5 / A5 → E5). */
const NOTES = {
  entry: [659.25, 880],
  exit: [880, 659.25],
} as const;

type AudioContextCtor = typeof AudioContext;

let context: AudioContext | null = null;
let lastPlayedAt = 0;
/** Used when localStorage is unavailable (e.g. blocked in private mode). */
let mutedFallback: boolean | null = null;
const listeners = new Set<() => void>();

function audioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  const legacy = (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
  return window.AudioContext ?? legacy ?? null;
}

function getContext(): AudioContext | null {
  if (context) return context;
  const Ctor = audioContextCtor();
  if (!Ctor) return null;
  try {
    context = new Ctor();
  } catch {
    context = null;
  }
  return context;
}

/**
 * Resumes audio on the first user gesture. Returns a cleanup that removes
 * the listeners. Safe to call more than once.
 */
export function installVipSoundUnlock(): () => void {
  if (typeof window === 'undefined') return () => {};
  const events = ['pointerdown', 'keydown', 'touchend'] as const;
  const unlock = () => {
    const ctx = getContext();
    if (!ctx) return;
    void ctx.resume().then(() => {
      if (ctx.state === 'running') remove();
    });
  };
  const remove = () => {
    for (const name of events) window.removeEventListener(name, unlock, true);
  };
  for (const name of events) window.addEventListener(name, unlock, true);
  return remove;
}

export function isVipSoundMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(MUTE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setVipSoundMuted(muted: boolean) {
  try {
    if (muted) window.localStorage.setItem(MUTE_STORAGE_KEY, '1');
    else window.localStorage.removeItem(MUTE_STORAGE_KEY);
  } catch {
    // Storage blocked (private mode): the choice lasts for this page only.
    mutedFallback = muted;
  }
  for (const listener of listeners) listener();
}

/** For useSyncExternalStore. Also follows changes made in other tabs. */
export function subscribeVipSoundMuted(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === MUTE_STORAGE_KEY) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function getVipSoundMutedSnapshot(): boolean {
  return mutedFallback ?? isVipSoundMuted();
}

/** Two short bell-like notes. Does nothing when muted, locked, or within MIN_GAP_MS of the last chime. */
export function playVipChime(direction: 'entry' | 'exit') {
  if (getVipSoundMutedSnapshot()) return;
  const now = Date.now();
  if (now - lastPlayedAt < MIN_GAP_MS) return;

  const ctx = getContext();
  if (!ctx || ctx.state !== 'running') return;
  lastPlayedAt = now;

  const start = ctx.currentTime + 0.02;
  const master = ctx.createGain();
  master.gain.value = 0.35;
  master.connect(ctx.destination);

  NOTES[direction].forEach((frequency, index) => {
    const at = start + index * 0.16;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(frequency, at);
    // Quick attack, smooth decay: a soft bell rather than a beep.
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(1, at + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.45);
    oscillator.connect(gain);
    gain.connect(master);
    oscillator.start(at);
    oscillator.stop(at + 0.5);
  });
}
