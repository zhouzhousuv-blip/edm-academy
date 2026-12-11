import * as Tone from 'tone';
import { ClimaxStageDef, ClimaxStageId, InstrumentId, LabSwitchesState } from '../types/edm';
import { audioEngine } from './audioEngine';

function getLabSwitchInstruments(s: LabSwitchesState): InstrumentId[] {
  const list: InstrumentId[] = [];
  if (s.kick) list.push('kick-sub');
  if (s.supersaw) list.push('supersaw-synth');
  if (s.snareRoll || s.riser) list.push('riser-snare');
  if (list.length === 0) list.push('reverb-piano');
  return list;
}

function getClimaxInstrumentsAt(sec: number): InstrumentId[] {
  if (sec < 4) return ['reverb-piano'];
  if (sec < 7.5) return ['reverb-piano', 'riser-snare'];
  if (sec < 8) return [];
  return ['kick-sub', 'supersaw-synth'];
}

export const CLIMAX_STAGES: ClimaxStageDef[] = [
  {
    id: 'intro',
    label: '前奏 Intro',
    englishLabel: 'Intro',
    startSec: 0,
    endSec: 4,
    color: '#38BDF8',
    description: '孤冷钢琴独奏定调，保留大面积留白，给听众建立情绪记忆点。',
    energyLevel: '低能量 · 情绪铺垫',
  },
  {
    id: 'buildup',
    label: '蓄力 Build-up',
    englishLabel: 'Build-up',
    startSec: 4,
    endSec: 7.5,
    color: '#F59E0B',
    description: '军鼓滚奏不断加速 + 白噪声扫频直线上扬，像过山车爬上最高点。',
    energyLevel: '能量陡升 · 张力拉满',
  },
  {
    id: 'pause',
    label: '半拍留白 Pause',
    englishLabel: 'Pre-Drop Pause',
    startSec: 7.5,
    endSec: 8,
    color: '#E8ECF2',
    description: '所有鼓点和噪声骤停半拍！一瞬间真空静默，让下一秒爆发威力翻倍。',
    energyLevel: '瞬间真空 · 屏息引爆',
  },
  {
    id: 'drop',
    label: '爆发 Drop',
    englishLabel: 'Drop',
    startSec: 8,
    endSec: 16,
    color: '#A855F7',
    description: '底鼓 + 超低音 + 侧链超锯齿主音全火力倾泻，全曲最爽的高潮释放！',
    energyLevel: '峰值爆表 · 全力释放',
  },
];

function disposeNodes(nodes: Array<{ dispose?: () => void; stop?: () => void }>) {
  for (const node of nodes) {
    try {
      node.stop?.();
    } catch {
      // ignore
    }
    try {
      node.dispose?.();
    } catch {
      // ignore
    }
  }
}

// Mutable live switches state for real-time toggling without restarting audio
let liveSwitches: LabSwitchesState = {
  kick: true,
  supersaw: false,
  sidechain: false,
  snareRoll: false,
  riser: false,
};

let activeLabGainRefs: {
  kickGain?: Tone.Gain;
  supersawGain?: Tone.Gain;
  snareGain?: Tone.Gain;
  riserGain?: Tone.Gain;
} = {};

export function updateLabSwitchesLive(next: LabSwitchesState) {
  liveSwitches = { ...next };
  if (activeLabGainRefs.kickGain) {
    activeLabGainRefs.kickGain.gain.rampTo(next.kick ? 1 : 0, 0.04);
  }
  if (activeLabGainRefs.supersawGain) {
    activeLabGainRefs.supersawGain.gain.rampTo(next.supersaw ? 1 : 0, 0.05);
  }
  if (activeLabGainRefs.snareGain) {
    activeLabGainRefs.snareGain.gain.rampTo(next.snareRoll ? 1 : 0, 0.04);
  }
  if (activeLabGainRefs.riserGain) {
    activeLabGainRefs.riserGain.gain.rampTo(next.riser ? 1 : 0, 0.06);
  }
  if (audioEngine.getState().sourceKind === 'lab-switches') {
    audioEngine.updateActiveInstruments(getLabSwitchInstruments(next));
  }
}

export async function toggleLabSwitchesPlayback(initialState: LabSwitchesState): Promise<void> {
  liveSwitches = { ...initialState };
  const current = audioEngine.getState();
  if (current.sourceKind === 'lab-switches') {
    if (current.isPlaying) {
      audioEngine.pauseCurrentToneSession();
    } else if (current.isPaused) {
      await audioEngine.resumeCurrentToneSession();
    }
    return;
  }

  const master = await audioEngine.ensureStarted();
  audioEngine.stopAll(false);

  const bpm = 128;
  const loopDurationSec = (60 / bpm) * 4 * 4; // 4 bars = 7.5s
  const transport = Tone.getTransport();
  transport.bpm.value = bpm;
  transport.loop = true;
  transport.loopStart = 0;
  transport.loopEnd = '4m';

  const disposables: Array<{ dispose?: () => void; stop?: () => void }> = [];

  const kickGain = new Tone.Gain(liveSwitches.kick ? 1 : 0).connect(master);
  const sidechainBus = new Tone.Gain(1).connect(master);
  const supersawGain = new Tone.Gain(liveSwitches.supersaw ? 1 : 0).connect(sidechainBus);
  const snareGain = new Tone.Gain(liveSwitches.snareRoll ? 1 : 0).connect(master);
  const riserGain = new Tone.Gain(liveSwitches.riser ? 1 : 0).connect(master);

  activeLabGainRefs = { kickGain, supersawGain, snareGain, riserGain };

  const reverb = new Tone.Reverb({ decay: 2.3, wet: 0.3 }).connect(sidechainBus);

  // Subtle constant warm chord bed so user always hears reference harmony
  const warmPad = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: 'triangle' },
    envelope: { attack: 0.05, decay: 0.4, sustain: 0.65, release: 0.5 },
    volume: -17,
  }).connect(reverb);

  // 1. Kick
  const kick = new Tone.MembraneSynth({
    pitchDecay: 0.045,
    octaves: 6,
    envelope: { attack: 0.001, decay: 0.32, sustain: 0.01, release: 0.22 },
    volume: -2,
  }).connect(kickGain);

  // 2. Supersaw Lead + Chords
  const sawFilter = new Tone.Filter(4800, 'lowpass').connect(supersawGain);
  const supersaw = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: 'fatsawtooth', count: 6, spread: 32 },
    envelope: { attack: 0.01, decay: 0.2, sustain: 0.82, release: 0.28 },
    volume: -10,
  }).connect(sawFilter);

  // 3. Snare Roll
  const snareFilter = new Tone.Filter(1900, 'highpass').connect(snareGain);
  const snareNoise = new Tone.NoiseSynth({
    noise: { type: 'white' },
    envelope: { attack: 0.001, decay: 0.08, sustain: 0, release: 0.04 },
    volume: -9,
  }).connect(snareFilter);
  const snareBody = new Tone.MembraneSynth({
    pitchDecay: 0.02,
    octaves: 1.5,
    envelope: { attack: 0.001, decay: 0.07, sustain: 0, release: 0.04 },
    volume: -11,
  }).connect(snareGain);

  // 4. White Noise Riser
  const riserFilter = new Tone.Filter(300, 'bandpass').connect(riserGain);
  riserFilter.Q.value = 1.8;
  const riserNoise = new Tone.Noise('white').connect(riserFilter);
  riserNoise.volume.value = -10;
  riserNoise.start();

  disposables.push(
    kickGain,
    sidechainBus,
    supersawGain,
    snareGain,
    riserGain,
    reverb,
    warmPad,
    kick,
    sawFilter,
    supersaw,
    snareFilter,
    snareNoise,
    snareBody,
    riserFilter,
    riserNoise
  );

  // Quarter-note Kick + Live Sidechain pump!
  const beatLoop = new Tone.Loop((time) => {
    kick.triggerAttackRelease('C1', '8n', time);
    sidechainBus.gain.cancelScheduledValues(time);
    if (liveSwitches.sidechain) {
      sidechainBus.gain.setValueAtTime(0.14, time);
      sidechainBus.gain.exponentialRampToValueAtTime(1, time + 0.28);
    } else {
      sidechainBus.gain.setValueAtTime(1, time);
    }
  }, '4n').start(0);

  // Riser sweep resets every 4 bars
  const riserLoop = new Tone.Loop((time) => {
    riserFilter.frequency.cancelScheduledValues(time);
    riserFilter.frequency.setValueAtTime(280, time);
    riserFilter.frequency.exponentialRampToValueAtTime(7600, time + loopDurationSec * 0.94);
  }, '4m').start(0);

  // Chord progression (Am - F - C - G)
  const chords = [
    { time: '0:0:0', pad: ['A3', 'C4', 'E4'], saw: ['A3', 'E4', 'A4', 'C5', 'E5'] },
    { time: '1:0:0', pad: ['F3', 'A3', 'C4'], saw: ['F3', 'C4', 'F4', 'A4', 'C5'] },
    { time: '2:0:0', pad: ['C4', 'E4', 'G4'], saw: ['C4', 'G4', 'C5', 'E5', 'G5'] },
    { time: '3:0:0', pad: ['G3', 'B3', 'D4'], saw: ['G3', 'D4', 'G4', 'B4', 'D5'] },
  ];
  const chordPart = new Tone.Part((time, v) => {
    warmPad.triggerAttackRelease(v.pad, '1m', time);
    supersaw.triggerAttackRelease(v.saw, '2n.', time);
  }, chords).start(0);

  // Snare roll pattern across 4 bars (progressively denser)
  const rollEvents = [
    '0:0:0', '0:2:0',
    '1:0:0', '1:1:0', '1:2:0', '1:3:0',
    '2:0:0', '2:0:2', '2:1:0', '2:1:2', '2:2:0', '2:2:2', '2:3:0', '2:3:2',
    '3:0:0', '3:0:1', '3:0:2', '3:0:3',
    '3:1:0', '3:1:1', '3:1:2', '3:1:3',
    '3:2:0', '3:2:1', '3:2:2', '3:2:3',
    '3:3:0', '3:3:1', '3:3:2', '3:3:3',
  ];
  const snarePart = new Tone.Part((time, v) => {
    snareNoise.triggerAttackRelease('32n', time);
    snareBody.triggerAttackRelease(185 + v.idx * 8, '32n', time);
  }, rollEvents.map((t, i) => ({ time: t, idx: i }))).start(0);

  disposables.push(beatLoop, riserLoop, chordPart, snarePart);

  transport.start('+0.05');

  audioEngine.registerSession({
    sourceKind: 'lab-switches',
    sourceId: 'term-switches',
    title: '术语开关实验室 · 实时混音循环',
    subtitle: '点击下方 5 个开关，边听边感受每个元素的作用',
    bpm,
    durationSec: loopDurationSec,
    loop: true,
    instruments: getLabSwitchInstruments(liveSwitches),
    canTogglePause: true,
    onStop: () => {
      activeLabGainRefs = {};
      disposeNodes(disposables);
    },
  });
}

// ---- 16-Second 4-Stage Climax Breakdown Player ----

export async function playClimaxBreakdown(mode: 'full' | ClimaxStageId): Promise<void> {
  const sessionKey = `climax:${mode}`;
  const current = audioEngine.getState();
  if (current.sourceKind === 'lab-climax' && current.sourceId === sessionKey) {
    if (current.isPlaying) {
      audioEngine.pauseCurrentToneSession();
    } else if (current.isPaused) {
      await audioEngine.resumeCurrentToneSession();
    }
    return;
  }

  const master = await audioEngine.ensureStarted();
  audioEngine.stopAll(false);

  // 120 BPM => 1 beat = 0.5s, 1 bar = 2.0s, 8 bars = EXACTLY 16.0 seconds!
  // Intro: 0..4s (bars 0-2)
  // Build-up: 4..7.5s (bars 2-3.75)
  // Pause: 7.5..8.0s (last beat of bar 3 = 0.5s dramatic half-beat/beat silence)
  // Drop: 8..16s (bars 4-8)
  const bpm = 120;
  const stageDef = mode === 'full' ? null : CLIMAX_STAGES.find((s) => s.id === mode)!;
  const loopStartSec = stageDef ? stageDef.startSec : 0;
  const loopEndSec = stageDef ? stageDef.endSec : 16;

  const transport = Tone.getTransport();
  transport.bpm.value = bpm;
  transport.loop = true;
  transport.loopStart = loopStartSec;
  transport.loopEnd = loopEndSec;
  transport.seconds = loopStartSec;

  const disposables: Array<{ dispose?: () => void; stop?: () => void }> = [];

  const duckBus = new Tone.Gain(1).connect(master);
  const reverb = new Tone.Reverb({ decay: 3.0, wet: 0.36 }).connect(duckBus);

  const piano = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: 'triangle' },
    envelope: { attack: 0.008, decay: 1.1, sustain: 0.15, release: 1.2 },
    volume: -8,
  }).connect(reverb);

  const kick = new Tone.MembraneSynth({
    pitchDecay: 0.045,
    octaves: 6,
    envelope: { attack: 0.001, decay: 0.32, sustain: 0.01, release: 0.22 },
    volume: -2,
  }).connect(master);

  const sub = new Tone.MonoSynth({
    oscillator: { type: 'sine' },
    envelope: { attack: 0.015, decay: 0.1, sustain: 0.88, release: 0.15 },
    volume: -6,
  }).connect(duckBus);

  const sawFilter = new Tone.Filter(5000, 'lowpass').connect(reverb);
  const supersaw = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: 'fatsawtooth', count: 6, spread: 34 },
    envelope: { attack: 0.012, decay: 0.22, sustain: 0.78, release: 0.25 },
    volume: -10,
  }).connect(sawFilter);

  const clapFilter = new Tone.Filter(2000, 'bandpass').connect(master);
  const clap = new Tone.NoiseSynth({
    noise: { type: 'white' },
    envelope: { attack: 0.001, decay: 0.12, sustain: 0, release: 0.05 },
    volume: -11,
  }).connect(clapFilter);

  const hat = new Tone.MetalSynth({
    envelope: { attack: 0.001, decay: 0.05, release: 0.02 },
    volume: -21,
  }).connect(master);

  // Build-up Snare & Riser
  const snareFilter = new Tone.Filter(2100, 'highpass').connect(master);
  const snareNoise = new Tone.NoiseSynth({
    noise: { type: 'white' },
    envelope: { attack: 0.001, decay: 0.08, sustain: 0, release: 0.03 },
    volume: -9,
  }).connect(snareFilter);
  const snareTone = new Tone.MembraneSynth({
    pitchDecay: 0.02,
    octaves: 1.5,
    envelope: { attack: 0.001, decay: 0.07, sustain: 0, release: 0.03 },
    volume: -10,
  }).connect(master);

  const riserFilter = new Tone.Filter(280, 'bandpass').connect(master);
  riserFilter.Q.value = 1.6;
  const riserNoise = new Tone.Noise('white').connect(riserFilter);
  riserNoise.volume.value = -24;

  // Tiny chime breath for the Pause moment so looping Pause alone still gives tactile feedback
  const pauseAir = new Tone.Synth({
    oscillator: { type: 'sine' },
    envelope: { attack: 0.01, decay: 0.18, sustain: 0, release: 0.15 },
    volume: -20,
  }).connect(reverb);

  disposables.push(
    duckBus,
    reverb,
    piano,
    kick,
    sub,
    sawFilter,
    supersaw,
    clapFilter,
    clap,
    hat,
    snareFilter,
    snareNoise,
    snareTone,
    riserFilter,
    riserNoise,
    pauseAir
  );

  // === STAGE 1: INTRO (0.0s - 4.0s) ===
  const introNotes: Array<[number, string | string[], string]> = [
    [0.0, ['A3', 'E4', 'A4'], '2n'],
    [0.5, 'C5', '4n'],
    [1.0, 'E5', '4n'],
    [1.5, 'D5', '4n'],
    [2.0, ['F3', 'C4', 'F4'], '2n'],
    [2.5, 'A4', '4n'],
    [3.0, 'C5', '4n'],
    [3.5, 'B4', '4n'],
  ];
  introNotes.forEach(([sec, note, dur]) => {
    transport.schedule((time) => {
      piano.triggerAttackRelease(note, dur, time);
    }, sec);
  });

  // === STAGE 2: BUILD-UP (4.0s - 7.5s) ===
  const buildupSnares = [
    4.0, 4.5, 5.0, 5.5,
    6.0, 6.25, 6.5, 6.75,
    7.0, 7.125, 7.25, 7.375,
  ];
  buildupSnares.forEach((sec, idx) => {
    transport.schedule((time) => {
      snareNoise.triggerAttackRelease('32n', time);
      snareTone.triggerAttackRelease(180 + idx * 20, '32n', time);
    }, sec);
  });

  // Rising white noise sweep during 4.0s -> 7.48s
  transport.schedule((time) => {
    try {
      riserNoise.start(time);
    } catch {
      // already started on loop
    }
    riserFilter.frequency.cancelScheduledValues(time);
    riserFilter.frequency.setValueAtTime(280, time);
    riserFilter.frequency.exponentialRampToValueAtTime(8400, time + 3.45);
    riserNoise.volume.cancelScheduledValues(time);
    riserNoise.volume.setValueAtTime(-24, time);
    riserNoise.volume.linearRampToValueAtTime(-6, time + 3.45);
  }, 4.0);

  // Rising piano octave push during Build-up
  const buildupChords: Array<[number, string[]]> = [
    [4.0, ['C4', 'G4', 'C5']],
    [5.0, ['D4', 'A4', 'D5']],
    [6.0, ['E4', 'B4', 'E5']],
    [7.0, ['E4', 'G#4', 'B4', 'E5']],
  ];
  buildupChords.forEach(([sec, chord]) => {
    transport.schedule((time) => {
      piano.triggerAttackRelease(chord, '4n', time);
    }, sec);
  });

  // === STAGE 3: PAUSE (7.5s - 8.0s) ===
  transport.schedule((time) => {
    try {
      riserNoise.stop(time);
    } catch {
      // ignore
    }
    // Subtle vacuum drop chime on 7.5s then pure silence!
    pauseAir.triggerAttackRelease('E6', '16n', time);
  }, 7.5);

  // === STAGE 4: DROP (8.0s - 16.0s) ===
  // 16 quarter-note kicks from 8.0s to 15.5s (every 0.5s)
  for (let i = 0; i < 16; i++) {
    const sec = 8.0 + i * 0.5;
    transport.schedule((time) => {
      kick.triggerAttackRelease('C1', '8n', time);
      duckBus.gain.cancelScheduledValues(time);
      duckBus.gain.setValueAtTime(0.16, time);
      duckBus.gain.exponentialRampToValueAtTime(1, time + 0.25);
    }, sec);

    // Offbeat hat
    transport.schedule((time) => {
      hat.triggerAttackRelease('C6', '32n', time);
    }, sec + 0.25);

    // Clap on beats 2 & 4
    if (i % 2 === 1) {
      transport.schedule((time) => {
        clap.triggerAttackRelease('16n', time);
      }, sec);
    }
  }

  // Drop chords & bass (Am - F - C - G, 2s each)
  const dropProg: Array<[number, string[], string]> = [
    [8.0, ['A3', 'E4', 'A4', 'C5', 'E5'], 'A1'],
    [10.0, ['F3', 'C4', 'F4', 'A4', 'C5'], 'F1'],
    [12.0, ['C4', 'G4', 'C5', 'E5', 'G5'], 'C2'],
    [14.0, ['G3', 'D4', 'G4', 'B4', 'D5'], 'G1'],
  ];
  dropProg.forEach(([sec, chord, bass]) => {
    transport.schedule((time) => {
      supersaw.triggerAttackRelease(chord, '1m', time);
      sub.triggerAttackRelease(bass, '2n.', time);
    }, sec);
  });

  // Soaring Drop Melody
  const dropMelody: Array<[number, string, string]> = [
    [8.0, 'E5', '4n'],
    [8.75, 'E5', '8n'],
    [9.0, 'G5', '4n'],
    [9.5, 'E5', '4n'],
    [10.0, 'C5', '2n'],
    [11.0, 'D5', '4n'],
    [11.5, 'E5', '4n'],
    [12.0, 'G5', '4n.'],
    [12.75, 'A5', '8n'],
    [13.0, 'C6', '4n'],
    [13.5, 'B5', '4n'],
    [14.0, 'G5', '2n'],
    [15.0, 'E5', '4n'],
    [15.5, 'D5', '4n'],
  ];
  dropMelody.forEach(([sec, note, dur]) => {
    transport.schedule((time) => {
      supersaw.triggerAttackRelease(note, dur, time);
    }, sec);
  });

  transport.start('+0.05', loopStartSec);

  const label = stageDef
    ? `高潮拆解 · 单段循环：${stageDef.label}`
    : '高潮波形拆解 · 16 秒完整连播';
  const subTitle = stageDef
    ? stageDef.description
    : 'Intro (0–4s) → Build-up (4–7.5s) → Pause (7.5–8s) → Drop (8–16s)';

  audioEngine.registerSession({
    sourceKind: 'lab-climax',
    sourceId: sessionKey,
    title: label,
    subtitle: subTitle,
    bpm,
    durationSec: 16,
    loop: true,
    canTogglePause: true,
    getDynamicInstruments: getClimaxInstrumentsAt,
    getTimeSec: () => {
      const s = transport.seconds;
      if (stageDef) {
        const span = stageDef.endSec - stageDef.startSec;
        if (span <= 0) return stageDef.startSec;
        return stageDef.startSec + (((s - stageDef.startSec) % span) + span) % span;
      }
      return ((s % 16) + 16) % 16;
    },
    onStop: () => {
      disposeNodes(disposables);
    },
  });
}
