export type NavTabId =
  | 'genres'
  | 'instruments'
  | 'lab'
  | 'analyzer'
  | 'prompts';

export type GenreId =
  | 'cold-epic'
  | 'sunny-anthemic'
  | 'emotional-future'
  | 'tropical-sun'
  | 'anime-sprint';

export type InstrumentId =
  | 'reverb-piano'
  | 'acoustic-guitar'
  | 'supersaw-synth'
  | 'pluck-synth'
  | 'synth-pad'
  | 'synth-bass'
  | 'kick-sub'
  | 'hi-hat'
  | 'clap-snare'
  | 'orchestral-strings'
  | 'vocal-chops'
  | 'riser-snare';

export type SectionTag = 'Intro 前奏' | 'Build-up 蓄力' | 'Drop 高潮' | 'Breakdown 间奏';

export interface GenreTheme {
  id: GenreId;
  name: string;
  englishName: string;
  emotionLabel: string;
  colorName: string;
  accentHex: string;
  accentRgb: string;
  accentSoft: string;
  accentGlow: string;
  tagline: string;
  plainTags: string[];
  references: { artist: string; tracks: string }[];
  bpmRange: string;
  demoBpm: number;
  scaleColor: string;
  keySignature: string;
  soundRecipe: string;
  promptKeywords: string;
}

export interface SongExample {
  artist: string;
  track: string;
  moment: string;
}

export interface InstrumentCardData {
  id: InstrumentId;
  name: string;
  englishName: string;
  persona: string;
  shortDesc: string;
  sections: SectionTag[];
  roleAnalysis: string;
  listeningTip: string;
  examples: SongExample[];
  accentColor: string;
  promptKeyword: string;
}

export type LabSwitchId = 'kick' | 'supersaw' | 'sidechain' | 'snareRoll' | 'riser';

export interface LabSwitchesState {
  kick: boolean;
  supersaw: boolean;
  sidechain: boolean;
  snareRoll: boolean;
  riser: boolean;
}

export type ClimaxStageId = 'intro' | 'buildup' | 'pause' | 'drop';

export interface ClimaxStageDef {
  id: ClimaxStageId;
  label: string;
  englishLabel: string;
  startSec: number;
  endSec: number;
  color: string;
  description: string;
  energyLevel: string;
}

export type AudioSourceKind =
  | 'idle'
  | 'genre'
  | 'instrument'
  | 'lab-switches'
  | 'lab-climax'
  | 'analyzer';

export interface PlaybackState {
  isPlaying: boolean;
  isPaused: boolean;
  loadingSourceId: string | null;
  sourceKind: AudioSourceKind;
  sourceId: string | null;
  title: string;
  subtitle: string;
  bpm: number | null;
  progress: number; // 0..1
  currentTimeSec: number;
  durationSec: number;
  meterLevel: number; // 0..1
  meterBands: number[]; // 28 visual FFT bars 0..1
  songMiniPeaks: number[] | null; // 36 peaks for uploaded song mini waveform
  activeInstruments: InstrumentId[]; // Instruments currently heard in this track
  masterVolume: number; // 0..1
  canTogglePause: boolean;
}

export type SongSegmentType = 'intro-breakdown' | 'buildup' | 'drop';

export interface SongSegment {
  id: string;
  type: SongSegmentType;
  label: string;
  startSec: number;
  endSec: number;
  avgEnergy: number;
}

export interface SongAnalysisReport {
  fileName: string;
  fileSizeBytes: number;
  durationSec: number;
  sampleRate: number;
  channels: number;
  bpm: number;
  bpmCategory: '慢速史诗型（<110）' | '中速律动型（110–119）' | '黄金燃感型（120–132）' | '疾速冲刺型（>135）' | '高能加速型（133–135）';
  bpmCategoryNote: string;
  peaks: number[]; // normalized 0..1 for waveform display (~320 bins)
  rmsCurve: number[]; // normalized 0..1 energy curve aligned with peaks
  avgRms: number; // gated linear RMS loudness (0..1) for A/B loudness matching
  avgRmsDb: number; // gated average loudness in dBFS
  firstDropSec: number | null; // start time of first detected Drop (or null)
  segments: SongSegment[];
  dropCount: number;
  frequencyBands: {
    low: number; // percentage 0..100
    mid: number;
    high: number;
  };
  explosivenessScore: number; // 0..100
  explosivenessLabel: string;
  dynamicContrastDb: number;
  pumpScore: number; // 0..100
  pumpLabel: string;
  matchedGenreIds: GenreId[];
  matchedGenreNames: string[];
  diagnosisSummary: string;
  diagnosisBullets: string[];
  sunoPromptDraft: string;
}

export type AnalyzerTrackSlot = 'A' | 'B';

export interface AnalyzedTrackEntry {
  slot: AnalyzerTrackSlot;
  file: File;
  buffer: AudioBuffer;
  report: SongAnalysisReport;
}

export interface GeminiDeepAnalysis {
  keyAndMode: string;
  vocalSummary?: string;
  detectedInstruments: string[];
  structureTimeline: string[];
  productionNotes: string;
  sunoReplicationPrompt: string;
}

export interface YoutubeSegmentItem {
  startSec: number;
  endSec: number;
  type: SongSegmentType;
  label: string;
  energy: number; // 10..100
  tip: string;
}

export interface YoutubeStudyMoment {
  timeRange: string;
  startSec: number;
  title: string;
  detail: string;
}

export interface GeminiYoutubeAnalysis extends GeminiDeepAnalysis {
  youtubeUrl: string;
  videoId: string;
  trackGuess: string;
  durationSec: number;
  bpmNumber: number;
  bpmCategory: string;
  estimatedBpm: string;
  frequencyBands: {
    low: number;
    mid: number;
    high: number;
  };
  explosivenessScore: number;
  explosivenessReason: string;
  pumpScore: number;
  pumpReason: string;
  matchedGenreNames: string[];
  academyInstrumentIds: InstrumentId[];
  segments: YoutubeSegmentItem[];
  studyMoments: YoutubeStudyMoment[];
  sunoStructureTags: string;
}
