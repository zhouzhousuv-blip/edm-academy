import * as Tone from 'tone';
import { INSTRUMENT_MAP } from '../data/instruments';
import { InstrumentId } from '../types/edm';
import { audioEngine } from './audioEngine';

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

export async function playInstrumentDemo(
  instrumentId: InstrumentId,
  withDrums: boolean,
  forceRestart = false
): Promise<void> {
  const sessionKey = `${instrumentId}:${withDrums ? 'drums' : 'solo'}`;
  const current = audioEngine.getState();
  if (!forceRestart && current.sourceKind === 'instrument' && current.sourceId === sessionKey) {
    if (current.isPlaying) {
      audioEngine.pauseCurrentToneSession();
    } else if (current.isPaused) {
      await audioEngine.resumeCurrentToneSession();
    }
    return;
  }

  const master = await audioEngine.ensureStarted();
  audioEngine.stopAll(false);

  const info = INSTRUMENT_MAP[instrumentId];
  const bpm = 128;
  const durationSec = 3.75; // exact 2 bars at 128 BPM (1.875s * 2)

  const transport = Tone.getTransport();
  transport.bpm.value = bpm;
  transport.loop = false;

  const disposables: Array<{ dispose?: () => void; stop?: () => void }> = [];

  // Optional 128 BPM backing drums (four-on-the-floor kick + clap + hat)
  const duckBus = new Tone.Gain(1).connect(master);
  disposables.push(duckBus);

  if (withDrums && instrumentId !== 'kick-sub') {
    const kick = new Tone.MembraneSynth({
      pitchDecay: 0.04,
      octaves: 5.5,
      envelope: { attack: 0.001, decay: 0.26, sustain: 0.01, release: 0.18 },
      volume: -4,
    }).connect(master);

    const clap = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.002, decay: 0.11, sustain: 0, release: 0.06 },
      volume: -13,
    });
    const clapFilter = new Tone.Filter(2000, 'bandpass').connect(master);
    clap.connect(clapFilter);

    const hat = new Tone.MetalSynth({
      envelope: { attack: 0.001, decay: 0.05, release: 0.02 },
      volume: -22,
    }).connect(master);

    const kickLoop = new Tone.Loop((time) => {
      kick.triggerAttackRelease('C1', '8n', time);
      duckBus.gain.cancelScheduledValues(time);
      duckBus.gain.setValueAtTime(0.32, time);
      duckBus.gain.exponentialRampToValueAtTime(1, time + 0.2);
    }, '4n').start(0);

    const clapLoop = new Tone.Loop((time) => {
      clap.triggerAttackRelease('16n', time);
    }, '2n').start('4n');

    const hatLoop = new Tone.Loop((time) => {
      hat.triggerAttackRelease('C6', '32n', time);
    }, '4n').start('8n');

    disposables.push(kick, clap, clapFilter, hat, kickLoop, clapLoop, hatLoop);
  }

  if (instrumentId === 'reverb-piano') {
    const bigReverb = new Tone.Reverb({ decay: 4.4, wet: 0.56 }).connect(duckBus);
    const piano = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.006, decay: 1.4, sustain: 0.12, release: 1.8 },
      volume: -7,
    }).connect(bigReverb);
    disposables.push(bigReverb, piano);

    const notes: Array<[string, string | string[], string]> = [
      ['0:0:0', ['F#3', 'C#4', 'F#4'], '2n'],
      ['0:0:2', 'A4', '4n'],
      ['0:1:2', 'F#5', '4n'],
      ['0:2:2', 'E5', '4n'],
      ['0:3:2', 'C#5', '4n'],
      ['1:0:0', ['D3', 'A3', 'D4'], '2n'],
      ['1:0:2', 'F#4', '4n'],
      ['1:1:2', 'A5', '4n'],
      ['1:2:2', 'E5', '2n'],
    ];
    const part = new Tone.Part((time, v) => {
      piano.triggerAttackRelease(v.note, v.dur, time);
    }, notes.map(([t, note, dur]) => ({ time: t, note, dur }))).start(0);
    disposables.push(part);
  } else if (instrumentId === 'acoustic-guitar') {
    const bodyFilter = new Tone.Filter(3400, 'lowpass').connect(duckBus);
    const reverb = new Tone.Reverb({ decay: 1.4, wet: 0.22 }).connect(bodyFilter);
    const guitar = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'sawtooth' },
      envelope: { attack: 0.004, decay: 0.48, sustain: 0.05, release: 0.35 },
      volume: -11,
    }).connect(reverb);
    disposables.push(bodyFilter, reverb, guitar);

    // Strum chords by slightly staggering each string (16ms apart) for realistic acoustic strumming!
    const triggerStrum = (time: number, strings: string[], down = true) => {
      const ordered = down ? strings : [...strings].reverse();
      ordered.forEach((n, i) => {
        guitar.triggerAttackRelease(n, '4n', time + i * 0.015);
      });
    };

    const strums: Array<[string, string[], boolean]> = [
      ['0:0:0', ['C3', 'G3', 'C4', 'E4', 'G4'], true],
      ['0:1:0', ['C3', 'G3', 'C4', 'E4', 'G4'], true],
      ['0:1:2', ['C3', 'G3', 'C4', 'E4', 'G4'], false],
      ['0:2:2', ['G2', 'D3', 'G3', 'B3', 'D4'], false],
      ['0:3:0', ['G2', 'D3', 'G3', 'B3', 'D4'], true],
      ['1:0:0', ['A2', 'E3', 'A3', 'C4', 'E4'], true],
      ['1:1:0', ['A2', 'E3', 'A3', 'C4', 'E4'], true],
      ['1:1:2', ['A2', 'E3', 'A3', 'C4', 'E4'], false],
      ['1:2:2', ['F2', 'C3', 'F3', 'A3', 'C4'], false],
      ['1:3:0', ['F2', 'C3', 'F3', 'A3', 'C4'], true],
    ];
    const part = new Tone.Part((time, v) => {
      triggerStrum(time, v.strings, v.down);
    }, strums.map(([t, strings, down]) => ({ time: t, strings, down }))).start(0);
    disposables.push(part);
  } else if (instrumentId === 'supersaw-synth') {
    const chorus = new Tone.Chorus(3.2, 2.5, 0.5).start().connect(duckBus);
    const reverb = new Tone.Reverb({ decay: 2.2, wet: 0.3 }).connect(chorus);
    const filter = new Tone.Filter(5200, 'lowpass').connect(reverb);
    const supersaw = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'fatsawtooth', count: 7, spread: 36 },
      envelope: { attack: 0.012, decay: 0.2, sustain: 0.8, release: 0.32 },
      volume: -10,
    }).connect(filter);
    disposables.push(chorus, reverb, filter, supersaw);

    const phrase: Array<[string, string[], string]> = [
      ['0:0:0', ['C4', 'G4', 'C5', 'E5'], '4n.'],
      ['0:1:2', ['C4', 'G4', 'C5', 'G5'], '8n'],
      ['0:2:0', ['G3', 'D4', 'G4', 'B5'], '4n'],
      ['0:3:0', ['G3', 'D4', 'G4', 'A5'], '4n'],
      ['1:0:0', ['A3', 'E4', 'A4', 'C6'], '4n.'],
      ['1:1:2', ['A3', 'E4', 'A4', 'B5'], '8n'],
      ['1:2:0', ['F3', 'C4', 'F4', 'G5'], '2n'],
    ];
    const part = new Tone.Part((time, v) => {
      supersaw.triggerAttackRelease(v.notes, v.dur, time);
    }, phrase.map(([t, notes, dur]) => ({ time: t, notes, dur }))).start(0);
    disposables.push(part);
  } else if (instrumentId === 'pluck-synth') {
    const delay = new Tone.FeedbackDelay('8n.', 0.28).connect(duckBus);
    const reverb = new Tone.Reverb({ decay: 1.6, wet: 0.25 }).connect(delay);
    const pluck = new Tone.PolySynth(Tone.MonoSynth, {
      oscillator: { type: 'sawtooth' },
      filter: { type: 'lowpass', Q: 3.5, frequency: 400 },
      filterEnvelope: {
        attack: 0.002,
        decay: 0.16,
        sustain: 0.05,
        release: 0.12,
        baseFrequency: 320,
        octaves: 4,
      },
      envelope: { attack: 0.002, decay: 0.2, sustain: 0.02, release: 0.14 },
      volume: -9,
    }).connect(reverb);
    disposables.push(delay, reverb, pluck);

    const notes: Array<[string, string]> = [
      ['0:0:0', 'E5'],
      ['0:0:2', 'G5'],
      ['0:1:0', 'C6'],
      ['0:1:2', 'B5'],
      ['0:2:0', 'G5'],
      ['0:2:2', 'E5'],
      ['0:3:0', 'D5'],
      ['0:3:2', 'G5'],
      ['1:0:0', 'A5'],
      ['1:0:2', 'C6'],
      ['1:1:0', 'E6'],
      ['1:1:2', 'D6'],
      ['1:2:0', 'C6'],
      ['1:2:2', 'G5'],
      ['1:3:0', 'A5'],
      ['1:3:2', 'C6'],
    ];
    const part = new Tone.Part((time, v) => {
      pluck.triggerAttackRelease(v.note, '16n', time);
    }, notes.map(([t, note]) => ({ time: t, note }))).start(0);
    disposables.push(part);
  } else if (instrumentId === 'kick-sub') {
    const kick = new Tone.MembraneSynth({
      pitchDecay: 0.05,
      octaves: 6.5,
      oscillator: { type: 'sine' },
      envelope: { attack: 0.001, decay: 0.34, sustain: 0.01, release: 0.24 },
      volume: -2,
    }).connect(master);

    const sub = new Tone.MonoSynth({
      oscillator: { type: 'sine' },
      envelope: { attack: 0.015, decay: 0.1, sustain: 0.9, release: 0.18 },
      volume: -5,
    }).connect(duckBus);

    disposables.push(kick, sub);

    const kickLoop = new Tone.Loop((time) => {
      kick.triggerAttackRelease('C1', '8n', time);
      duckBus.gain.cancelScheduledValues(time);
      duckBus.gain.setValueAtTime(0.18, time);
      duckBus.gain.exponentialRampToValueAtTime(1, time + 0.18);
    }, '4n').start(0);

    const subPart = new Tone.Part((time, v) => {
      sub.triggerAttackRelease(v.note, '2n.', time);
    }, [
      { time: '0:0:0', note: 'F1' },
      { time: '0:2:0', note: 'G1' },
      { time: '1:0:0', note: 'A1' },
      { time: '1:2:0', note: 'E1' },
    ]).start(0);

    disposables.push(kickLoop, subPart);

    if (withDrums) {
      const clap = new Tone.NoiseSynth({
        noise: { type: 'white' },
        envelope: { attack: 0.002, decay: 0.11, sustain: 0, release: 0.06 },
        volume: -12,
      });
      const clapFilter = new Tone.Filter(1900, 'bandpass').connect(master);
      clap.connect(clapFilter);
      const hat = new Tone.MetalSynth({
        envelope: { attack: 0.001, decay: 0.05, release: 0.02 },
        volume: -21,
      }).connect(master);
      const clapLoop = new Tone.Loop((time) => clap.triggerAttackRelease('16n', time), '2n').start('4n');
      const hatLoop = new Tone.Loop((time) => hat.triggerAttackRelease('C6', '32n', time), '4n').start('8n');
      disposables.push(clap, clapFilter, hat, clapLoop, hatLoop);
    }
  } else if (instrumentId === 'orchestral-strings') {
    const hall = new Tone.Reverb({ decay: 4.0, wet: 0.48 }).connect(duckBus);
    const warmFilter = new Tone.Filter(2400, 'lowpass').connect(hall);
    const strings = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'fatsawtooth', count: 5, spread: 24 },
      envelope: { attack: 0.42, decay: 0.3, sustain: 0.85, release: 1.1 },
      volume: -11,
    }).connect(warmFilter);
    disposables.push(hall, warmFilter, strings);

    const part = new Tone.Part((time, v) => {
      strings.triggerAttackRelease(v.chord, v.dur, time);
    }, [
      { time: '0:0:0', chord: ['C3', 'G3', 'C4', 'E4', 'G4'], dur: '1m' },
      { time: '1:0:0', chord: ['G2', 'D3', 'B3', 'D4', 'A4'], dur: '2n' },
      { time: '1:2:0', chord: ['A2', 'E3', 'C4', 'E4', 'B4'], dur: '2n' },
    ]).start(0);
    disposables.push(part);
  } else if (instrumentId === 'riser-snare') {
    // 2-bar Build-up: rising white noise filter sweep + pitch riser + accelerating snare roll!
    const noiseFilter = new Tone.Filter(260, 'bandpass').connect(master);
    noiseFilter.Q.value = 1.6;
    const noise = new Tone.Noise('white').connect(noiseFilter);
    noise.volume.value = -16;

    const pitchRiser = new Tone.Synth({
      oscillator: { type: 'sawtooth' },
      envelope: { attack: 0.1, decay: 0.1, sustain: 0.8, release: 0.2 },
      volume: -18,
    }).connect(master);

    const snareNoise = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.001, decay: 0.085, sustain: 0, release: 0.04 },
      volume: -10,
    });
    const snareFilter = new Tone.Filter(2200, 'highpass').connect(master);
    snareNoise.connect(snareFilter);

    const snareTone = new Tone.MembraneSynth({
      pitchDecay: 0.02,
      octaves: 1.5,
      envelope: { attack: 0.001, decay: 0.08, sustain: 0, release: 0.04 },
      volume: -11,
    }).connect(master);

    disposables.push(noiseFilter, noise, pitchRiser, snareNoise, snareFilter, snareTone);

    transport.scheduleOnce((time) => {
      noise.start(time);
      noiseFilter.frequency.setValueAtTime(260, time);
      noiseFilter.frequency.exponentialRampToValueAtTime(8800, time + 3.2);
      noise.volume.setValueAtTime(-22, time);
      noise.volume.linearRampToValueAtTime(-6, time + 3.2);
      noise.stop(time + 3.35);

      pitchRiser.triggerAttack('C3', time);
      pitchRiser.frequency.exponentialRampToValueAtTime(Tone.Frequency('C6').toFrequency(), time + 3.2);
      pitchRiser.triggerRelease(time + 3.25);
    }, 0);

    // Accelerating snare roll: 4n -> 8n -> 16n -> 32n before cutoff!
    const snareTimes = [
      '0:0:0', '0:1:0', '0:2:0', '0:3:0',
      '1:0:0', '1:0:2', '1:1:0', '1:1:2',
      '1:2:0', '1:2:1', '1:2:2', '1:2:3',
      '1:3:0', '1:3:0.5', '1:3:1', '1:3:1.5', '1:3:2',
    ];
    const snarePart = new Tone.Part((time, v) => {
      snareNoise.triggerAttackRelease('32n', time);
      const pitch = 190 + v.idx * 14;
      snareTone.triggerAttackRelease(pitch, '32n', time);
    }, snareTimes.map((t, i) => ({ time: t, idx: i }))).start(0);
    disposables.push(snarePart);
  }

  // Finish cleanly into paused/replayable state (keeping green waveform & icon)
  const stopEventId = transport.scheduleOnce(() => {
    Tone.getDraw().schedule(() => {
      if (audioEngine.getState().sourceId === sessionKey && audioEngine.getState().isPlaying) {
        audioEngine.finishOneShot();
      }
    }, Tone.now());
  }, durationSec + 0.15);

  transport.start('+0.05');

  const usedInstruments: InstrumentId[] =
    withDrums && instrumentId !== 'kick-sub'
      ? [instrumentId, 'kick-sub']
      : [instrumentId];

  audioEngine.registerSession({
    sourceKind: 'instrument',
    sourceId: sessionKey,
    title: `${info.name}（${withDrums ? '带鼓点试听' : '单音色试听'}）`,
    subtitle: `${info.englishName} · ${info.persona}`,
    bpm,
    durationSec,
    loop: false,
    instruments: usedInstruments,
    canTogglePause: true,
    onReplay: () => playInstrumentDemo(instrumentId, withDrums, true),
    onStop: () => {
      try {
        transport.clear(stopEventId);
      } catch {
        // ignore
      }
      disposeNodes(disposables);
    },
  });
}
