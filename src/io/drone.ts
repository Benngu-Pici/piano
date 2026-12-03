import type { KeyName } from '@/content';
import { getAudioContext, getMasterOutput } from './audio';
import { parseTonicPc } from './cadence';

export interface DroneOptions {
  /** Thêm quãng 5 đúng phía trên chủ âm. Mặc định false. */
  withFifth?: boolean;
  /** Âm lượng drone 0..1 (trước master gain). Mặc định 0.15. */
  volume?: number;
}

/** Thời gian fade in/out (giây). */
export const DRONE_FADE_SEC = 0.2;
const DEFAULT_VOLUME = 0.15;
/** Chủ âm đặt trong quãng C3..B3 khi chỉ biết tên tone / pitch class. */
const DRONE_BASE = 48;

interface ActiveDrone {
  gain: GainNode;
  oscillators: OscillatorNode[];
}

let active: ActiveDrone | null = null;

function midiToHz(m: number): number {
  return 440 * Math.pow(2, (m - 69) / 12);
}

/**
 * Đổi tham số tonic sang MIDI. Chuỗi (KeyName, "F#", "Bb"...) hoặc số 0–11 (pitch class) → C3..B3;
 * số ≥ 12 được coi là nốt MIDI.
 */
export function droneTonicMidi(key: KeyName | string | number): number {
  if (typeof key === 'number') {
    if (!Number.isFinite(key) || key < 0 || key > 127) throw new Error(`Tonic không hợp lệ: ${key}`);
    return key < 12 ? DRONE_BASE + Math.round(key) : Math.round(key);
  }
  const pc = parseTonicPc(key);
  if (pc === null) throw new Error(`Tonic không hợp lệ: ${key}`);
  return DRONE_BASE + pc;
}

/** Các nốt MIDI của drone: chủ âm + quãng 8 (+ quãng 5 nếu withFifth). */
export function droneNotes(tonicMidi: number, withFifth = false): number[] {
  const notes = [tonicMidi, tonicMidi + 12];
  if (withFifth) notes.splice(1, 0, tonicMidi + 7);
  return notes;
}

function fadeOutAndStop(d: ActiveDrone): void {
  const c = getAudioContext();
  const now = c.currentTime;
  const g = d.gain.gain;
  try {
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0, now + DRONE_FADE_SEC);
    for (const o of d.oscillators) o.stop(now + DRONE_FADE_SEC + 0.05);
  } catch {
    /* đã dừng */
  }
}

/**
 * Bật âm nền chủ âm liên tục (kiểu organ: sine + triangle nhẹ), fade in 200 ms, qua master gain.
 * Gọi lại khi đang bật sẽ thay drone cũ (fade out cũ, fade in mới).
 *
 * Lưu ý: drone KHÔNG đánh dấu appAudioActivity (nếu đánh dấu, micro sẽ bị khóa suốt thời gian
 * drone kêu). Nên dùng drone với tai nghe; micro vẫn nghe và có thể bắt cả tiếng drone qua loa.
 * `stopAll()` không tắt drone — dùng `stopDrone()`.
 */
export function startDrone(key: KeyName | string | number, opts: DroneOptions = {}): void {
  const tonic = droneTonicMidi(key);
  if (active) fadeOutAndStop(active);
  const c = getAudioContext();
  const now = c.currentTime;
  const level = Math.max(0, Math.min(1, opts.volume ?? DEFAULT_VOLUME));
  const gain = c.createGain();
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(level, now + DRONE_FADE_SEC);
  gain.connect(getMasterOutput());

  const notes = droneNotes(tonic, opts.withFifth ?? false);
  const oscillators: OscillatorNode[] = [];
  notes.forEach((n, i) => {
    // Chủ âm to nhất, các bồi âm nhỏ dần để không lấn giai điệu.
    const partLevel = (i === 0 ? 1 : 0.5) / notes.length;
    const sine = c.createOscillator();
    sine.type = 'sine';
    sine.frequency.value = midiToHz(n);
    const sineGain = c.createGain();
    sineGain.gain.value = partLevel;
    sine.connect(sineGain).connect(gain);

    const tri = c.createOscillator();
    tri.type = 'triangle';
    tri.frequency.value = midiToHz(n);
    const triGain = c.createGain();
    triGain.gain.value = partLevel * 0.3;
    tri.connect(triGain).connect(gain);

    sine.start(now);
    tri.start(now);
    oscillators.push(sine, tri);
  });
  active = { gain, oscillators };
}

/** Tắt drone (fade out 200 ms). Không làm gì nếu drone đang tắt. */
export function stopDrone(): void {
  if (!active) return;
  fadeOutAndStop(active);
  active = null;
}

export function isDroneOn(): boolean {
  return active !== null;
}
