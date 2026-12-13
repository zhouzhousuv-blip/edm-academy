import * as Tone from 'tone';
import { GENRE_MAP } from '../data/genres';
import { GenreId, InstrumentId } from '../types/edm';
import { audioEngine } from './audioEngine';
import { createSessionBus, fadeOutAndDisposeSession, SidechainBus } from './masterBus';
import { isFolderDecoded, SAMPLE_PACK_MANIFEST } from './sampleCache';
import {
  createStudioGuitar,
  createStudioKick,
  createStudioPiano,
  createStudioPluck,
  createStudioSnare,
  createStudioSubBass,
  createStudioSupersawStack,
  DisposableLike,
} from './soundFactories';

const GENRE_INSTRUMENTS: Record<GenreId, InstrumentId[]> = {
  'cold-epic': ['reverb-piano', 'supersaw-synth', 'kick-sub'],
  'sunny-anthemic': ['reverb-piano', 'acoustic-guitar', 'supersaw-synth', 'kick-sub'],
  'emotional-future': ['supersaw-synth', 'kick-sub', 'pluck-synth'],
  'tropical-sun': ['pluck-synth', 'acoustic-guitar', 'kick-sub'],
  'anime-sprint': ['pluck-synth', 'supersaw-synth', 'kick-sub'],
};

let genreRequestToken = 0;

export async function playGenreDemo(genreId: GenreId): Promise<void> {
  const current = audioEngine.getState();
  if (current.sourceKind === 'genre' && current.sourceId === genreId) {
    if (current.isPlaying) {
      audioEngine.pauseCurrentToneSession();
    } else if (current.isPaused) {
      await audioEngine.resumeCurrentToneSession();
    }
    return;
  }

  // Cancel any in-flight async sampler load before stopping previous session
  genreRequestToken++;

  await audioEngine.ensureStarted();
  audioEngine.stopAll(false);

  const requestToken = ++genreRequestToken;
  const stopGen = audioEngine.getStopGeneration();
  const isCancelled = () =>
    requestToken !== genreRequestToken || audioEngine.getStopGeneration() !== stopGen;

  const genre = GENRE_MAP[genreId];
  const needsPiano = genreId === 'cold-epic' || genreId === 'sunny-anthemic';
  const needsGuitar = genreId === 'sunny-anthemic' || genreId === 'tropical-sun';
  const needsDecodeWait =
    (needsPiano && !isFolderDecoded('piano', SAMPLE_PACK_MANIFEST.piano)) ||
    (needsGuitar && !isFolderDecoded('guitar-acoustic', SAMPLE_PACK_MANIFEST['guitar-acoustic']));
  if (needsDecodeWait) {
    audioEngine.setLoadingSession(
      'genre',
      genreId,
      `${genre.name}（${genre.demoBpm} BPM）`,
      `${genre.englishName} · 正在解码原声采样…`
    );
  }
  const bpm = genre.demoBpm;
  const barSec = (60 / bpm) * 4;
  const loopDurationSec = barSec * 4;

  const transport = Tone.getTransport();
  transport.bpm.value = bpm;
  transport.loop = true;
  transport.loopStart = 0;
  transport.loopEnd = '4m';

  const sessionBus = createSessionBus();
  const sidechainBus = new SidechainBus(sessionBus, { depth: 0.76, releaseSec: 0.2 });
  const disposables: DisposableLike[] = [sidechainBus];

  if (genreId === 'cold-epic') {
    // Alan Walker Fade/Spectre vibe: 128 BPM F# minor
    // Localized Salamander Grand Piano + 7-voice Dual-Layer Supersaw + Transient Kick + Triangle Sub
    sidechainBus.setDepth(0.78);
    sidechainBus.setRelease(0.22);

    const piano = await createStudioPiano(sidechainBus.input, {
      cutoffHz: 2600,
      reverbDecay: 4.6,
      reverbWet: 0.5,
      volume: -6,
      isCancelled,
    });
    disposables.push(...piano.disposables);
    if (isCancelled()) {
      fadeOutAndDisposeSession(sessionBus, disposables, 0.02);
      return;
    }

    const kick = createStudioKick(sessionBus, { volume: -2, decay: 0.3 });
    const sub = createStudioSubBass(sidechainBus.input, { cutoffHz: 180, volume: -5 });
    const supersaw = createStudioSupersawStack(sidechainBus.input, {
      cutoffHz: 5600,
      spread: 44,
      reverbDecay: 3.4,
      reverbWet: 0.34,
      volume: -11,
      subLayerVolume: -14,
    });

    const clapFilter = new Tone.Filter({ type: 'bandpass', frequency: 1950, Q: 1.1 }).connect(
      sessionBus
    );
    const clap = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.002, decay: 0.13, sustain: 0, release: 0.07 },
      volume: -12,
    }).connect(clapFilter);

    const hatHp = new Tone.Filter(7200, 'highpass').connect(sessionBus);
    const hat = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.001, decay: 0.055, sustain: 0, release: 0.025 },
      volume: -19,
    }).connect(hatHp);

    disposables.push(
      ...kick.disposables,
      ...sub.disposables,
      ...supersaw.disposables,
      clapFilter,
      clap,
      hatHp,
      hat
    );

    const kickLoop = new Tone.Loop((time) => {
      kick.trigger(time, 'C1', '8n', 1);
      sidechainBus.trigger(time);
    }, '4n').start(0);

    const clapLoop = new Tone.Loop((time) => {
      clap.triggerAttackRelease('16n', time);
    }, '2n').start('4n');

    const hatLoop = new Tone.Loop((time) => {
      hat.triggerAttackRelease('32n', time);
    }, '4n').start('8n');

    // Chords & Sub (F#m - D - A - E)
    const chords = [
      { time: '0:0:0', chord: ['F#3', 'A3', 'C#4', 'F#4'], bass: 'F#1', padBass: 'F#2' },
      { time: '1:0:0', chord: ['D3', 'F#3', 'A3', 'D4'], bass: 'D1', padBass: 'D2' },
      { time: '2:0:0', chord: ['A3', 'C#4', 'E4', 'A4'], bass: 'A1', padBass: 'A2' },
      { time: '3:0:0', chord: ['E3', 'G#3', 'B3', 'E4'], bass: 'E1', padBass: 'E2' },
    ];
    const chordPart = new Tone.Part((time, v) => {
      piano.trigger(v.chord, '1m', time, 0.78);
      supersaw.triggerChord(v.chord, v.padBass, '1m', time, 0.56);
      sub.synth.triggerAttackRelease(v.bass, '2n.', time, 0.9);
    }, chords).start(0);

    // Iconic melancholic cold epic melody
    const melodyNotes: Array<[string, string, string, number]> = [
      ['0:0:0', 'F#5', '4n', 0.9],
      ['0:1:2', 'F#5', '8n', 0.82],
      ['0:2:0', 'A5', '4n', 0.94],
      ['0:3:0', 'E5', '4n', 0.86],
      ['1:0:0', 'D5', '2n', 0.88],
      ['1:2:0', 'F#5', '4n', 0.86],
      ['1:3:0', 'E5', '4n', 0.82],
      ['2:0:0', 'C#5', '4n.', 0.9],
      ['2:1:2', 'E5', '8n', 0.84],
      ['2:2:0', 'A5', '4n', 0.95],
      ['2:3:0', 'G#5', '4n', 0.88],
      ['3:0:0', 'E5', '2n', 0.9],
      ['3:2:0', 'C#5', '4n', 0.84],
      ['3:3:0', 'B4', '4n', 0.8],
    ];
    const melodyPart = new Tone.Part(
      (time, v) => {
        supersaw.triggerLead(v.note, v.dur, time, v.vel);
      },
      melodyNotes.map(([t, note, dur, vel]) => ({ time: t, note, dur, vel }))
    ).start(0);

    disposables.push(kickLoop, clapLoop, hatLoop, chordPart, melodyPart);
  } else if (genreId === 'sunny-anthemic') {
    // Avicii Levels / The Nights vibe: 128 BPM C major
    // Localized Salamander Syncopated Piano + Acoustic Guitar Strums + Dual-Layer Euphoric Supersaw
    sidechainBus.setDepth(0.72);
    sidechainBus.setRelease(0.2);

    const [piano, guitar] = await Promise.all([
      createStudioPiano(sidechainBus.input, {
        cutoffHz: 5200,
        reverbDecay: 2.4,
        reverbWet: 0.28,
        volume: -5,
        isCancelled,
      }),
      createStudioGuitar(sidechainBus.input, {
        volume: -7,
        reverbWet: 0.22,
        isCancelled,
      }),
    ]);
    disposables.push(...piano.disposables, ...guitar.disposables);
    if (isCancelled()) {
      fadeOutAndDisposeSession(sessionBus, disposables, 0.02);
      return;
    }

    const kick = createStudioKick(sessionBus, { volume: -2, decay: 0.28 });
    const sub = createStudioSubBass(sidechainBus.input, { cutoffHz: 210, volume: -5 });
    const supersaw = createStudioSupersawStack(sidechainBus.input, {
      cutoffHz: 6800,
      spread: 42,
      reverbDecay: 2.8,
      reverbWet: 0.3,
      volume: -12,
      subLayerVolume: -15,
    });

    const clapFilter = new Tone.Filter({ type: 'bandpass', frequency: 2100, Q: 1.1 }).connect(
      sessionBus
    );
    const clap = new Tone.NoiseSynth({
      noise: { type: 'pink' },
      envelope: { attack: 0.002, decay: 0.12, sustain: 0, release: 0.06 },
      volume: -11,
    }).connect(clapFilter);

    const hatHp = new Tone.Filter(7400, 'highpass').connect(sessionBus);
    const hat = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.025 },
      volume: -19,
    }).connect(hatHp);

    disposables.push(
      ...kick.disposables,
      ...sub.disposables,
      ...supersaw.disposables,
      clapFilter,
      clap,
      hatHp,
      hat
    );

    const kickLoop = new Tone.Loop((time) => {
      kick.trigger(time, 'C1', '8n', 1);
      sidechainBus.trigger(time);
    }, '4n').start(0);

    const clapLoop = new Tone.Loop((time) => {
      clap.triggerAttackRelease('16n', time);
    }, '2n').start('4n');

    const hatLoop = new Tone.Loop((time) => {
      hat.triggerAttackRelease('32n', time);
    }, '4n').start('8n');

    // Classic Avicii syncopated piano + acoustic guitar folk strums (C -> G -> Am -> F)
    const prog: Array<{ bar: number; chord: string[]; guitarStrings: string[]; root: string }> = [
      {
        bar: 0,
        chord: ['C4', 'E4', 'G4', 'C5'],
        guitarStrings: ['C3', 'E3', 'G3', 'C4', 'E4'],
        root: 'C2',
      },
      {
        bar: 1,
        chord: ['G3', 'B3', 'D4', 'G4'],
        guitarStrings: ['G2', 'B2', 'D3', 'G3', 'B3'],
        root: 'G1',
      },
      {
        bar: 2,
        chord: ['A3', 'C4', 'E4', 'A4'],
        guitarStrings: ['A2', 'E3', 'A3', 'C4', 'E4'],
        root: 'A1',
      },
      {
        bar: 3,
        chord: ['F3', 'A3', 'C4', 'F4'],
        guitarStrings: ['F2', 'C3', 'F3', 'A3', 'C4'],
        root: 'F1',
      },
    ];

    const pianoEvents: Array<{ time: string; chord: string[]; dur: string; vel: number }> = [];
    const guitarEvents: Array<{ time: string; strings: string[]; down: boolean }> = [];
    const bassEvents: Array<{ time: string; note: string }> = [];

    prog.forEach(({ bar, chord, guitarStrings, root }) => {
      pianoEvents.push({ time: `${bar}:0:0`, chord, dur: '8n.', vel: 0.85 });
      pianoEvents.push({ time: `${bar}:1:2`, chord, dur: '8n.', vel: 0.78 });
      pianoEvents.push({ time: `${bar}:3:0`, chord, dur: '8n', vel: 0.8 });

      guitarEvents.push({ time: `${bar}:0:0`, strings: guitarStrings, down: true });
      guitarEvents.push({ time: `${bar}:2:2`, strings: guitarStrings, down: false });

      bassEvents.push({ time: `${bar}:0:0`, note: root });
      bassEvents.push({ time: `${bar}:2:0`, note: root });
    });

    const pianoPart = new Tone.Part((time, v) => {
      piano.trigger(v.chord, v.dur, time, v.vel);
    }, pianoEvents).start(0);

    const guitarPart = new Tone.Part((time, v) => {
      guitar.strum(time, v.strings, { down: v.down, dur: '8n.', vel: 0.72, spreadMs: 19 });
    }, guitarEvents).start(0);

    const bassPart = new Tone.Part((time, v) => {
      sub.synth.triggerAttackRelease(v.note, '4n.', time, 0.9);
    }, bassEvents).start(0);

    // Euphoric sunlit hook
    const hook: Array<[string, string, string]> = [
      ['0:0:0', 'E5', '8n'],
      ['0:0:2', 'G5', '8n'],
      ['0:1:2', 'C6', '4n'],
      ['0:2:2', 'B5', '8n'],
      ['0:3:0', 'G5', '8n'],
      ['1:0:0', 'D5', '4n'],
      ['1:1:2', 'G5', '8n'],
      ['1:2:0', 'A5', '8n'],
      ['1:2:2', 'B5', '4n'],
      ['2:0:0', 'C6', '4n'],
      ['2:1:2', 'B5', '8n'],
      ['2:2:0', 'A5', '8n'],
      ['2:2:2', 'G5', '8n'],
      ['2:3:0', 'E5', '8n'],
      ['3:0:0', 'A5', '4n.'],
      ['3:1:2', 'G5', '8n'],
      ['3:2:0', 'F5', '8n'],
      ['3:2:2', 'E5', '8n'],
      ['3:3:0', 'D5', '8n'],
    ];
    const leadPart = new Tone.Part(
      (time, v) => {
        supersaw.triggerLead(v.note, v.dur, time, 0.88);
      },
      hook.map(([t, note, dur]) => ({ time: t, note, dur }))
    ).start(0);

    disposables.push(kickLoop, clapLoop, hatLoop, pianoPart, guitarPart, bassPart, leadPart);
  } else if (genreId === 'emotional-future') {
    // Illenium / Seven Lions Future Bass: 146 BPM halftime
    // 7-voice Wobble Supersaw Chords + Massive Halftime Kick + Triangle Sub + Huge Snare + 3-voice Pluck Arp
    sidechainBus.setDepth(0.84);
    sidechainBus.setRelease(0.25);

    const kick = createStudioKick(sessionBus, { volume: -1, decay: 0.4, octaves: 7, distortion: 0.14 });
    const sub = createStudioSubBass(sidechainBus.input, { cutoffHz: 185, volume: -4 });
    const pluck = createStudioPluck(sidechainBus.input, { volume: -12, reverbWet: 0.3 });

    const snareReverb = new Tone.Reverb({ decay: 2.2, wet: 0.4 }).connect(sessionBus);
    const hugeSnare = createStudioSnare(snareReverb, { volume: -6 });

    // Wobble 7-voice Supersaw Chord Stack with LFO on resonant Lowpass Filter
    const chordReverb = new Tone.Reverb({ decay: 3.4, wet: 0.34 }).connect(sidechainBus.input);
    const chordDelay = new Tone.PingPongDelay({ delayTime: '8n', feedback: 0.2, wet: 0.18 }).connect(
      chordReverb
    );
    const chordChorus = new Tone.Chorus({
      frequency: 2.0,
      delayTime: 3.5,
      depth: 0.42,
      wet: 0.42,
    })
      .start()
      .connect(chordDelay);
    const chordFilter = new Tone.Filter({ type: 'lowpass', frequency: 1400, rolloff: -12, Q: 2.2 }).connect(
      chordChorus
    );
    const chordHp = new Tone.Filter({ type: 'highpass', frequency: 140, rolloff: -12 }).connect(
      chordFilter
    );
    const wobbleLfo = new Tone.LFO({
      frequency: '8n.',
      min: 520,
      max: 5800,
      type: 'sine',
    }).start();
    wobbleLfo.connect(chordFilter.frequency);

    const chordSynth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'fatsawtooth', count: 7, spread: 46 },
      envelope: { attack: 0.025, decay: 0.22, sustain: 0.85, release: 0.42 },
      volume: -11,
    }).connect(chordHp);

    disposables.push(
      ...kick.disposables,
      ...sub.disposables,
      ...pluck.disposables,
      ...hugeSnare.disposables,
      snareReverb,
      chordReverb,
      chordDelay,
      chordChorus,
      chordFilter,
      chordHp,
      wobbleLfo,
      chordSynth
    );

    const kickHits = ['0:0:0', '0:3:2', '1:0:0', '1:3:0', '2:0:0', '2:3:2', '3:0:0', '3:1:2'];
    const kickPart = new Tone.Part((time) => {
      kick.trigger(time, 'C1', '8n', 1);
      sidechainBus.trigger(time);
    }, kickHits).start(0);

    const snarePart = new Tone.Part((time) => {
      hugeSnare.trigger(time, 185, 0.96);
    }, ['0:2:0', '1:2:0', '2:2:0', '3:2:0']).start(0);

    // Lush 7th chords: Abmaj7 - Bb6 - Cm7 - Eb
    const fbChords = [
      { time: '0:0:0', chord: ['Ab3', 'C4', 'Eb4', 'G4', 'C5'], bass: 'Ab1' },
      { time: '1:0:0', chord: ['Bb3', 'D4', 'F4', 'G4', 'D5'], bass: 'Bb1' },
      { time: '2:0:0', chord: ['C4', 'Eb4', 'G4', 'Bb4', 'Eb5'], bass: 'C2' },
      { time: '3:0:0', chord: ['Eb3', 'G3', 'Bb3', 'D4', 'G4'], bass: 'Eb1' },
    ];
    const chordPart = new Tone.Part((time, v) => {
      chordSynth.triggerAttackRelease(v.chord, '2n.', time, 0.8);
      sub.synth.triggerAttackRelease(v.bass, '2n.', time, 0.92);
    }, fbChords).start(0);

    const arpNotes = ['G5', 'Eb5', 'C5', 'Bb5', 'G5', 'F5', 'Eb5', 'D5'];
    let idx = 0;
    const arpLoop = new Tone.Loop((time) => {
      pluck.synth.triggerAttackRelease(arpNotes[idx % arpNotes.length], '16n', time, 0.72);
      idx++;
    }, '8n').start(0);

    disposables.push(kickPart, snarePart, chordPart, arpLoop);
  } else if (genreId === 'tropical-sun') {
    // Kygo Firestone vibe: 106 BPM F major
    // Localized Salamander Piano + Warm Acoustic Guitar Strums + Crisp Marimba/Pluck + Triangle Sub
    sidechainBus.setDepth(0.54);
    sidechainBus.setRelease(0.2);

    const [piano, guitar] = await Promise.all([
      createStudioPiano(sidechainBus.input, {
        cutoffHz: 2400,
        reverbDecay: 3.0,
        reverbWet: 0.36,
        volume: -10,
        isCancelled,
      }),
      createStudioGuitar(sidechainBus.input, {
        volume: -8,
        reverbWet: 0.24,
        isCancelled,
      }),
    ]);
    disposables.push(...piano.disposables, ...guitar.disposables);
    if (isCancelled()) {
      fadeOutAndDisposeSession(sessionBus, disposables, 0.02);
      return;
    }

    const kick = createStudioKick(sessionBus, { volume: -4, decay: 0.24, octaves: 4.8, distortion: 0.06 });
    const sub = createStudioSubBass(sidechainBus.input, { cutoffHz: 185, volume: -6 });
    const pluck = createStudioPluck(sidechainBus.input, { volume: -10, reverbWet: 0.28, delayFeedback: 0.3 });

    const snapReverb = new Tone.Reverb({ decay: 1.4, wet: 0.32 }).connect(sessionBus);
    const snapFilter = new Tone.Filter({ type: 'bandpass', frequency: 2800, Q: 1.4 }).connect(
      snapReverb
    );
    const snap = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.001, decay: 0.055, sustain: 0, release: 0.04 },
      volume: -10,
    }).connect(snapFilter);

    // Tropical woody marimba FM layer paired with crisp Pluck
    const marimbaDelay = new Tone.PingPongDelay({ delayTime: '8n.', feedback: 0.24, wet: 0.24 }).connect(
      sidechainBus.input
    );
    const marimba = new Tone.PolySynth(Tone.FMSynth, {
      harmonicity: 2,
      modulationIndex: 3.0,
      oscillator: { type: 'sine' },
      envelope: { attack: 0.003, decay: 0.24, sustain: 0.02, release: 0.22 },
      modulation: { type: 'triangle' },
      modulationEnvelope: { attack: 0.002, decay: 0.12, sustain: 0, release: 0.1 },
      volume: -7,
    }).connect(marimbaDelay);

    disposables.push(
      ...kick.disposables,
      ...sub.disposables,
      ...pluck.disposables,
      snapReverb,
      snapFilter,
      snap,
      marimbaDelay,
      marimba
    );

    const kickLoop = new Tone.Loop((time) => {
      kick.trigger(time, 'C1', '8n', 0.92);
      sidechainBus.trigger(time);
    }, '4n').start(0);

    const snapLoop = new Tone.Loop((time) => {
      snap.triggerAttackRelease('32n', time);
    }, '2n').start('4n');

    const padProg = [
      {
        time: '0:0:0',
        chord: ['D3', 'F3', 'A3', 'C4'],
        guitar: ['D3', 'A3', 'D4', 'F4'],
        bass: 'D2',
      },
      {
        time: '1:0:0',
        chord: ['Bb2', 'D3', 'F3', 'A3'],
        guitar: ['Bb2', 'F3', 'Bb3', 'D4'],
        bass: 'Bb1',
      },
      {
        time: '2:0:0',
        chord: ['F3', 'A3', 'C4', 'E4'],
        guitar: ['F2', 'C3', 'F3', 'A3', 'C4'],
        bass: 'F1',
      },
      {
        time: '3:0:0',
        chord: ['C3', 'E3', 'G3', 'C4'],
        guitar: ['C3', 'E3', 'G3', 'C4'],
        bass: 'C2',
      },
    ];
    const padPart = new Tone.Part((time, v) => {
      piano.trigger(v.chord, '1m', time, 0.65);
      guitar.strum(time, v.guitar, { down: true, dur: '2n', vel: 0.68, spreadMs: 22 });
      sub.synth.triggerAttackRelease(v.bass, '2n.', time, 0.88);
    }, padProg).start(0);

    const tropMelody: Array<[string, string]> = [
      ['0:0:0', 'A4'],
      ['0:0:3', 'C5'],
      ['0:1:2', 'D5'],
      ['0:2:2', 'F5'],
      ['0:3:0', 'E5'],
      ['0:3:2', 'D5'],
      ['1:0:0', 'C5'],
      ['1:0:3', 'A4'],
      ['1:1:2', 'Bb4'],
      ['1:2:2', 'D5'],
      ['1:3:2', 'C5'],
      ['2:0:0', 'A4'],
      ['2:0:3', 'C5'],
      ['2:1:2', 'F5'],
      ['2:2:2', 'G5'],
      ['2:3:0', 'F5'],
      ['2:3:2', 'E5'],
      ['3:0:0', 'E5'],
      ['3:1:0', 'D5'],
      ['3:1:3', 'C5'],
      ['3:2:2', 'G4'],
      ['3:3:2', 'A4'],
    ];
    const pluckPart = new Tone.Part(
      (time, v) => {
        marimba.triggerAttackRelease(v.note, '16n', time, 0.82);
        pluck.synth.triggerAttackRelease(v.note, '16n', time, 0.62);
      },
      tropMelody.map(([t, note]) => ({ time: t, note }))
    ).start(0);

    disposables.push(kickLoop, snapLoop, padPart, pluckPart);
  } else {
    // anime-sprint: TheFatRat Unity / Tobu Hope vibe: 128 BPM G major
    // Crisp Chiptune Square + Pro 3-Voice Pluck + Transient Kick + Bouncy Octave Bass + Pro Snare
    sidechainBus.setDepth(0.68);
    sidechainBus.setRelease(0.18);

    const kick = createStudioKick(sessionBus, { volume: -2, decay: 0.25, octaves: 5.8 });
    const snare = createStudioSnare(sessionBus, { volume: -10 });
    const pluck = createStudioPluck(sidechainBus.input, { volume: -10, reverbWet: 0.24, delayFeedback: 0.26 });

    const leadReverb = new Tone.Reverb({ decay: 2.0, wet: 0.25 }).connect(sidechainBus.input);
    const chipFilter = new Tone.Filter(5800, 'lowpass').connect(leadReverb);
    const chipLead = new Tone.Synth({
      oscillator: { type: 'square' },
      envelope: { attack: 0.004, decay: 0.12, sustain: 0.5, release: 0.08 },
      volume: -14,
    }).connect(chipFilter);

    const bouncyBass = new Tone.MonoSynth({
      oscillator: { type: 'sawtooth' },
      filter: { type: 'lowpass', frequency: 920, Q: 2 },
      envelope: { attack: 0.004, decay: 0.14, sustain: 0.28, release: 0.1 },
      volume: -9,
    }).connect(sidechainBus.input);

    const subBounce = createStudioSubBass(sidechainBus.input, { cutoffHz: 190, volume: -8 });

    const sparkleArp = new Tone.Synth({
      oscillator: { type: 'pulse', width: 0.25 },
      envelope: { attack: 0.002, decay: 0.08, sustain: 0.08, release: 0.06 },
      volume: -19,
    }).connect(leadReverb);

    disposables.push(
      ...kick.disposables,
      ...snare.disposables,
      ...pluck.disposables,
      ...subBounce.disposables,
      leadReverb,
      chipFilter,
      chipLead,
      bouncyBass,
      sparkleArp
    );

    const kickLoop = new Tone.Loop((time) => {
      kick.trigger(time, 'C1', '8n', 1);
      sidechainBus.trigger(time);
    }, '4n').start(0);

    const snareLoop = new Tone.Loop((time) => {
      snare.trigger(time, 200, 0.85);
    }, '2n').start('4n');

    // High-energy octave bounce bass (G - D - Em - C)
    const bassSeq = [
      'G1', 'G2', 'G1', 'G2', 'G1', 'G2', 'G1', 'G2',
      'D1', 'D2', 'D1', 'D2', 'D1', 'D2', 'D1', 'D2',
      'E1', 'E2', 'E1', 'E2', 'E1', 'E2', 'E1', 'E2',
      'C1', 'C2', 'C1', 'C2', 'D1', 'D2', 'D1', 'D2',
    ];
    let bIdx = 0;
    const bassLoop = new Tone.Loop((time) => {
      const note = bassSeq[bIdx % bassSeq.length];
      bouncyBass.triggerAttackRelease(note, '16n', time, 0.85);
      if (bIdx % 2 === 0) {
        subBounce.synth.triggerAttackRelease(note, '8n', time, 0.85);
      }
      bIdx++;
    }, '8n').start(0);

    const gameMelody: Array<[string, string, string]> = [
      ['0:0:0', 'G5', '8n'],
      ['0:0:2', 'A5', '8n'],
      ['0:1:0', 'B5', '8n'],
      ['0:1:2', 'D6', '8n'],
      ['0:2:0', 'B5', '16n'],
      ['0:2:1', 'C6', '16n'],
      ['0:2:2', 'B5', '8n'],
      ['0:3:0', 'A5', '8n'],
      ['0:3:2', 'G5', '8n'],

      ['1:0:0', 'F#5', '8n'],
      ['1:0:2', 'G5', '8n'],
      ['1:1:0', 'A5', '8n'],
      ['1:1:2', 'D6', '4n'],
      ['1:2:2', 'C6', '8n'],
      ['1:3:0', 'B5', '8n'],
      ['1:3:2', 'A5', '8n'],

      ['2:0:0', 'G5', '8n'],
      ['2:0:2', 'B5', '8n'],
      ['2:1:0', 'E6', '8n'],
      ['2:1:2', 'D6', '8n'],
      ['2:2:0', 'B5', '8n'],
      ['2:2:2', 'A5', '8n'],
      ['2:3:0', 'G5', '8n'],
      ['2:3:2', 'A5', '8n'],

      ['3:0:0', 'C6', '8n'],
      ['3:0:2', 'B5', '8n'],
      ['3:1:0', 'A5', '8n'],
      ['3:1:2', 'G5', '8n'],
      ['3:2:0', 'A5', '8n'],
      ['3:2:2', 'B5', '8n'],
      ['3:3:0', 'D6', '4n'],
    ];
    const leadPart = new Tone.Part(
      (time, v) => {
        chipLead.triggerAttackRelease(v.note, v.dur, time, 0.82);
        pluck.synth.triggerAttackRelease(v.note, v.dur, time, 0.72);
      },
      gameMelody.map(([t, note, dur]) => ({ time: t, note, dur }))
    ).start(0);

    const arpNotes = ['G6', 'D6', 'B5', 'D6'];
    let aIdx = 0;
    const arpLoop = new Tone.Loop((time) => {
      sparkleArp.triggerAttackRelease(arpNotes[aIdx % arpNotes.length], '32n', time, 0.65);
      aIdx++;
    }, '16n').start(0);

    disposables.push(kickLoop, snareLoop, bassLoop, leadPart, arpLoop);
  }

  if (isCancelled()) {
    fadeOutAndDisposeSession(sessionBus, disposables, 0.02);
    return;
  }

  transport.start('+0.05');

  audioEngine.registerSession({
    sourceKind: 'genre',
    sourceId: genreId,
    title: `${genre.name} · 4 小节循环 Demo`,
    subtitle: `${genre.englishName} · ${genre.scaleColor}`,
    bpm,
    durationSec: loopDurationSec,
    loop: true,
    instruments: GENRE_INSTRUMENTS[genreId],
    canTogglePause: true,
    onStop: () => {
      fadeOutAndDisposeSession(sessionBus, disposables, 0.05);
    },
  });
}
