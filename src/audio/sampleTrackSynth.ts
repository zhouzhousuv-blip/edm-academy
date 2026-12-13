/**
 * Generates a realistic 24-second, 128 BPM Melodic EDM WAV File in-memory via OfflineAudioContext.
 * Structure: Intro (0–6s) -> Build-up (6–11.25s) -> Pre-Drop Pause (11.25–12s) -> Drop (12–24s)
 * Used when the user clicks "生成内置 128 BPM 电音示例试测" so they can test real decoding/analysis immediately.
 */

function encodeWavFromAudioBuffer(buffer: AudioBuffer): ArrayBuffer {
  const numChannels = 1;
  const sampleRate = buffer.sampleRate;
  const samples = buffer.getChannelData(0);
  const bytesPerSample = 2;
  const dataSize = samples.length * bytesPerSample;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
  view.setUint16(32, numChannels * bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return arrayBuffer;
}

export async function synthesizeSampleEdmWavFile(
  variant: 'edm128' | 'future140' = 'edm128'
): Promise<File> {
  const isVariantB = variant === 'future140';
  const bpm = isVariantB ? 140 : 128;
  const beat = 60 / bpm;
  const totalBeats = isVariantB ? 64 : 64;
  const durationSec = beat * totalBeats; // 30.0s (128 BPM) or 27.43s (140 BPM)
  const sampleRate = 22050;
  const offline = new OfflineAudioContext(1, Math.ceil(durationSec * sampleRate), sampleRate);

  const master = offline.createGain();
  // Slightly different loudness on variant B so A/B Loudness Auto-Leveling is audibly demonstrable
  master.gain.value = isVariantB ? 0.58 : 0.85;
  master.connect(offline.destination);

  // Helper: schedule simple piano note
  const playPiano = (start: number, freq: number, dur: number, vol = 0.16) => {
    const osc = offline.createOscillator();
    const g = offline.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, start);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(vol, start + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  };

  // Helper: schedule punchy EDM kick
  const playKick = (start: number, vol = 0.65) => {
    const osc = offline.createOscillator();
    const g = offline.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, start);
    osc.frequency.exponentialRampToValueAtTime(44, start + 0.09);
    g.gain.setValueAtTime(vol, start);
    g.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
    osc.connect(g);
    g.connect(master);
    osc.start(start);
    osc.stop(start + 0.3);
  };

  // Helper: white noise buffer
  const noiseBuf = offline.createBuffer(1, sampleRate * 8, sampleRate);
  const noiseCh = noiseBuf.getChannelData(0);
  for (let i = 0; i < noiseCh.length; i++) noiseCh[i] = Math.random() * 2 - 1;

  // 1. INTRO (Bars 0-4: 0..7.5s) — quiet melodic piano
  const introFreqs = [440, 523.25, 659.25, 587.33, 349.23, 440, 523.25, 493.88];
  for (let i = 0; i < 16; i++) {
    playPiano(i * beat, introFreqs[i % introFreqs.length], beat * 1.4, 0.14);
  }

  // 2. BUILD-UP (Bars 4-8: 7.5..14.53s) — accelerating snare + rising noise sweep
  const buildupStart = 16 * beat; // 7.5s
  const buildupEnd = 31 * beat; // 14.53125s
  const riserSrc = offline.createBufferSource();
  riserSrc.buffer = noiseBuf;
  const riserFilter = offline.createBiquadFilter();
  riserFilter.type = 'bandpass';
  riserFilter.Q.value = 1.5;
  riserFilter.frequency.setValueAtTime(300, buildupStart);
  riserFilter.frequency.exponentialRampToValueAtTime(7500, buildupEnd);
  const riserGain = offline.createGain();
  riserGain.gain.setValueAtTime(0.02, buildupStart);
  riserGain.gain.linearRampToValueAtTime(0.42, buildupEnd);
  riserGain.gain.setValueAtTime(0.0001, buildupEnd + 0.02);
  riserSrc.connect(riserFilter);
  riserFilter.connect(riserGain);
  riserGain.connect(master);
  riserSrc.start(buildupStart);
  riserSrc.stop(buildupEnd + 0.05);

  const scheduleSnare = (t: number, vol: number) => {
    const s = offline.createBufferSource();
    s.buffer = noiseBuf;
    const hp = offline.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;
    const g = offline.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    s.connect(hp);
    hp.connect(g);
    g.connect(master);
    s.start(t);
    s.stop(t + 0.09);
  };

  for (let b = 0; b < 8; b++) scheduleSnare(buildupStart + b * beat, 0.2);
  for (let b = 0; b < 8; b++) scheduleSnare(buildupStart + 8 * beat + b * (beat / 2), 0.27);
  for (let b = 0; b < 12; b++) scheduleSnare(buildupStart + 12 * beat + b * (beat / 4), 0.34);

  // 3. DROP (Bars 8-16: 15.0..30.0s) — 4/4 Kick + Deep Sub + Sidechained Supersaw!
  const dropStart = 32 * beat; // 15.0s
  const sidechainGain = offline.createGain();
  sidechainGain.gain.setValueAtTime(1, dropStart);
  sidechainGain.connect(master);

  const dropFilter = offline.createBiquadFilter();
  dropFilter.type = 'lowpass';
  dropFilter.frequency.value = 4800;
  dropFilter.connect(sidechainGain);

  for (let b = 0; b < 32; b++) {
    const t = dropStart + b * beat;
    playKick(t, 0.68);
    // Sidechain pump every beat!
    sidechainGain.gain.setValueAtTime(0.14, t);
    sidechainGain.gain.exponentialRampToValueAtTime(1.0, t + beat * 0.65);

    // Offbeat crisp hi-hat
    const hat = offline.createBufferSource();
    hat.buffer = noiseBuf;
    const hp = offline.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6200;
    const hg = offline.createGain();
    hg.gain.setValueAtTime(0.16, t + beat * 0.5);
    hg.gain.exponentialRampToValueAtTime(0.001, t + beat * 0.5 + 0.05);
    hat.connect(hp);
    hp.connect(hg);
    hg.connect(master);
    hat.start(t + beat * 0.5);
    hat.stop(t + beat * 0.5 + 0.06);
  }

  // Thick detuned Supersaw Chords + Sub Bass across 8 bars of Drop
  const chords = [
    [220, 261.63, 329.63, 440, 659.25], // Am
    [174.61, 220, 261.63, 349.23, 523.25], // F
    [261.63, 329.63, 392, 523.25, 659.25], // C
    [196, 246.94, 293.66, 392, 587.33], // G
  ];
  const subs = [55, 43.65, 65.41, 49];

  for (let bar = 0; bar < 8; bar++) {
    const t = dropStart + bar * beat * 4;
    const dur = beat * 3.92;
    const notes = chords[bar % 4];

    // Supersaw layer (detuned sawtooth pair per note)
    notes.forEach((f) => {
      [-9, 9].forEach((detune) => {
        const osc = offline.createOscillator();
        const g = offline.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, t);
        osc.detune.setValueAtTime(detune, t);
        g.gain.setValueAtTime(0.055, t);
        g.gain.setValueAtTime(0.055, t + dur - 0.05);
        g.gain.linearRampToValueAtTime(0.001, t + dur);
        osc.connect(g);
        g.connect(dropFilter);
        osc.start(t);
        osc.stop(t + dur + 0.02);
      });
    });

    // Sub bass
    const subOsc = offline.createOscillator();
    const subG = offline.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(subs[bar % 4], t);
    subG.gain.setValueAtTime(0.28, t);
    subG.gain.setValueAtTime(0.28, t + dur - 0.04);
    subG.gain.linearRampToValueAtTime(0.001, t + dur);
    subOsc.connect(subG);
    subG.connect(sidechainGain);
    subOsc.start(t);
    subOsc.stop(t + dur + 0.02);
  }

  const rendered = await offline.startRendering();
  const wavBytes = encodeWavFromAudioBuffer(rendered);
  const filename = isVariantB
    ? 'Academy_Demo_140BPM_Future_Bass.wav'
    : 'Academy_Demo_128BPM_Melodic_EDM.wav';
  return new File([wavBytes], filename, {
    type: 'audio/wav',
  });
}
