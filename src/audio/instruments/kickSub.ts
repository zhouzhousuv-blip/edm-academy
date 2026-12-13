import * as Tone from 'tone';
import { INSTRUMENT_MAP } from '../../data/instruments';
import { InstrumentPlugin, InstrumentTuningParams } from './types';

export const kickSubPlugin: InstrumentPlugin = {
  id: 'kick-sub',
  meta: INSTRUMENT_MAP['kick-sub'],
  iconId: 'kick-sub',
  engineType: 'synth',
  bpm: 128,
  durationSec: (60 / 128) * 16, // 4 bars @ 128 BPM = 7.5s
  nativeSoloSidechain: true,
  defaultParams: {
    cutoffHz: 180,
    attackDecay: 0.3,
    reverbWet: 0.06,
    spread: 12,
    sidechainDepth: 0.82,
  },
  tuningLabels: {
    attackDecayLabel: '底鼓收尾（Kick Decay）',
    attackDecayHint: '控制底鼓拳击感长短：越短越干脆，越长越浑厚',
    spreadHint: '控制微弱顶层敲击泛音与鼓组空间宽度',
  },
  async buildRig({ sessionBus, sidechainBus, withDrums, params }) {
    const disposables: Array<{ dispose?: () => void; stop?: () => void }> = [];

    // Sub ducks 160ms on every kick hit
    sidechainBus.setDepth(params.sidechainDepth);
    sidechainBus.setRelease(0.16);

    // Kick chain: MembraneSynth (C1) + 2200Hz HP NoiseSynth transient click -> Distortion(0.12) -> sessionBus
    const kickDist = new Tone.Distortion(0.12).connect(sessionBus);
    const kick = new Tone.MembraneSynth({
      pitchDecay: 0.032,
      octaves: 6.5,
      oscillator: { type: 'sine' },
      envelope: { attack: 0.001, decay: params.attackDecay, sustain: 0.01, release: 0.2 },
      volume: -2,
    }).connect(kickDist);

    const clickHp = new Tone.Filter(2200, 'highpass').connect(kickDist);
    const kickClick = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.001, decay: 0.012, sustain: 0, release: 0.008 },
      volume: -14,
    }).connect(clickHp);

    // Sub Bass chain: Triangle wave MonoSynth (audible on laptop & phone speakers) -> 180Hz LP -> SidechainBus
    const subFilter = new Tone.Filter({
      type: 'lowpass',
      frequency: Math.max(90, Math.min(1200, params.cutoffHz)),
      rolloff: -12,
    }).connect(sidechainBus.input);

    const subChorus = new Tone.Chorus({
      frequency: 1.5,
      delayTime: 2.0,
      depth: 0.12,
      wet: 0,
    })
      .start()
      .connect(subFilter);

    const sub = new Tone.MonoSynth({
      oscillator: { type: 'triangle' },
      filter: { type: 'lowpass', frequency: 420, Q: 0.8 },
      envelope: { attack: 0.01, decay: 0.12, sustain: 0.92, release: 0.14 },
      volume: -4,
    }).connect(subChorus);

    // Subtle studio room reverb for percussion / optional slap-room feel
    const roomReverb = new Tone.Reverb({ decay: 1.2, wet: params.reverbWet }).connect(sessionBus);
    kickClick.connect(roomReverb);

    disposables.push(kickDist, kick, clickHp, kickClick, subFilter, subChorus, sub, roomReverb);

    // 128 BPM Four-on-the-floor Kick + Sub sidechain trigger
    const kickLoop = new Tone.Loop((time) => {
      kick.triggerAttackRelease('C1', '8n', time);
      kickClick.triggerAttackRelease('64n', time);
      sidechainBus.trigger(time, undefined, 0.16);
    }, '4n').start(0);

    // Driving F1 -> G1 -> A1 -> E1/G1 festival bass progression
    const subEvents: Array<{ time: string; note: string; dur: string }> = [
      { time: '0:0:0', note: 'F1', dur: '2n.' },
      { time: '0:3:0', note: 'F1', dur: '8n.' },
      { time: '1:0:0', note: 'G1', dur: '2n.' },
      { time: '1:3:0', note: 'G1', dur: '8n.' },
      { time: '2:0:0', note: 'A1', dur: '2n.' },
      { time: '2:3:0', note: 'A1', dur: '8n.' },
      { time: '3:0:0', note: 'A1', dur: '4n.' },
      { time: '3:2:0', note: 'G1', dur: '4n.' },
    ];

    const subPart = new Tone.Part((time, v) => {
      sub.triggerAttackRelease(v.note, v.dur, time, 0.92);
    }, subEvents).start(0);

    disposables.push(kickLoop, subPart);

    // With-Drums mode adds crisp beats 2 & 4 claps + offbeat open hi-hat
    if (withDrums) {
      const clapFilter = new Tone.Filter({
        type: 'bandpass',
        frequency: 2000,
        Q: 1.1,
      }).connect(roomReverb);
      const clap = new Tone.NoiseSynth({
        noise: { type: 'white' },
        envelope: { attack: 0.002, decay: 0.11, sustain: 0, release: 0.06 },
        volume: -11,
      }).connect(clapFilter);

      const openHatHp = new Tone.Filter(6800, 'highpass').connect(roomReverb);
      const openHat = new Tone.NoiseSynth({
        noise: { type: 'white' },
        envelope: { attack: 0.001, decay: 0.14, sustain: 0.02, release: 0.08 },
        volume: -17,
      }).connect(openHatHp);

      const clapLoop = new Tone.Loop((time) => {
        clap.triggerAttackRelease('16n', time);
      }, '2n').start('4n');

      const hatLoop = new Tone.Loop((time) => {
        openHat.triggerAttackRelease('16n', time);
      }, '4n').start('8n');

      disposables.push(clapFilter, clap, openHatHp, openHat, clapLoop, hatLoop);
    }

    const applyTuning = (next: InstrumentTuningParams) => {
      // Cutoff opens/closes sub bass harmonics (90Hz – 1400Hz scaled smoothly from slider)
      const subCutoff = Math.max(90, Math.min(1800, next.cutoffHz));
      subFilter.frequency.rampTo(subCutoff, 0.04);

      // Attack/Decay controls kick tail punch (0.12s – 0.65s)
      kick.envelope.decay = Math.max(0.12, Math.min(0.68, next.attackDecay));

      // Reverb Wet adds room sheen to transients & claps/hats
      roomReverb.wet.rampTo(Math.max(0, Math.min(0.75, next.reverbWet)), 0.04);

      // Spread controls subtle stereo body on upper bass harmonics + click brightness
      const spreadNorm = Math.max(0, Math.min(1, next.spread / 80));
      subChorus.wet.rampTo(spreadNorm * 0.35, 0.04);
      kickClick.volume.rampTo(-18 + spreadNorm * 8, 0.04);

      // Sidechain Depth controls exact sub bass ducking under every kick
      sidechainBus.setDepth(next.sidechainDepth);
    };

    applyTuning(params);

    return {
      disposables,
      applyTuning,
    };
  },
};
