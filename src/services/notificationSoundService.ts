import type { NotificationSoundOption } from '@/src/types/anime';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function scheduleTone(
  ctx: AudioContext,
  startOffsetSec: number,
  frequency: number,
  durationSec: number,
  volume: number,
  type: OscillatorType = 'sine',
  endFrequency?: number
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  const now = ctx.currentTime + startOffsetSec;
  osc.frequency.setValueAtTime(frequency, now);
  if (endFrequency !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(endFrequency, now + durationSec);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

/**
 * Plays a distinct, lightweight synthesized chime for CINEFLIX notification sound options.
 * Uses Web Audio API directly so sound previews work offline on Android WebView and desktop browsers.
 */
export function playNotificationSound(sound: NotificationSoundOption): void {
  if (sound === 'silent') return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    switch (sound) {
      case 'cineflix_pulse':
        // Deep cinematic double-pulse inspired by theater idents
        scheduleTone(ctx, 0, 196, 0.24, 0.14, 'triangle', 146.83);
        scheduleTone(ctx, 0.09, 392, 0.36, 0.08, 'sine', 293.66);
        scheduleTone(ctx, 0.18, 523.25, 0.42, 0.07, 'sine', 523.25);
        break;
      case 'cinematic_chime':
        // Ascending minor-to-major shimmer chord
        scheduleTone(ctx, 0, 440, 0.35, 0.09, 'sine');
        scheduleTone(ctx, 0.08, 554.37, 0.38, 0.09, 'sine');
        scheduleTone(ctx, 0.16, 659.25, 0.48, 0.08, 'sine');
        break;
      case 'subtle_ping':
        // Crisp single glass ping
        scheduleTone(ctx, 0, 880, 0.18, 0.08, 'sine', 784);
        break;
      case 'default':
      default:
        // Clean two-note system chime
        scheduleTone(ctx, 0, 587.33, 0.16, 0.09, 'triangle');
        scheduleTone(ctx, 0.11, 880, 0.26, 0.08, 'sine');
        break;
    }
  } catch {
    // Non-fatal on restricted WebViews
  }
}
