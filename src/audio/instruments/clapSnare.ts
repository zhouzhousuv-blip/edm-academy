import * as Tone from 'tone';
import { INSTRUMENT_MAP } from '../../data/instruments';
import { getDecodedFolderBuffers } from '../sampleCache';
import { InstrumentPlugin, InstrumentTuningParams } from './types';

function triggerBuffer(
  buf: AudioBuffer,
  dest: Tone.ToneAudioNode,
  time: number,
  gainVal: number,
  activeSet?: Set<Tone.ToneBufferSource>
): void {
  const src = new Tone.ToneBufferSource(buf);
  const gainNode = new Tone.Gain(gainVal).connect(dest);
  src.connect(gainNode);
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
  src.start(time);
}

export const clapSnarePlugin: InstrumentPlugin = {
  id: 'clap-snare',
  meta: INSTRUMENT_MAP['clap-snare'],
  iconId: 'clap-snare',
  engineType: 'sampler',
  sampleConfig: {
    folder: 'drums',
    urls: {
      clap: 'clap.mp3',
      snare: 'snare.mp3',
      kick: 'kick.mp3',
      chat: 'chat.mp3',
      ohat: 'ohat.mp3',
    },
  },
  bpm: 128,
  durationSec: (60 / 128) * 16, // 4 bars @ 128 BPM = 7.5s
  defaultParams: {
    cutoffHz: 7200,
    attackDecay: 0.16,
    reverbWet: 0.24,
    spread: 40,
    sidechainDepth: 0,
  },
  tuningLabels: {
    attackDecayLabel: '军鼓/拍手紧凑度（Decay）',
    attackDecayHint: '控制回声与房间感紧凑度：越小越干脆，越大越像体育馆大拍手',
    spreadHint: '控制宽立体声合唱拍手厚度（仿佛众人齐声拍手）',
  },
  async buildRig({ sessionBus, sidechainBus, withDrums, params, isCancelled }) {
    const disposables: Array<{ dispose?: () => void; stop?: () => void }> = [];
    const activeSources = new Set<Tone.ToneBufferSource>();

    sidechainBus.setDepth(params.sidechainDepth);

    const reverb = new Tone.Reverb({
      decay: Math.max(0.6, Math.min(3.2, 0.9 + params.attackDecay * 4)),
      wet: params.reverbWet,
    }).connect(sidechainBus.input);

    const chorus = new Tone.Chorus({
      frequency: 2.2,
      delayTime: 3.2,
      depth: 0.35,
      wet: Math.min(0.65, params.spread / 95),
    })
      .start()
      .connect(reverb);

    const lowpass = new Tone.Filter({
      type: 'lowpass',
      frequency: Math.max(1200, Math.min(14000, params.cutoffHz)),
      rolloff: -12,
    }).connect(chorus);

    const highpass = new Tone.Filter({
      type: 'highpass',
      frequency: 150,
      rolloff: -12,
    }).connect(lowpass);

    disposables.push(highpass, lowpass, chorus, reverb, {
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
      clap: 'clap.mp3',
      snare: 'snare.mp3',
      kick: 'kick.mp3',
      chat: 'chat.mp3',
      ohat: 'ohat.mp3',
    });

    if (isCancelled()) {
      return { disposables, applyTuning: () => {}, usedFallback: !buffers };
    }

    const clapBuf = buffers?.clap ?? null;
    const snareBuf = buffers?.snare ?? null;
    const kickBuf = buffers?.kick ?? null;
    const chatBuf = buffers?.chat ?? null;
    const ohatBuf = buffers?.ohat ?? null;
    const usedFallback = !(clapBuf && snareBuf);

    let fallbackClap: Tone.NoiseSynth | null = null;
    let fallbackSnare: Tone.MembraneSynth | null = null;
    if (usedFallback) {
      const bp = new Tone.Filter({ type: 'bandpass', frequency: 1950, Q: 0.9 }).connect(highpass);
      fallbackClap = new Tone.NoiseSynth({
        noise: { type: 'white' },
        envelope: { attack: 0.002, decay: 0.14, sustain: 0, release: 0.07 },
        volume: -6,
      }).connect(bp);
      fallbackSnare = new Tone.MembraneSynth({
        pitchDecay: 0.02,
        octaves: 3,
        envelope: { attack: 0.001, decay: 0.14, sustain: 0, release: 0.08 },
        volume: -7,
      }).connect(highpass);
      disposables.push(bp, fallbackClap, fallbackSnare);
    }

    // 4-bar EDM Clap + Snare showcase:
    // Beats 2 & 4 layered punchy Snare + wide Clap, subtle pre-clap flam + Bar 4 rhythmic fill
    const hitEvents: Array<{ time: string; kind: 'layer' | 'clap' | 'snare'; vel: number }> = [
      // Bar 1
      { time: '0:1:0', kind: 'layer', vel: 0.92 },
      { time: '0:3:0', kind: 'layer', vel: 0.96 },
      // Bar 2
      { time: '1:1:0', kind: 'layer', vel: 0.92 },
      { time: '1:3:0', kind: 'layer', vel: 0.96 },
      { time: '1:3:3', kind: 'clap', vel: 0.45 },
      // Bar 3
      { time: '2:1:0', kind: 'layer', vel: 0.94 },
      { time: '2:2:3', kind: 'snare', vel: 0.42 },
      { time: '2:3:0', kind: 'layer', vel: 0.96 },
      // Bar 4 (energetic turnaround fill)
      { time: '3:1:0', kind: 'layer', vel: 0.94 },
      { time: '3:2:2', kind: 'snare', vel: 0.65 },
      { time: '3:3:0', kind: 'layer', vel: 1.0 },
      { time: '3:3:2', kind: 'clap', vel: 0.72 },
      { time: '3:3:3', kind: 'snare', vel: 0.78 },
    ];

    const part = new Tone.Part((time, v) => {
      if (v.kind === 'layer' || v.kind === 'clap') {
        if (clapBuf) {
          triggerBuffer(clapBuf, highpass, time, v.vel * 0.85, activeSources);
        } else {
          fallbackClap?.triggerAttackRelease('16n', time, v.vel);
        }
      }
      if (v.kind === 'layer' || v.kind === 'snare') {
        if (snareBuf) {
          triggerBuffer(snareBuf, highpass, time, v.vel * 0.76, activeSources);
        } else {
          fallbackSnare?.triggerAttackRelease('D3', '16n', time, v.vel);
        }
      }
    }, hitEvents).start(0);

    disposables.push(part);

    // Optional complementary backing Kick + Offbeat Hi-Hats (no duplicate claps!)
    if (withDrums) {
      const backingBus = new Tone.Gain(0.86).connect(sessionBus);
      disposables.push(backingBus);

      let fallbackKick: Tone.MembraneSynth | null = null;
      if (!kickBuf) {
        fallbackKick = new Tone.MembraneSynth({
          pitchDecay: 0.032,
          octaves: 6,
          envelope: { attack: 0.001, decay: 0.24, sustain: 0.01, release: 0.14 },
          volume: -4,
        }).connect(backingBus);
        disposables.push(fallbackKick);
      }

      const kickLoop = new Tone.Loop((time) => {
        if (kickBuf) {
          triggerBuffer(kickBuf, backingBus, time, 0.8, activeSources);
        } else {
          fallbackKick?.triggerAttackRelease('C1', '8n', time);
        }
        sidechainBus.trigger(time, undefined, 0.14);
      }, '4n').start(0);

      const hatLoop = new Tone.Loop((time) => {
        if (ohatBuf) {
          triggerBuffer(ohatBuf, backingBus, time, 0.34, activeSources);
        } else if (chatBuf) {
          triggerBuffer(chatBuf, backingBus, time, 0.42, activeSources);
        }
      }, '4n').start('0:0:2');

      disposables.push(kickLoop, hatLoop);
    }

    const applyTuning = (next: InstrumentTuningParams) => {
      lowpass.frequency.rampTo(Math.max(1200, Math.min(14000, next.cutoffHz)), 0.05);
      reverb.wet.rampTo(Math.max(0, Math.min(0.7, next.reverbWet)), 0.05);
      chorus.wet.rampTo(Math.min(0.75, Math.max(0, next.spread / 95)), 0.05);
      sidechainBus.setDepth(next.sidechainDepth);
    };

    return { disposables, applyTuning, usedFallback };
  },
};
