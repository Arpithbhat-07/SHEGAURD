/**
 * Web Audio API emergency buzzer controller.
 * Generates a loud alternating emergency alarm without relying on external audio files.
 */
class EmergencyBuzzerController {
  constructor() {
    this.audioCtx = null;
    this.oscillator = null;
    this.gainNode = null;
    this.intervalId = null;
    this.isPlaying = false;
    this.listeners = new Set();
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify() {
    const state = this.getState();
    this.listeners.forEach((listener) => listener(state));
  }

  getState() {
    return {
      isSupported: typeof window !== 'undefined' && Boolean(window.AudioContext || window.webkitAudioContext),
      isReady: Boolean(this.audioCtx && this.audioCtx.state === 'running'),
      isPlaying: this.isPlaying,
      contextState: this.audioCtx ? this.audioCtx.state : 'uninitialized',
    };
  }

  async initAudio({ playConfirmationTone = false } = {}) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      return { ready: false, error: 'Web Audio API is not supported by this browser.' };
    }

    if (!this.audioCtx) {
      this.audioCtx = new AudioCtx();
      this.audioCtx.onstatechange = () => this.notify();
    }

    if (this.audioCtx.state === 'suspended') {
      try {
        await this.audioCtx.resume();
      } catch (error) {
        this.notify();
        return { ready: false, error: error?.message || 'Browser blocked audio initialization.' };
      }
    }

    if (playConfirmationTone && this.audioCtx.state === 'running') {
      this.playShortTone(660, 0.14, 0.12);
    }

    this.notify();
    return {
      ready: this.audioCtx.state === 'running',
      error: this.audioCtx.state === 'running' ? null : 'Audio context is still suspended.',
    };
  }

  playShortTone(freq = 660, durationSec = 0.15, volume = 0.15) {
    if (!this.audioCtx || this.audioCtx.state !== 'running') return;
    const now = this.audioCtx.currentTime;
    const osc = this.audioCtx.createOscillator();
    const gain = this.audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
    osc.connect(gain);
    gain.connect(this.audioCtx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  async start() {
    if (this.isPlaying) {
      return { started: true, blocked: false };
    }

    const initResult = await this.initAudio();
    if (!initResult.ready || !this.audioCtx || this.audioCtx.state !== 'running') {
      this.notify();
      return {
        started: false,
        blocked: true,
        error: initResult.error || 'Browser blocked automatic audio playback.',
      };
    }

    try {
      const ctx = this.audioCtx;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(880, ctx.currentTime);

      gain.gain.setValueAtTime(0.32, ctx.currentTime);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();

      this.oscillator = osc;
      this.gainNode = gain;
      this.isPlaying = true;

      let highTone = true;
      this.intervalId = window.setInterval(() => {
        if (!this.audioCtx || !this.oscillator || !this.gainNode) return;
        const now = this.audioCtx.currentTime;
        highTone = !highTone;
        this.oscillator.frequency.setValueAtTime(highTone ? 920 : 620, now);
        // Brief pulse envelope so the alarm cuts through clearly
        this.gainNode.gain.cancelScheduledValues(now);
        this.gainNode.gain.setValueAtTime(0.35, now);
        this.gainNode.gain.setValueAtTime(0.18, now + 0.22);
      }, 360);

      this.notify();
      return { started: true, blocked: false };
    } catch (error) {
      this.stop();
      return {
        started: false,
        blocked: true,
        error: error?.message || 'Unable to start alarm sound.',
      };
    }
  }

  stop() {
    if (this.intervalId !== null) {
      window.clearInterval(this.intervalId);
      this.intervalId = null;
    }

    if (this.oscillator) {
      try {
        this.oscillator.stop();
        this.oscillator.disconnect();
      } catch {
        // Ignore already-stopped oscillator
      }
      this.oscillator = null;
    }

    if (this.gainNode) {
      try {
        this.gainNode.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      this.gainNode = null;
    }

    this.isPlaying = false;
    this.notify();
  }
}

export const emergencyBuzzer = new EmergencyBuzzerController();
