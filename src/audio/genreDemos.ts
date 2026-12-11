import * as Tone from 'tone';
import { GENRE_MAP } from '../data/genres';
import { GenreId, InstrumentId } from '../types/edm';
import { audioEngine } from './audioEngine';

const GENRE_INSTRUMENTS: Record<GenreId, InstrumentId[]> = {
  'cold-epic': ['reverb-piano', 'supersaw-synth', 'kick-sub'],
  'sunny-anthemic': ['reverb-piano', 'acoustic-guitar', 'supersaw-synth', 'kick-sub'],
  'emotional-future': ['supersaw-synth', 'kick-sub', 'pluck-synth'],
  'tropical-sun': ['pluck-synth', 'kick-sub'],
  'anime-sprint': ['pluck-synth', 'supersaw-synth', 'kick-sub'],
};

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

  const master = await audioEngine.ensureStarted();
  audioEngine.stopAll(false);

  const genre = GENRE_MAP[genreId];
  const bpm = genre.demoBpm;
  const barSec = (60 / bpm) * 4;
  const loopDurationSec = barSec * 4;

  const transport = Tone.getTransport();
  transport.bpm.value = bpm;
  transport.loop = true;
  transport.loopStart = 0;
  transport.loopEnd = '4m';

  const disposables: Array<{ dispose?: () => void; stop?: () => void }> = [];

  // Shared sidechain duck bus for lush EDM pumping
  const duckBus = new Tone.Gain(1).connect(master);
  const reverb = new Tone.Reverb({ decay: 2.8, wet: 0.34 }).connect(duckBus);
  disposables.push(duckBus, reverb);

  const triggerSidechain = (time: number, depth = 0.22, release = 0.22) => {
    duckBus.gain.cancelScheduledValues(time);
    duckBus.gain.setValueAtTime(depth, time);
    duckBus.gain.exponentialRampToValueAtTime(1, time + release);
  };

  if (genreId === 'cold-epic') {
    // Alan Walker Fade/Spectre vibe: 128 BPM F# minor, reverberant piano + wide supersaw lead + 4/4 kick
    const kick = new Tone.MembraneSynth({
      pitchDecay: 0.045,
      octaves: 6,
      oscillator: { type: 'sine' },
      envelope: { attack: 0.001, decay: 0.32, sustain: 0.01, release: 0.25 },
      volume: -3,
    }).connect(master);

    const clap = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.002, decay: 0.14, sustain: 0, release: 0.08 },
      volume: -12,
    });
    const clapFilter = new Tone.Filter(1800, 'bandpass').connect(master);
    clap.connect(clapFilter);

    const hat = new Tone.MetalSynth({
      envelope: { attack: 0.001, decay: 0.06, release: 0.02 },
      harmonicity: 5.1,
      modulationIndex: 28,
      resonance: 4000,
      octaves: 1.5,
      volume: -21,
    }).connect(master);

    const sub = new Tone.MonoSynth({
      oscillator: { type: 'sine' },
      envelope: { attack: 0.02, decay: 0.1, sustain: 0.9, release: 0.2 },
      volume: -8,
    }).connect(duckBus);

    const piano = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.008, decay: 1.2, sustain: 0.15, release: 1.4 },
      volume: -11,
    }).connect(reverb);

    const lead = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'fatsawtooth', count: 5, spread: 28 },
      envelope: { attack: 0.015, decay: 0.25, sustain: 0.72, release: 0.3 },
      volume: -12,
    });
    const leadFilter = new Tone.Filter(3600, 'lowpass').connect(reverb);
    lead.connect(leadFilter);

    disposables.push(kick, clap, clapFilter, hat, sub, piano, lead, leadFilter);

    // 4/4 Kick + Sidechain
    const kickLoop = new Tone.Loop((time) => {
      kick.triggerAttackRelease('C1', '8n', time);
      triggerSidechain(time, 0.25, 0.24);
    }, '4n').start(0);

    // Clap on 2 & 4
    const clapLoop = new Tone.Loop((time) => {
      clap.triggerAttackRelease('16n', time);
    }, '2n').start('4n');

    // Offbeat hat
    const hatLoop = new Tone.Loop((time) => {
      hat.triggerAttackRelease('C6', '32n', time);
    }, '4n').start('8n');

    // Chords & Sub (F#m - D - A - E)
    const chords: Array<[string, string[], string]> = [
      ['0:0:0', ['F#3', 'A3', 'C#4', 'F#4'], 'F#1'],
      ['1:0:0', ['D3', 'F#3', 'A3', 'D4'], 'D1'],
      ['2:0:0', ['A3', 'C#4', 'E4', 'A4'], 'A1'],
      ['3:0:0', ['E3', 'G#3', 'B3', 'E4'], 'E1'],
    ];
    const chordPart = new Tone.Part((time, value) => {
      piano.triggerAttackRelease(value.chord, '1m', time);
      sub.triggerAttackRelease(value.bass, '2n.', time);
    }, chords.map(([t, chord, bass]) => ({ time: t, chord, bass }))).start(0);

    // Iconic melancholic cold epic melody
    const melodyNotes: Array<[string, string, string]> = [
      ['0:0:0', 'F#5', '4n'],
      ['0:1:2', 'F#5', '8n'],
      ['0:2:0', 'A5', '4n'],
      ['0:3:0', 'E5', '4n'],
      ['1:0:0', 'D5', '2n'],
      ['1:2:0', 'F#5', '4n'],
      ['1:3:0', 'E5', '4n'],
      ['2:0:0', 'C#5', '4n.'],
      ['2:1:2', 'E5', '8n'],
      ['2:2:0', 'A5', '4n'],
      ['2:3:0', 'G#5', '4n'],
      ['3:0:0', 'E5', '2n'],
      ['3:2:0', 'C#5', '4n'],
      ['3:3:0', 'B4', '4n'],
    ];
    const melodyPart = new Tone.Part((time, v) => {
      lead.triggerAttackRelease(v.note, v.dur, time);
    }, melodyNotes.map(([t, note, dur]) => ({ time: t, note, dur }))).start(0);

    disposables.push(kickLoop, clapLoop, hatLoop, chordPart, melodyPart);
  } else if (genreId === 'sunny-anthemic') {
    // Avicii Levels/The Nights vibe: 128 BPM C major, bright syncopated piano + uplifting festival supersaw
    const kick = new Tone.MembraneSynth({
      pitchDecay: 0.04,
      octaves: 5.5,
      envelope: { attack: 0.001, decay: 0.28, sustain: 0.01, release: 0.2 },
      volume: -3,
    }).connect(master);

    const clap = new Tone.NoiseSynth({
      noise: { type: 'pink' },
      envelope: { attack: 0.002, decay: 0.12, sustain: 0, release: 0.06 },
      volume: -11,
    });
    const clapFilter = new Tone.Filter(2100, 'bandpass').connect(master);
    clap.connect(clapFilter);

    const piano = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.004, decay: 0.35, sustain: 0.12, release: 0.3 },
      volume: -8,
    }).connect(reverb);

    const lead = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'fatsawtooth', count: 4, spread: 24 },
      envelope: { attack: 0.01, decay: 0.22, sustain: 0.65, release: 0.2 },
      volume: -12,
    });
    const leadFilter = new Tone.Filter(4600, 'lowpass').connect(reverb);
    lead.connect(leadFilter);

    const bass = new Tone.MonoSynth({
      oscillator: { type: 'sawtooth' },
      filter: { Q: 2, type: 'lowpass', frequency: 420 },
      envelope: { attack: 0.01, decay: 0.2, sustain: 0.7, release: 0.15 },
      volume: -10,
    }).connect(duckBus);

    disposables.push(kick, clap, clapFilter, piano, lead, leadFilter, bass);

    const kickLoop = new Tone.Loop((time) => {
      kick.triggerAttackRelease('C1', '8n', time);
      triggerSidechain(time, 0.28, 0.22);
    }, '4n').start(0);

    const clapLoop = new Tone.Loop((time) => {
      clap.triggerAttackRelease('16n', time);
    }, '2n').start('4n');

    // Classic Avicii syncopated piano rhythm: 0, 0:1:2, 0:3:0 per bar
    const prog: Array<{ bar: number; chord: string[]; root: string }> = [
      { bar: 0, chord: ['C4', 'E4', 'G4', 'C5'], root: 'C2' },
      { bar: 1, chord: ['G3', 'B3', 'D4', 'G4'], root: 'G1' },
      { bar: 2, chord: ['A3', 'C4', 'E4', 'A4'], root: 'A1' },
      { bar: 3, chord: ['F3', 'A3', 'C4', 'F4'], root: 'F1' },
    ];
    const pianoEvents: Array<{ time: string; chord: string[]; dur: string }> = [];
    const bassEvents: Array<{ time: string; note: string }> = [];
    prog.forEach(({ bar, chord, root }) => {
      pianoEvents.push({ time: `${bar}:0:0`, chord, dur: '8n.' });
      pianoEvents.push({ time: `${bar}:1:2`, chord, dur: '8n.' });
      pianoEvents.push({ time: `${bar}:3:0`, chord, dur: '8n' });
      bassEvents.push({ time: `${bar}:0:0`, note: root });
      bassEvents.push({ time: `${bar}:2:0`, note: root });
    });

    const pianoPart = new Tone.Part((time, v) => {
      piano.triggerAttackRelease(v.chord, v.dur, time);
    }, pianoEvents).start(0);

    const bassPart = new Tone.Part((time, v) => {
      bass.triggerAttackRelease(v.note, '4n.', time);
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
    const leadPart = new Tone.Part((time, v) => {
      lead.triggerAttackRelease(v.note, v.dur, time);
    }, hook.map(([t, note, dur]) => ({ time: t, note, dur }))).start(0);

    disposables.push(kickLoop, clapLoop, pianoPart, bassPart, leadPart);
  } else if (genreId === 'emotional-future') {
    // Illenium / Seven Lions Future Bass: 146 BPM halftime, wobbling supersaw chords + huge snare on beat 3
    const kick = new Tone.MembraneSynth({
      pitchDecay: 0.06,
      octaves: 7,
      envelope: { attack: 0.001, decay: 0.42, sustain: 0.01, release: 0.28 },
      volume: -2,
    }).connect(master);

    const hugeSnare = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.002, decay: 0.28, sustain: 0.02, release: 0.22 },
      volume: -6,
    });
    const snareBody = new Tone.MembraneSynth({
      pitchDecay: 0.02,
      octaves: 2,
      envelope: { attack: 0.001, decay: 0.14, sustain: 0, release: 0.08 },
      volume: -8,
    });
    const snareReverb = new Tone.Reverb({ decay: 1.9, wet: 0.35 }).connect(master);
    hugeSnare.connect(snareReverb);
    snareBody.connect(snareReverb);

    // Wobble Supersaw Chord Stack with LFO on Lowpass Filter
    const chordFilter = new Tone.Filter(1200, 'lowpass', -12);
    chordFilter.Q.value = 2.4;
    const wobbleLfo = new Tone.LFO({
      frequency: '8n.',
      min: 520,
      max: 5200,
      type: 'sine',
    }).start();
    wobbleLfo.connect(chordFilter.frequency);
    chordFilter.connect(reverb);

    const chordSynth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'fatsawtooth', count: 6, spread: 34 },
      envelope: { attack: 0.03, decay: 0.2, sustain: 0.85, release: 0.45 },
      volume: -11,
    }).connect(chordFilter);

    const sub = new Tone.MonoSynth({
      oscillator: { type: 'sine' },
      envelope: { attack: 0.02, decay: 0.1, sustain: 0.9, release: 0.2 },
      volume: -7,
    }).connect(duckBus);

    const arp = new Tone.Synth({
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.005, decay: 0.18, sustain: 0.05, release: 0.2 },
      volume: -14,
    }).connect(reverb);

    disposables.push(kick, hugeSnare, snareBody, snareReverb, chordFilter, wobbleLfo, chordSynth, sub, arp);

    // Halftime Kick pattern
    const kickHits = ['0:0:0', '0:3:2', '1:0:0', '1:3:0', '2:0:0', '2:3:2', '3:0:0', '3:1:2'];
    const kickPart = new Tone.Part((time) => {
      kick.triggerAttackRelease('C1', '8n', time);
      triggerSidechain(time, 0.2, 0.26);
    }, kickHits).start(0);

    // Massive Halftime Snare on Beat 3 of each bar
    const snarePart = new Tone.Part((time) => {
      hugeSnare.triggerAttackRelease('8n', time);
      snareBody.triggerAttackRelease('D2', '16n', time);
    }, ['0:2:0', '1:2:0', '2:2:0', '3:2:0']).start(0);

    // Lush 7th chords: Abmaj7 - Bb6 - Cm7 - Eb
    const fbChords: Array<{ time: string; chord: string[]; bass: string }> = [
      { time: '0:0:0', chord: ['Ab3', 'C4', 'Eb4', 'G4', 'C5'], bass: 'Ab1' },
      { time: '1:0:0', chord: ['Bb3', 'D4', 'F4', 'G4', 'D5'], bass: 'Bb1' },
      { time: '2:0:0', chord: ['C4', 'Eb4', 'G4', 'Bb4', 'Eb5'], bass: 'C2' },
      { time: '3:0:0', chord: ['Eb3', 'G3', 'Bb3', 'D4', 'G4'], bass: 'Eb1' },
    ];
    const chordPart = new Tone.Part((time, v) => {
      chordSynth.triggerAttackRelease(v.chord, '2n.', time);
      sub.triggerAttackRelease(v.bass, '2n.', time);
    }, fbChords).start(0);

    const arpNotes = ['G5', 'Eb5', 'C5', 'Bb5', 'G5', 'F5', 'Eb5', 'D5'];
    let idx = 0;
    const arpLoop = new Tone.Loop((time) => {
      arp.triggerAttackRelease(arpNotes[idx % arpNotes.length], '16n', time);
      idx++;
    }, '8n').start(0);

    disposables.push(kickPart, snarePart, chordPart, arpLoop);
  } else if (genreId === 'tropical-sun') {
    // Kygo Firestone vibe: 106 BPM F major, crisp marimba/tropical pluck + finger snaps + airy pad
    const kick = new Tone.MembraneSynth({
      pitchDecay: 0.035,
      octaves: 4.5,
      envelope: { attack: 0.001, decay: 0.24, sustain: 0.01, release: 0.16 },
      volume: -5,
    }).connect(master);

    const snap = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.001, decay: 0.055, sustain: 0, release: 0.04 },
      volume: -11,
    });
    const snapFilter = new Tone.Filter(2800, 'bandpass').connect(reverb);
    snap.connect(snapFilter);

    // Tropical Marimba/Pluck synth
    const pluck = new Tone.PolySynth(Tone.FMSynth, {
      harmonicity: 2,
      modulationIndex: 3.2,
      oscillator: { type: 'sine' },
      envelope: { attack: 0.003, decay: 0.24, sustain: 0.02, release: 0.22 },
      modulation: { type: 'triangle' },
      modulationEnvelope: { attack: 0.002, decay: 0.12, sustain: 0, release: 0.1 },
      volume: -7,
    });
    const delay = new Tone.FeedbackDelay('8n.', 0.24).connect(reverb);
    pluck.connect(delay);
    pluck.connect(reverb);

    const pad = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.25, decay: 0.3, sustain: 0.65, release: 0.8 },
      volume: -17,
    }).connect(reverb);

    const bass = new Tone.MonoSynth({
      oscillator: { type: 'sine' },
      envelope: { attack: 0.01, decay: 0.2, sustain: 0.75, release: 0.2 },
      volume: -9,
    }).connect(duckBus);

    disposables.push(kick, snap, snapFilter, pluck, delay, pad, bass);

    const kickLoop = new Tone.Loop((time) => {
      kick.triggerAttackRelease('C1', '8n', time);
      triggerSidechain(time, 0.45, 0.2);
    }, '4n').start(0);

    const snapLoop = new Tone.Loop((time) => {
      snap.triggerAttackRelease('32n', time);
    }, '2n').start('4n');

    const padProg = [
      { time: '0:0:0', chord: ['D3', 'F3', 'A3', 'C4'], bass: 'D2' },
      { time: '1:0:0', chord: ['Bb2', 'D3', 'F3', 'A3'], bass: 'Bb1' },
      { time: '2:0:0', chord: ['F3', 'A3', 'C4', 'E4'], bass: 'F1' },
      { time: '3:0:0', chord: ['C3', 'E3', 'G3', 'C4'], bass: 'C2' },
    ];
    const padPart = new Tone.Part((time, v) => {
      pad.triggerAttackRelease(v.chord, '1m', time);
      bass.triggerAttackRelease(v.bass, '2n.', time);
    }, padProg).start(0);

    // Bouncy tropical pluck melody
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
    const pluckPart = new Tone.Part((time, v) => {
      pluck.triggerAttackRelease(v.note, '16n', time);
    }, tropMelody.map(([t, note]) => ({ time: t, note }))).start(0);

    disposables.push(kickLoop, snapLoop, padPart, pluckPart);
  } else {
    // anime-sprint: TheFatRat Unity / Tobu Hope vibe: 128 BPM G major, bright 8-bit square chiptune + high-density bounce
    const kick = new Tone.MembraneSynth({
      pitchDecay: 0.035,
      octaves: 5.5,
      envelope: { attack: 0.001, decay: 0.25, sustain: 0.01, release: 0.16 },
      volume: -3,
    }).connect(master);

    const snare = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.001, decay: 0.1, sustain: 0, release: 0.05 },
      volume: -11,
    });
    const snareFilter = new Tone.Filter(2400, 'highpass').connect(master);
    snare.connect(snareFilter);

    const chipLead = new Tone.Synth({
      oscillator: { type: 'square' },
      envelope: { attack: 0.004, decay: 0.12, sustain: 0.52, release: 0.08 },
      volume: -14,
    });
    const chipFilter = new Tone.Filter(5400, 'lowpass').connect(reverb);
    chipLead.connect(chipFilter);

    const bouncyBass = new Tone.MonoSynth({
      oscillator: { type: 'sawtooth' },
      filter: { type: 'lowpass', frequency: 900, Q: 2 },
      envelope: { attack: 0.005, decay: 0.14, sustain: 0.25, release: 0.1 },
      volume: -10,
    }).connect(duckBus);

    const sparkleArp = new Tone.Synth({
      oscillator: { type: 'pulse', width: 0.25 },
      envelope: { attack: 0.002, decay: 0.08, sustain: 0.1, release: 0.06 },
      volume: -20,
    }).connect(reverb);

    disposables.push(kick, snare, snareFilter, chipLead, chipFilter, bouncyBass, sparkleArp);

    const kickLoop = new Tone.Loop((time) => {
      kick.triggerAttackRelease('C1', '8n', time);
      triggerSidechain(time, 0.35, 0.18);
    }, '4n').start(0);

    const snareLoop = new Tone.Loop((time) => {
      snare.triggerAttackRelease('16n', time);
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
      bouncyBass.triggerAttackRelease(bassSeq[bIdx % bassSeq.length], '16n', time);
      bIdx++;
    }, '8n').start(0);

    // High-density triumphant anime/game lead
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
    const leadPart = new Tone.Part((time, v) => {
      chipLead.triggerAttackRelease(v.note, v.dur, time);
    }, gameMelody.map(([t, note, dur]) => ({ time: t, note, dur }))).start(0);

    const arpNotes = ['G6', 'D6', 'B5', 'D6'];
    let aIdx = 0;
    const arpLoop = new Tone.Loop((time) => {
      sparkleArp.triggerAttackRelease(arpNotes[aIdx % arpNotes.length], '32n', time);
      aIdx++;
    }, '16n').start(0);

    disposables.push(kickLoop, snareLoop, bassLoop, leadPart, arpLoop);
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
      disposeNodes(disposables);
    },
  });
}
