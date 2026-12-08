/**
 * Audio singleton manager to prevent AudioContext hardware limit leaks.
 * Web Audio allows a maximum of 6 concurrent AudioContext instances.
 */

let sharedAudioContext: AudioContext | null = null;

export function getAudioContext(): AudioContext | null {
  try {
    if (!sharedAudioContext) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        sharedAudioContext = new AudioCtx();
      }
    }
    if (sharedAudioContext && sharedAudioContext.state === 'suspended') {
      sharedAudioContext.resume();
    }
    return sharedAudioContext;
  } catch (err) {
    console.warn('AudioContext initialization failed:', err);
    return null;
  }
}

export function playNotificationChime(frequency = 523.25, duration = 0.3, type: OscillatorType = 'sine') {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(frequency, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(frequency * 1.5, ctx.currentTime + duration);

    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch (err) {
    console.warn('Failed to play chime:', err);
  }
}

export function playFocusCompleteChime() {
  playNotificationChime(587.33, 0.5, 'triangle');
  setTimeout(() => {
    playNotificationChime(880, 0.6, 'sine');
  }, 180);
}
