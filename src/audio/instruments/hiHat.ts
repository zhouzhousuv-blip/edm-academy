import * as Tone from 'tone';
import { INSTRUMENT_MAP } from '../../data/instruments';
import { getDecodedFolderBuffers } from '../sampleCache';
import { InstrumentPlugin, InstrumentTuningParams } from './types';

function triggerBuffer(
  buf: AudioBuffer,
  dest: Tone.ToneAudioNode,
  time: number,
  gainVal: number,
  durationSec?: number,
  activeSet?: Set<Tone.ToneBufferSource>
): void {
  const src = new Tone.ToneBufferSource(buf);
  const gainNode = new Tone.Gain(gainVal).connect(dest);
  src.connect(gainNode);
  src.fadeOut = 0.02;
  activeSet?.add(src);
  src.onended = () => {
    activeSet?.delete(src);
    try {
      src.dispose();
      gainNode.dispose();
    } catch {
      // ignore
    }
  };
  if (durationSec !== undefined) {
    src.start(time, 0, Math.min(durationSec, buf.duration));
  } else {
    src.start(time);
  }
}

export const hiHatPlugin: InstrumentPlugin = {
  id: 'hi-hat',
  meta: INSTRUMENT_MAP['hi-hat'],
  iconId: 'hi-hat',
  engineType: 'sampler',
  sampleConfig: {
    folder: 'drums',
    urls: {
      chat: 'chat.mp3',
      ohat: 'ohat.mp3',
      kick: 'kick.mp3',
      clap: 'clap.mp3',
    },
  },
  bpm: 128,
  durationSec: (60 / 128) * 16, // 4 bars @ 128 BPM = 7.5s
  defaultParams: {
    cutoffHz: 9500,
    attackDecay: 0.22,
    reverbWet: 0.14,
    spread: 30,
    sidechainDepth: 0.2,
  },
  tuningLabels: {
    attackDecayLabel: '开镲空气尾巴（Open Hat Decay）',
    attackDecayHint: '越短越紧致利落，越长越像舞池敞开的金属“嚓——”',
    spreadHint: '控制踩镲左右声道摇摆宽度（AutoPan）',
  },
  async buildRig({ sessionBus, sidechainBus, withDrums, params, isCancelled }) {
    const disposables: Array<{ dispose?: () => void; stop?: () => void }> = [];
    const activeSources = new Set<Tone.ToneBufferSource>();

    sidechainBus.setDepth(params.sidechainDepth);
    sidechainBus.setRelease(0.14);

    const reverb = new Tone.Reverb({ decay: 1.1, wet: params.reverbWet }).connect(
      sidechainBus.input
    );
    const panner = new Tone.AutoPanner({
      frequency: '2n',
      depth: Math.min(0.65, params.spread / 110),
    })
      .start()
      .connect(reverb);
    const lowpass = new Tone.Filter({
      type: 'lowpass',
      frequency: Math.max(2200, Math.min(16000, params.cutoffHz)),
      rolloff: -12,
    }).connect(panner);
    const highpass = new Tone.Filter({
      type: 'highpass',
      frequency: 4200,
      rolloff: -12,
    }).connect(lowpass);

    disposables.push(highpass, lowpass, panner, reverb, {
      dispose: () => {
        activeSources.forEach((s) => {
          try {
            s.stop();
            s.dispose();
          } catch {
            // ignore
          }
        });
        activeSources.clear();
      },
    });

    const buffers = await getDecodedFolderBuffers('drums', {
      chat: 'chat.mp3',
      ohat: 'ohat.mp3',
      kick: 'kick.mp3',
      clap: 'clap.mp3',
    });

    if (isCancelled()) {
      return { disposables, applyTuning: () => {}, usedFallback: !buffers };
    }

    const chatBuf = buffers?.chat ?? null;
    const ohatBuf = buffers?.ohat ?? null;
    const kickBuf = buffers?.kick ?? null;
    const clapBuf = buffers?.clap ?? null;
    const usedFallback = !(chatBuf && ohatBuf);

    let openHatDuration = Math.max(0.08, Math.min(0.55, params.attackDecay));

    // Fallback noise synths if sample buffer fails
    let fallbackChat: Tone.NoiseSynth | null = null;
    let fallbackOhat: Tone.NoiseSynth | null = null;
    if (usedFallback) {
      fallbackChat = new Tone.NoiseSynth({
        noise: { type: 'white' },
        envelope: { attack: 0.001, decay: 0.038, sustain: 0, release: 0.015 },
        volume: -10,
      }).connect(highpass);
      fallbackOhat = new Tone.NoiseSynth({
        noise: { type: 'white' },
        envelope: { attack: 0.001, decay: openHatDuration, sustain: 0.02, release: 0.06 },
        volume: -9,
      }).connect(highpass);
      disposables.push(fallbackChat, fallbackOhat);
    }

    // 4-bar EDM Hi-Hat showcase:
    // Bars 1–2: Classic driving 16th closed hats + offbeat open hats ("ts-t-TSS-t")
    // Bars 3–4: Added syncopated 16th ghost groove + crisp Bar 4 beat 4 fast roll
    const hatEvents: Array<{ time: string; kind: 'chat' | 'ohat'; vel: number }> = [];
    for (let bar = 0; bar < 4; bar++) {
      for (let beat = 0; beat < 4; beat++) {
        // Sixteenth 0: soft closed hat anchor
        hatEvents.push({ time: `${bar}:${beat}:0`, kind: 'chat', vel: 0.58 });
        // Sixteenth 1: subtle ghost pulse on bars 2–4
        if (bar >= 1 && (beat === 1 || beat === 3)) {
          hatEvents.push({ time: `${bar}:${beat}:1`, kind: 'chat', vel: 0.34 });
        }
        // Sixteenth 2 (the "&" offbeat): signature shimmering EDM open hat!
        hatEvents.push({ time: `${bar}:${beat}:2`, kind: 'ohat', vel: 0.88 });
        // Sixteenth 3: crisp pickup closed hat
        hatEvents.push({
          time: `${bar}:${beat}:3`,
          kind: 'chat',
          vel: bar === 3 && beat === 3 ? 0.82 : 0.48,
        });
      }
      // Bar 4 beat 4 extra 32nd-feel shimmer before loop restart
      if (bar === 3) {
        hatEvents.push({ time: '3:3:1', kind: 'chat', vel: 0.62 });
      }
    }

    const hatPart = new Tone.Part((time, v) => {
      if (v.kind === 'chat') {
        if (chatBuf) {
          triggerBuffer(chatBuf, highpass, time, v.vel * 0.78, 0.09, activeSources);
        } else {
          fallbackChat?.triggerAttackRelease('32n', time, v.vel);
        }
      } else {
        if (ohatBuf) {
          triggerBuffer(ohatBuf, highpass, time, v.vel * 0.72, openHatDuration, activeSources);
        } else {
          fallbackOhat?.triggerAttackRelease('16n', time, v.vel);
        }
      }
    }, hatEvents).start(0);

    disposables.push(hatPart);

    // Optional complementary backing Kick + Clap (no duplicate hi-hats!)
    if (withDrums) {
      const backingBus = new Tone.Gain(0.88).connect(sessionBus);
      disposables.push(backingBus);

      let fallbackKick: Tone.MembraneSynth | null = null;
      let fallbackClap: Tone.NoiseSynth | null = null;
      if (!kickBuf) {
        fallbackKick = new Tone.MembraneSynth({
          pitchDecay: 0.032,
          octaves: 6,
          envelope: { attack: 0.001, decay: 0.24, sustain: 0.01, release: 0.14 },
          volume: -4,
        }).connect(backingBus);
        disposables.push(fallbackKick);
      }
      if (!clapBuf) {
        const bp = new Tone.Filter({ type: 'bandpass', frequency: 1900, Q: 1.1 }).connect(
          backingBus
        );
        fallbackClap = new Tone.NoiseSynth({
          noise: { type: 'white' },
          envelope: { attack: 0.002, decay: 0.11, sustain: 0, release: 0.05 },
          volume: -11,
        }).connect(bp);
        disposables.push(bp, fallbackClap);
      }

      let beatCount = 0;
      const grooveLoop = new Tone.Loop((time) => {
        const beatInBar = beatCount % 4;
        beatCount++;

        if (kickBuf) {
          triggerBuffer(kickBuf, backingBus, time, 0.78, undefined, activeSources);
        } else {
          fallbackKick?.triggerAttackRelease('C1', '8n', time);
        }
        sidechainBus.trigger(time, undefined, 0.14);

        if (beatInBar === 1 || beatInBar === 3) {
          if (clapBuf) {
            triggerBuffer(clapBuf, backingBus, time, 0.52, undefined, activeSources);
          } else {
            fallbackClap?.triggerAttackRelease('16n', time);
          }
        }
      }, '4n').start(0);

      disposables.push(grooveLoop);
    }

    const applyTuning = (next: InstrumentTuningParams) => {
      lowpass.frequency.rampTo(Math.max(2200, Math.min(16000, next.cutoffHz)), 0.05);
      reverb.wet.rampTo(Math.max(0, Math.min(0.6, next.reverbWet)), 0.05);
      panner.depth.rampTo(Math.min(0.85, Math.max(0, next.spread / 100)), 0.05);
      sidechainBus.setDepth(next.sidechainDepth);
      openHatDuration = Math.max(0.07, Math.min(0.65, next.attackDecay));
      if (fallbackOhat) {
        fallbackOhat.envelope.decay = openHatDuration;
      }
    };

    return { disposables, applyTuning, usedFallback };
  },
};
