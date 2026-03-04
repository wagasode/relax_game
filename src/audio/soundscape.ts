export interface Soundscape {
  setEnabled(enabled: boolean): Promise<void>;
  playEndTone(): Promise<void>;
  dispose(): void;
}

const NOOP_SOUNDSCAPE: Soundscape = {
  async setEnabled() {},
  async playEndTone() {},
  dispose() {},
};

export function createSoundscape(): Soundscape {
  if (typeof window === "undefined") {
    return NOOP_SOUNDSCAPE;
  }

  let context: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let ambientGain: GainNode | null = null;
  let oscillators: OscillatorNode[] = [];
  let lfo: OscillatorNode | null = null;
  let lfoDepth: GainNode | null = null;
  let enabled = false;

  const ensureContext = async (): Promise<void> => {
    if (!context) {
      const AudioCtor =
        window.AudioContext ??
        (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

      if (!AudioCtor) {
        return;
      }

      context = new AudioCtor();
      masterGain = context.createGain();
      ambientGain = context.createGain();
      lfoDepth = context.createGain();
      masterGain.gain.value = 0;
      ambientGain.gain.value = 0.035;
      lfoDepth.gain.value = 0.009;

      const filter = context.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 360;
      filter.Q.value = 0.4;

      const carrierA = context.createOscillator();
      carrierA.type = "sine";
      carrierA.frequency.value = 118;

      const carrierB = context.createOscillator();
      carrierB.type = "triangle";
      carrierB.frequency.value = 163;
      carrierB.detune.value = 6;

      lfo = context.createOscillator();
      lfo.type = "sine";
      lfo.frequency.value = 0.08;

      lfo.connect(lfoDepth);
      lfoDepth.connect(ambientGain.gain);

      carrierA.connect(filter);
      carrierB.connect(filter);
      filter.connect(ambientGain);
      ambientGain.connect(masterGain);
      masterGain.connect(context.destination);

      carrierA.start();
      carrierB.start();
      lfo.start();

      oscillators = [carrierA, carrierB];
    }

    if (context && context.state === "suspended") {
      await context.resume();
    }
  };

  return {
    async setEnabled(nextEnabled) {
      enabled = nextEnabled;
      await ensureContext();

      if (!context || !masterGain) {
        return;
      }

      const now = context.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(masterGain.gain.value, now);
      masterGain.gain.linearRampToValueAtTime(enabled ? 0.11 : 0, now + 1.2);
    },

    async playEndTone() {
      await ensureContext();

      if (!context || !masterGain || !enabled) {
        return;
      }

      const oscillator = context.createOscillator();
      const gain = context.createGain();

      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(640, context.currentTime);
      oscillator.frequency.linearRampToValueAtTime(490, context.currentTime + 1.4);

      gain.gain.setValueAtTime(0, context.currentTime);
      gain.gain.linearRampToValueAtTime(0.08, context.currentTime + 0.15);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 1.7);

      oscillator.connect(gain);
      gain.connect(masterGain);
      oscillator.start();
      oscillator.stop(context.currentTime + 1.8);
    },

    dispose() {
      for (const oscillator of oscillators) {
        oscillator.stop();
      }
      oscillators = [];
      lfo?.stop();
      lfo = null;
      lfoDepth = null;
      ambientGain = null;
      masterGain = null;

      if (context) {
        void context.close();
        context = null;
      }
    },
  };
}
