import { InstrumentId } from '../types/edm';
import { acousticGuitarPlugin } from './instruments/acousticGuitar';
import { clapSnarePlugin } from './instruments/clapSnare';
import { hiHatPlugin } from './instruments/hiHat';
import { kickSubPlugin } from './instruments/kickSub';
import { orchestralStringsPlugin } from './instruments/orchestralStrings';
import { pluckSynthPlugin } from './instruments/pluckSynth';
import { reverbPianoPlugin } from './instruments/reverbPiano';
import { riserSnarePlugin } from './instruments/riserSnare';
import { supersawSynthPlugin } from './instruments/supersawSynth';
import { synthBassPlugin } from './instruments/synthBass';
import { synthPadPlugin } from './instruments/synthPad';
import { InstrumentPlugin, InstrumentTuningParams } from './instruments/types';
import { vocalChopsPlugin } from './instruments/vocalChops';

/**
 * Unified Plugin Registry for all Encyclopedia Instruments.
 * To add a new instrument, create its module in src/audio/instruments/ following
 * SOUND_DESIGN_SPEC.md and register it in this array.
 */
export const INSTRUMENT_PLUGINS: InstrumentPlugin[] = [
  reverbPianoPlugin,
  acousticGuitarPlugin,
  supersawSynthPlugin,
  pluckSynthPlugin,
  synthPadPlugin,
  synthBassPlugin,
  kickSubPlugin,
  hiHatPlugin,
  clapSnarePlugin,
  orchestralStringsPlugin,
  vocalChopsPlugin,
  riserSnarePlugin,
];

export const INSTRUMENT_PLUGIN_MAP: Record<InstrumentId, InstrumentPlugin> =
  INSTRUMENT_PLUGINS.reduce(
    (acc, plugin) => {
      acc[plugin.id] = plugin;
      return acc;
    },
    {} as Record<InstrumentId, InstrumentPlugin>
  );

export function getInstrumentPlugin(id: InstrumentId): InstrumentPlugin {
  return INSTRUMENT_PLUGIN_MAP[id];
}

export function getDefaultTuningParams(id: InstrumentId): InstrumentTuningParams {
  return { ...INSTRUMENT_PLUGIN_MAP[id].defaultParams };
}
