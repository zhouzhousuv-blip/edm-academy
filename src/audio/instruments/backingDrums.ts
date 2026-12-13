import * as Tone from 'tone';
import { SidechainBus } from '../masterBus';

/**
 * Tight studio-grade backing drum loop (4/4 Kick + Beat 2/4 Clap + Offbeat Hi-Hat)
 * routed strictly into the sessionBus (-> MasterBus) and triggering the SidechainBus.
 */
export function attachBackingDrums(
  sessionBus: Tone.Gain,
  sidechainBus: SidechainBus,
  options?: {
    stopAtTime?: string | number;
    kickVolume?: number;
  }
): Array<{ dispose?: () => void; stop?: () => void }> {
  const kickDist = new Tone.Distortion(0.1).connect(sessionBus);
  const kick = new Tone.MembraneSynth({
    pitchDecay: 0.032,
    octaves: 6.0,
    oscillator: { type: 'sine' },
    envelope: { attack: 0.001, decay: 0.28, sustain: 0.01, release: 0.16 },
    volume: options?.kickVolume ?? -4,
  }).connect(kickDist);

  const clickHp = new Tone.Filter(2400, 'highpass').connect(kickDist);
  const kickClick = new Tone.NoiseSynth({
    noise: { type: 'white' },
    envelope: { attack: 0.001, decay: 0.011, sustain: 0, release: 0.008 },
    volume: -16,
  }).connect(clickHp);

  const clapFilter = new Tone.Filter({
    type: 'bandpass',
    frequency: 2050,
    Q: 1.1,
  }).connect(sessionBus);
  const clap = new Tone.NoiseSynth({
    noise: { type: 'white' },
    envelope: { attack: 0.002, decay: 0.11, sustain: 0, release: 0.06 },
    volume: -13,
  }).connect(clapFilter);

  const hatHp = new Tone.Filter(7200, 'highpass').connect(sessionBus);
  const hat = new Tone.NoiseSynth({
    noise: { type: 'white' },
    envelope: { attack: 0.001, decay: 0.055, sustain: 0, release: 0.025 },
    volume: -19,
  }).connect(hatHp);

  const kickLoop = new Tone.Loop((time) => {
    kick.triggerAttackRelease('C1', '8n', time);
    kickClick.triggerAttackRelease('64n', time);
    sidechainBus.trigger(time);
  }, '4n').start(0);

  const clapLoop = new Tone.Loop((time) => {
    clap.triggerAttackRelease('16n', time);
  }, '2n').start('4n');

  const hatLoop = new Tone.Loop((time) => {
    hat.triggerAttackRelease('32n', time);
  }, '4n').start('8n');

  if (options?.stopAtTime !== undefined) {
    kickLoop.stop(options.stopAtTime);
    clapLoop.stop(options.stopAtTime);
    hatLoop.stop(options.stopAtTime);
  }

  return [kickDist, kick, clickHp, kickClick, clapFilter, clap, hatHp, hat, kickLoop, clapLoop, hatLoop];
}

/**
 * Silent quarter-note pulse that drives SidechainBus even when auditioning solo,
 * so the Tuning Lab's Sidechain Depth slider is audibly responsive in real time.
 */
export function attachSidechainClock(
  sidechainBus: SidechainBus,
  stopAtTime?: string | number
): Tone.Loop {
  const loop = new Tone.Loop((time) => {
    if (sidechainBus.getDepth() > 0.01) {
      sidechainBus.trigger(time);
    }
  }, '4n').start(0);

  if (stopAtTime !== undefined) {
    loop.stop(stopAtTime);
  }
  return loop;
}
