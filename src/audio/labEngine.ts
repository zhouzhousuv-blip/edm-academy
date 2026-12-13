import * as Tone from 'tone';
import { ClimaxStageDef, ClimaxStageId, InstrumentId, LabSwitchesState } from '../types/edm';
import { audioEngine } from './audioEngine';
import { createSessionBus, fadeOutAndDisposeSession, SidechainBus } from './masterBus';
import {
  createStudioKick,
  createStudioPiano,
  createStudioSnare,
  createStudioSubBass,
  createStudioSupersawStack,
  DisposableLike,
} from './soundFactories';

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

// Mutable live switches state for real-time toggling without restarting audio
let liveSwitches: LabSwitchesState = {
  kick: true,
  supersaw: false,
  sidechain: false,
  snareRoll: false,
  riser: false,
};

let activeLabRefs: {
  kickGain?: Tone.Gain;
  supersawGain?: Tone.Gain;
  snareGain?: Tone.Gain;
  riserGain?: Tone.Gain;
  sidechainBus?: SidechainBus;
} = {};

let labRequestToken = 0;

function smoothSwitchGain(gainNode: Tone.Gain | undefined, target: number, rampSec = 0.04) {
  if (!gainNode) return;
  const now = Tone.immediate();
  const rawParam = (gainNode.gain as unknown as { _param?: AudioParam })._param;
  const cur =
    rawParam && Number.isFinite(rawParam.value) ? rawParam.value : gainNode.gain.value;
  gainNode.gain.cancelScheduledValues(0);
  gainNode.gain.setValueAtTime(cur, now);
  gainNode.gain.linearRampToValueAtTime(target, now + rampSec);
}

export function updateLabSwitchesLive(next: LabSwitchesState) {
  liveSwitches = { ...next };
  smoothSwitchGain(activeLabRefs.kickGain, next.kick ? 1 : 0, 0.035);
  smoothSwitchGain(activeLabRefs.supersawGain, next.supersaw ? 1 : 0, 0.045);
  smoothSwitchGain(activeLabRefs.snareGain, next.snareRoll ? 1 : 0, 0.035);
  smoothSwitchGain(activeLabRefs.riserGain, next.riser ? 1 : 0, 0.05);
  if (activeLabRefs.sidechainBus) {
    activeLabRefs.sidechainBus.setDepth(next.sidechain ? 0.86 : 0);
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

  labRequestToken++;

  await audioEngine.ensureStarted();
  audioEngine.stopAll(false);

  const requestToken = ++labRequestToken;
  const stopGen = audioEngine.getStopGeneration();
  const isCancelled = () =>
    requestToken !== labRequestToken || audioEngine.getStopGeneration() !== stopGen;

  const bpm = 128;
  const loopDurationSec = (60 / bpm) * 4 * 4; // 4 bars = 7.5s
  const transport = Tone.getTransport();
  transport.bpm.value = bpm;
  transport.loop = true;
  transport.loopStart = 0;
  transport.loopEnd = '4m';

  const sessionBus = createSessionBus();
  const sidechainBus = new SidechainBus(sessionBus, {
    depth: liveSwitches.sidechain ? 0.86 : 0,
    releaseSec: 0.24,
  });

  const kickGain = new Tone.Gain(liveSwitches.kick ? 1 : 0).connect(sessionBus);
  const supersawGain = new Tone.Gain(liveSwitches.supersaw ? 1 : 0).connect(sidechainBus.input);
  const snareGain = new Tone.Gain(liveSwitches.snareRoll ? 1 : 0).connect(sessionBus);
  const riserGain = new Tone.Gain(liveSwitches.riser ? 1 : 0).connect(sessionBus);

  const disposables: DisposableLike[] = [
    sidechainBus,
    kickGain,
    supersawGain,
    snareGain,
    riserGain,
  ];

  // Warm localized Salamander Grand Piano harmony bed so user always hears studio-grade chords
  const pianoBed = await createStudioPiano(sidechainBus.input, {
    cutoffHz: 2500,
    reverbDecay: 3.4,
    reverbWet: 0.42,
    volume: -9,
    isCancelled,
  });
  disposables.push(...pianoBed.disposables);
  if (isCancelled()) {
    fadeOutAndDisposeSession(sessionBus, disposables, 0.02);
    return;
  }

  activeLabRefs = { kickGain, supersawGain, snareGain, riserGain, sidechainBus };

  // 1. Pro Transient Kick + subtle Triangle Sub pulse
  const kick = createStudioKick(kickGain, { volume: -2, decay: 0.3 });
  const kickSub = createStudioSubBass(sidechainBus.input, { cutoffHz: 180, volume: -9 });
  const kickSubGate = new Tone.Gain(liveSwitches.kick ? 1 : 0);
  // Route kickSub cleanly through kickGain so muting Kick mutes low-end pulse together
  kickSub.synth.disconnect();
  const kickSubLp = new Tone.Filter({ type: 'lowpass', frequency: 180, rolloff: -12 }).connect(
    kickGain
  );
  kickSub.synth.connect(kickSubLp);

  // 2. Pro Dual-Layer 7-Voice Supersaw Stack
  const supersaw = createStudioSupersawStack(supersawGain, {
    cutoffHz: 6200,
    spread: 45,
    reverbDecay: 3.0,
    reverbWet: 0.3,
    volume: -10,
    subLayerVolume: -13,
  });

  // 3. Pro Roll Snare (Membrane 190Hz + Bandpass 1500-4500Hz Noise)
  const snareReverb = new Tone.Reverb({ decay: 1.6, wet: 0.25 }).connect(snareGain);
  const snare = createStudioSnare(snareReverb, { volume: -9 });

  // 4. Pro White Noise Riser (Resonant Bandpass Q=2.8 sweeping 220 -> 9500Hz + Reverb)
  const riserReverb = new Tone.Reverb({ decay: 2.4, wet: 0.32 }).connect(riserGain);
  const riserFilter = new Tone.Filter({ type: 'bandpass', frequency: 220, Q: 2.8 }).connect(
    riserReverb
  );
  const riserNoise = new Tone.Noise('white').connect(riserFilter);
  riserNoise.volume.value = -10;
  riserNoise.start();

  disposables.push(
    ...kick.disposables,
    ...kickSub.disposables,
    kickSubGate,
    kickSubLp,
    ...supersaw.disposables,
    ...snare.disposables,
    snareReverb,
    riserReverb,
    riserFilter,
    riserNoise
  );

  // Quarter-note Kick + Live Sidechain pump via unified SidechainBus
  const beatLoop = new Tone.Loop((time) => {
    kick.trigger(time, 'C1', '8n', 1);
    sidechainBus.trigger(time);
  }, '4n').start(0);

  // Riser sweep resets cleanly every 4 bars (220Hz -> 9500Hz)
  const riserLoop = new Tone.Loop((time) => {
    riserFilter.frequency.cancelScheduledValues(time);
    riserFilter.frequency.setValueAtTime(220, time);
    riserFilter.frequency.exponentialRampToValueAtTime(9500, time + loopDurationSec * 0.94);
  }, '4m').start(0);

  // Chord progression (Am - F - C - G)
  const chords = [
    {
      time: '0:0:0',
      piano: ['A3', 'C4', 'E4'],
      saw: ['A3', 'E4', 'A4', 'C5', 'E5'],
      lowSaw: 'A2',
      sub: 'A1',
    },
    {
      time: '1:0:0',
      piano: ['F3', 'A3', 'C4'],
      saw: ['F3', 'C4', 'F4', 'A4', 'C5'],
      lowSaw: 'F2',
      sub: 'F1',
    },
    {
      time: '2:0:0',
      piano: ['C4', 'E4', 'G4'],
      saw: ['C4', 'G4', 'C5', 'E5', 'G5'],
      lowSaw: 'C3',
      sub: 'C2',
    },
    {
      time: '3:0:0',
      piano: ['G3', 'B3', 'D4'],
      saw: ['G3', 'D4', 'G4', 'B4', 'D5'],
      lowSaw: 'G2',
      sub: 'G1',
    },
  ];
  const chordPart = new Tone.Part((time, v) => {
    pianoBed.trigger(v.piano, '1m', time, 0.72);
    supersaw.triggerChord(v.saw, v.lowSaw, '2n.', time, 0.78);
    kickSub.synth.triggerAttackRelease(v.sub, '2n.', time, 0.78);
  }, chords).start(0);

  // Accelerating snare roll pattern across 4 bars (2n -> 4n -> 8n -> 16n)
  const rollEvents = [
    '0:0:0', '0:2:0',
    '1:0:0', '1:1:0', '1:2:0', '1:3:0',
    '2:0:0', '2:0:2', '2:1:0', '2:1:2', '2:2:0', '2:2:2', '2:3:0', '2:3:2',
    '3:0:0', '3:0:1', '3:0:2', '3:0:3',
    '3:1:0', '3:1:1', '3:1:2', '3:1:3',
    '3:2:0', '3:2:1', '3:2:2', '3:2:3',
    '3:3:0', '3:3:1', '3:3:2', '3:3:3',
  ];
  const snarePart = new Tone.Part(
    (time, v) => {
      snare.trigger(time, 190 + v.idx * 7, Math.min(1, 0.52 + v.idx * 0.016));
    },
    rollEvents.map((t, i) => ({ time: t, idx: i }))
  ).start(0);

  disposables.push(beatLoop, riserLoop, chordPart, snarePart);

  transport.start('+0.05');

  audioEngine.registerSession({
    sourceKind: 'lab-switches',
    sourceId: 'term-switches',
    title: '互动实验室 · 实时混音循环',
    subtitle: '点击下方 5 个开关，边听边感受每个元素的作用',
    bpm,
    durationSec: loopDurationSec,
    loop: true,
    instruments: getLabSwitchInstruments(liveSwitches),
    canTogglePause: true,
    onStop: () => {
      activeLabRefs = {};
      fadeOutAndDisposeSession(sessionBus, disposables, 0.05);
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

  labRequestToken++;

  await audioEngine.ensureStarted();
  audioEngine.stopAll(false);

  const requestToken = ++labRequestToken;
  const stopGen = audioEngine.getStopGeneration();
  const isCancelled = () =>
    requestToken !== labRequestToken || audioEngine.getStopGeneration() !== stopGen;

  // 120 BPM => 1 beat = 0.5s, 1 bar = 2.0s, 8 bars = EXACTLY 16.0 seconds!
  // Intro: 0..4s | Build-up: 4..7.5s | Pause: 7.5..8.0s | Drop: 8..16s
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

  const sessionBus = createSessionBus();
  const sidechainBus = new SidechainBus(sessionBus, { depth: 0.84, releaseSec: 0.22 });
  const disposables: DisposableLike[] = [sidechainBus];

  // Localized Salamander Grand Piano for Intro & Build-up chords
  const piano = await createStudioPiano(sidechainBus.input, {
    cutoffHz: 2600,
    reverbDecay: 4.8,
    reverbWet: 0.52,
    volume: -4,
    isCancelled,
  });
  disposables.push(...piano.disposables);
  if (isCancelled()) {
    fadeOutAndDisposeSession(sessionBus, disposables, 0.02);
    return;
  }

  // Pro Drop Kit & Melodic Stack
  const kick = createStudioKick(sessionBus, { volume: -1, decay: 0.32, octaves: 6.5 });
  const sub = createStudioSubBass(sidechainBus.input, { cutoffHz: 180, volume: -5 });
  const supersaw = createStudioSupersawStack(sidechainBus.input, {
    cutoffHz: 6600,
    spread: 45,
    reverbDecay: 3.2,
    reverbWet: 0.32,
    volume: -10,
    subLayerVolume: -13,
  });

  const clapFilter = new Tone.Filter({ type: 'bandpass', frequency: 2000, Q: 1.1 }).connect(
    sessionBus
  );
  const clap = new Tone.NoiseSynth({
    noise: { type: 'white' },
    envelope: { attack: 0.001, decay: 0.12, sustain: 0, release: 0.05 },
    volume: -11,
  }).connect(clapFilter);

  const hatHp = new Tone.Filter(7200, 'highpass').connect(sessionBus);
  const hat = new Tone.NoiseSynth({
    noise: { type: 'white' },
    envelope: { attack: 0.001, decay: 0.055, sustain: 0, release: 0.025 },
    volume: -18,
  }).connect(hatHp);

  // Build-up Pro Snare Roll + Resonant Q=2.8 White Noise Riser + 2-Octave Pitch Riser
  const riserReverb = new Tone.Reverb({ decay: 2.5, wet: 0.35 }).connect(sessionBus);
  const snare = createStudioSnare(riserReverb, { volume: -9 });

  const riserFilter = new Tone.Filter({ type: 'bandpass', frequency: 220, Q: 2.8 }).connect(
    riserReverb
  );
  const riserNoise = new Tone.Noise('white').connect(riserFilter);
  riserNoise.volume.value = -24;

  const pitchRiser = new Tone.Synth({
    oscillator: { type: 'sawtooth' },
    envelope: { attack: 0.12, decay: 0.1, sustain: 0.85, release: 0.05 },
    volume: -18,
  }).connect(riserReverb);

  // Delicate chime breath for the Pause vacuum moment
  const pauseReverb = new Tone.Reverb({ decay: 2.0, wet: 0.45 }).connect(sessionBus);
  const pauseAir = new Tone.Synth({
    oscillator: { type: 'sine' },
    envelope: { attack: 0.01, decay: 0.18, sustain: 0, release: 0.15 },
    volume: -20,
  }).connect(pauseReverb);

  disposables.push(
    ...kick.disposables,
    ...sub.disposables,
    ...supersaw.disposables,
    clapFilter,
    clap,
    hatHp,
    hat,
    riserReverb,
    ...snare.disposables,
    riserFilter,
    riserNoise,
    pitchRiser,
    pauseReverb,
    pauseAir
  );

  // === STAGE 1: INTRO (0.0s - 4.0s) ===
  const introNotes: Array<[number, string | string[], string, number]> = [
    [0.0, ['A2', 'E3', 'A3', 'E4'], '2n', 0.74],
    [0.5, 'C5', '4n', 0.8],
    [1.0, 'E5', '4n', 0.84],
    [1.5, 'D5', '4n', 0.72],
    [2.0, ['F2', 'C3', 'F3', 'C4'], '2n', 0.74],
    [2.5, 'A4', '4n', 0.78],
    [3.0, 'C5', '4n', 0.84],
    [3.5, 'B4', '4n', 0.7],
  ];
  introNotes.forEach(([sec, note, dur, vel]) => {
    transport.schedule((time) => {
      piano.trigger(note, dur, time, vel);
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
      snare.trigger(time, 190 + idx * 18, Math.min(1, 0.58 + idx * 0.036));
    }, sec);
  });

  // Resonant white noise sweep (220Hz -> 9500Hz) + 2-octave pitch riser during 4.0s -> 7.45s
  transport.schedule((time) => {
    try {
      riserNoise.start(time);
    } catch {
      // already started on loop
    }
    riserFilter.frequency.cancelScheduledValues(time);
    riserFilter.frequency.setValueAtTime(220, time);
    riserFilter.frequency.exponentialRampToValueAtTime(9500, time + 3.45);
    riserNoise.volume.cancelScheduledValues(time);
    riserNoise.volume.setValueAtTime(-22, time);
    riserNoise.volume.linearRampToValueAtTime(-6, time + 3.45);

    pitchRiser.triggerAttack('C3', time);
    pitchRiser.frequency.cancelScheduledValues(time);
    pitchRiser.frequency.setValueAtTime(Tone.Frequency('C3').toFrequency(), time);
    pitchRiser.frequency.exponentialRampToValueAtTime(
      Tone.Frequency('C5').toFrequency(),
      time + 3.45
    );
  }, 4.0);

  // Ascending Salamander Piano tension chords during Build-up
  const buildupChords: Array<[number, string[], number]> = [
    [4.0, ['C4', 'G4', 'C5'], 0.78],
    [5.0, ['D4', 'A4', 'D5'], 0.82],
    [6.0, ['E4', 'B4', 'E5'], 0.86],
    [7.0, ['E4', 'G#4', 'B4', 'E5'], 0.9],
  ];
  buildupChords.forEach(([sec, chord, vel]) => {
    transport.schedule((time) => {
      piano.trigger(chord, '4n', time, vel);
    }, sec);
  });

  // === STAGE 3: PAUSE (7.5s - 8.0s) ===
  transport.schedule((time) => {
    try {
      riserNoise.stop(time);
    } catch {
      // ignore
    }
    try {
      pitchRiser.triggerRelease(time);
    } catch {
      // ignore
    }
    pauseAir.triggerAttackRelease('E6', '16n', time);
  }, 7.5);

  // === STAGE 4: DROP (8.0s - 16.0s) ===
  for (let i = 0; i < 16; i++) {
    const sec = 8.0 + i * 0.5;
    transport.schedule((time) => {
      kick.trigger(time, 'C1', '8n', 1);
      sidechainBus.trigger(time);
    }, sec);

    transport.schedule((time) => {
      hat.triggerAttackRelease('32n', time);
    }, sec + 0.25);

    if (i % 2 === 1) {
      transport.schedule((time) => {
        clap.triggerAttackRelease('16n', time);
      }, sec);
    }
  }

  // Drop chords & bass (Am - F - C - G, 2s each)
  const dropProg: Array<[number, string[], string, string]> = [
    [8.0, ['A3', 'E4', 'A4', 'C5', 'E5'], 'A2', 'A1'],
    [10.0, ['F3', 'C4', 'F4', 'A4', 'C5'], 'F2', 'F1'],
    [12.0, ['C4', 'G4', 'C5', 'E5', 'G5'], 'C3', 'C2'],
    [14.0, ['G3', 'D4', 'G4', 'B4', 'D5'], 'G2', 'G1'],
  ];
  dropProg.forEach(([sec, chord, lowSaw, bass]) => {
    transport.schedule((time) => {
      supersaw.triggerChord(chord, lowSaw, '1m', time, 0.74);
      sub.synth.triggerAttackRelease(bass, '2n.', time, 0.92);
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
      supersaw.triggerLead(note, dur, time, 0.92);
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
      fadeOutAndDisposeSession(sessionBus, disposables, 0.05);
    },
  });
}
