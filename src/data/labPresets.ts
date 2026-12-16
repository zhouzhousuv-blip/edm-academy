import { InstrumentId } from '../types/edm';

export type LabGenreKey = 'epic' | 'sunny' | 'emotional' | 'tropical' | 'anime';
export type LabStepId = 'drums' | 'melody' | 'drop';
export type DrumTrackId = 'kick' | 'snare' | 'clap' | 'chat' | 'ohat';
export type LeadTimbreId = 'supersaw' | 'pluck' | 'vocal' | 'piano';
export type IntroStyleId = 'piano-strings' | 'acoustic-guitar' | 'piano';
export type BassPatternId = 'root_hold' | 'eighth_pump' | 'offbeat' | 'syncopated';
export type PadStyleId = 'sustain' | 'stab' | 'arp';

export const LEAD_TIMBRE_OPTIONS: Array<{
  id: LeadTimbreId;
  name: string;
  hint: string;
  instrumentId: InstrumentId;
}> = [
  {
    id: 'supersaw',
    name: '超锯齿',
    hint: '7 声部锯齿巨墙，音乐节副歌炸裂主音',
    instrumentId: 'supersaw-synth',
  },
  {
    id: 'pluck',
    name: '拨弦合成器',
    hint: '清脆弹跳颗粒感，热带电音与电玩冲刺标配',
    instrumentId: 'pluck-synth',
  },
  {
    id: 'vocal',
    name: '人声切片',
    hint: '切分元音抓耳 Hook，自带人声温度与洗脑律动',
    instrumentId: 'vocal-chops',
  },
  {
    id: 'piano',
    name: '大混响钢琴',
    hint: '空灵回声钢琴主线，适合唯美或情绪抒情段落',
    instrumentId: 'reverb-piano',
  },
];

export const LEAD_TIMBRE_INSTRUMENT_MAP: Record<LeadTimbreId, InstrumentId> = {
  supersaw: 'supersaw-synth',
  pluck: 'pluck-synth',
  vocal: 'vocal-chops',
  piano: 'reverb-piano',
};

export type DrumPatternMap = Record<DrumTrackId, boolean[]>;

export interface LabDropLayers {
  drums: boolean;
  lead: boolean;
  bass: boolean;
  pad: boolean;
  sidechain: boolean;
  riser: boolean;
  preDropSilence: boolean;
}

export interface LabChordPreset {
  name: string;
  chords: [string, string, string, string];
}

export interface LabMelodyPreset {
  id: string;
  name: string;
  hint: string;
  melody: (number | null)[];
}

export interface LabGenrePresetConfig {
  id: LabGenreKey;
  name: string;
  bpm: number;
  bpmRange: [number, number];
  scaleNotes: [string, string, string, string, string, string, string, string];
  chords: [string, string, string, string];
  chordPool: string[];
  chordPresets: LabChordPreset[];
  drums: {
    kick: number[];
    snare: number[];
    clap: number[];
    chat: number[];
    ohat: number[];
  };
  drumPresets: DrumSkeletonPreset[];
  melody: (number | null)[];
  melodyPresets: LabMelodyPreset[];
  leadTimbre: LeadTimbreId;
  introStyle: IntroStyleId;
  bassPattern: BassPatternId;
  padStyle: PadStyleId;
}

export interface LabGenreDraft {
  genreKey: LabGenreKey;
  bpm: number;
  drums: DrumPatternMap;
  melody: (number | null)[];
  leadTimbre: LeadTimbreId;
  chords: [string, string, string, string];
  bassPattern: BassPatternId;
  padStyle: PadStyleId;
  layers: LabDropLayers;
}

export const CHORD_VOICINGS: Record<string, { notes: string[]; bass: string }> = {
  C: { notes: ['C4', 'E4', 'G4'], bass: 'C2' },
  Dm: { notes: ['D4', 'F4', 'A4'], bass: 'D2' },
  Em: { notes: ['E4', 'G4', 'B4'], bass: 'E2' },
  F: { notes: ['F3', 'A3', 'C4'], bass: 'F2' },
  G: { notes: ['G3', 'B3', 'D4'], bass: 'G2' },
  Am: { notes: ['A3', 'C4', 'E4'], bass: 'A2' },
  Bb: { notes: ['Bb3', 'D4', 'F4'], bass: 'Bb2' },
  D: { notes: ['D4', 'F#4', 'A4'], bass: 'D2' },
  Bm: { notes: ['B3', 'D4', 'F#4'], bass: 'B2' },
  Gm: { notes: ['G3', 'Bb3', 'D4'], bass: 'G2' },
};

export const GENRE_PRESETS: Record<LabGenreKey, LabGenrePresetConfig> = {
  epic: {
    id: 'epic',
    name: '冷冽史诗燃',
    bpm: 98,
    bpmRange: [90, 128],
    scaleNotes: ['E5', 'D5', 'C5', 'A4', 'G4', 'E4', 'D4', 'C4'],
    chords: ['Am', 'F', 'C', 'G'],
    chordPool: ['Am', 'F', 'C', 'G', 'Dm', 'Em'],
    chordPresets: [
      { name: '史诗经典', chords: ['Am', 'F', 'C', 'G'] },
      { name: '暗黑推进', chords: ['Am', 'G', 'F', 'Em'] },
      { name: '悬念爬升', chords: ['F', 'G', 'Am', 'Am'] },
      { name: '宿命循环', chords: ['Dm', 'Am', 'F', 'G'] },
    ],
    drums: { kick: [0, 4, 8, 12], snare: [4, 12], clap: [4, 12], chat: [2, 6, 10, 14], ohat: [14] },
    drumPresets: [
      {
        id: 'epic-classic',
        name: '经典四拍',
        hint: '稳健中速冰川步伐，反拍干脆克制',
        drums: { kick: [0, 4, 8, 12], snare: [4, 12], clap: [4, 12], chat: [2, 6, 10, 14], ohat: [14] },
      },
      {
        id: 'epic-undercurrent',
        name: '暗涌切分',
        hint: '错位切分底鼓配稳定反拍，拉出深邃悬念感',
        drums: { kick: [0, 6, 8, 14], snare: [4, 12], clap: [12], chat: [0, 2, 4, 6, 8, 10, 12, 14], ohat: [10] },
      },
      {
        id: 'epic-drive',
        name: '双底鼓推进',
        hint: '后半拍加入双底鼓驱动，副歌瞬间起势',
        drums: { kick: [0, 4, 8, 11, 12, 14], snare: [4, 12], clap: [4, 12], chat: [0, 2, 4, 6, 8, 10, 12, 14], ohat: [6, 14] },
      },
      {
        id: 'epic-space',
        name: '冷冽留白',
        hint: '稀疏低频留出巨大空间感，突出大混响主旋律',
        drums: { kick: [0, 8], snare: [4, 12], clap: [4, 12], chat: [2, 6, 10, 14], ohat: [14] },
      },
    ],
    melody: [5, null, 3, 2, 2, null, 3, 5, 4, null, 2, 0, 1, null, 4, 3],
    melodyPresets: [
      {
        id: 'epic-lead',
        name: '史诗主线',
        hint: '孤冷起势直冲高音 E5，Alan Walker 式标志性副歌',
        melody: [5, null, 3, 2, 2, null, 3, 5, 4, null, 2, 0, 1, null, 4, 3],
      },
      {
        id: 'epic-echo',
        name: '冰川回响',
        hint: '宽广留白长音线，突出大空间混响的冷冽质感',
        melody: [3, null, null, 2, 0, null, 2, null, 3, null, 4, null, 5, null, 4, 3],
      },
      {
        id: 'epic-climb',
        name: '暗黑爬坡',
        hint: '从低音层层递进冲顶，拉满电影级蓄力张力',
        melody: [7, null, 5, 4, 3, null, 4, 3, 2, null, 1, 2, 0, null, 1, 2],
      },
      {
        id: 'epic-leap',
        name: '宿命跳跃',
        hint: '利落八分切分跳进，高潮段落更具推进力',
        melody: [3, 5, 3, 0, 2, null, 3, 5, 2, 4, 2, 0, 1, 2, 4, null],
      },
    ],
    leadTimbre: 'supersaw',
    introStyle: 'piano-strings',
    bassPattern: 'root_hold',
    padStyle: 'sustain',
  },
  sunny: {
    id: 'sunny',
    name: '阳光热血燃',
    bpm: 128,
    bpmRange: [122, 134],
    scaleNotes: ['G5', 'E5', 'D5', 'C5', 'A4', 'G4', 'E4', 'C4'],
    chords: ['F', 'C', 'G', 'Am'],
    chordPool: ['F', 'C', 'G', 'Am', 'Dm', 'Em'],
    chordPresets: [
      { name: '热血经典', chords: ['F', 'C', 'G', 'Am'] },
      { name: '晴空跃动', chords: ['C', 'G', 'Am', 'F'] },
      { name: '青春疾走', chords: ['Am', 'F', 'C', 'G'] },
      { name: '温暖告白', chords: ['F', 'G', 'Em', 'Am'] },
    ],
    drums: {
      kick: [0, 4, 8, 12],
      snare: [4, 12],
      clap: [4, 12],
      chat: [0, 2, 4, 6, 8, 10, 12, 14],
      ohat: [2, 6, 10, 14],
    },
    drumPresets: [
      {
        id: 'sunny-festival',
        name: '音乐节四拍',
        hint: '128 BPM 黄金四拍 + 反拍开镲，万人齐跳骨架',
        drums: { kick: [0, 4, 8, 12], snare: [4, 12], clap: [4, 12], chat: [0, 2, 4, 6, 8, 10, 12, 14], ohat: [2, 6, 10, 14] },
      },
      {
        id: 'sunny-bounce',
        name: '晴空弹跳',
        hint: '末尾抢拍拍手配轻盈反拍镲，跃动明快',
        drums: { kick: [0, 4, 8, 12], snare: [4, 12], clap: [4, 12, 15], chat: [2, 6, 10, 14], ohat: [2, 6, 10, 14] },
      },
      {
        id: 'sunny-rush',
        name: '疾走推拍',
        hint: '细碎滚镲叠加末拍抢拍底鼓，副歌推进力拉满',
        drums: { kick: [0, 4, 8, 12, 15], snare: [4, 12], clap: [4, 12], chat: [0, 2, 3, 4, 6, 8, 10, 11, 12, 14], ohat: [6, 14] },
      },
      {
        id: 'sunny-clap',
        name: '清爽拍手',
        hint: '去掉军鼓只留清脆拍手，明亮通透 Progressive 质感',
        drums: { kick: [0, 4, 8, 12], snare: [], clap: [4, 12], chat: [2, 6, 10, 14], ohat: [2, 6, 10, 14] },
      },
    ],
    melody: [4, null, 3, 1, null, 3, 5, 1, 2, null, 5, 2, 3, 4, 5, 6],
    melodyPresets: [
      {
        id: 'sunny-anthem',
        name: '日落副歌',
        hint: '经典音乐节大合唱走向，阳光洗脑',
        melody: [4, null, 3, 1, null, 3, 5, 1, 2, null, 5, 2, 3, 4, 5, 6],
      },
      {
        id: 'sunny-sky',
        name: '晴空跃动',
        hint: '明亮高音区弹跳旋律，辽阔舒展',
        melody: [3, null, 1, 0, null, 1, 3, null, 2, null, 1, 2, 0, null, 1, 3],
      },
      {
        id: 'sunny-run',
        name: '青春连跑',
        hint: '紧凑级进奔跑乐句，配 128 BPM 四拍超上头',
        melody: [5, 3, 2, 1, 3, null, 2, 1, 2, 1, 0, 1, 2, 3, 4, null],
      },
      {
        id: 'sunny-star',
        name: '星空留白',
        hint: '疏朗大气的长音呼应，万人挥手跟唱感',
        melody: [1, null, null, 3, 0, null, null, 1, 2, null, null, 3, 4, null, 3, null],
      },
    ],
    leadTimbre: 'supersaw',
    introStyle: 'acoustic-guitar',
    bassPattern: 'offbeat',
    padStyle: 'stab',
  },
  emotional: {
    id: 'emotional',
    name: '情感核爆燃',
    bpm: 144,
    bpmRange: [136, 154],
    scaleNotes: ['A5', 'G5', 'F5', 'D5', 'C5', 'A4', 'G4', 'F4'],
    chords: ['Bb', 'F', 'C', 'Dm'],
    chordPool: ['Bb', 'F', 'C', 'Dm', 'Gm', 'Am'],
    chordPresets: [
      { name: '泪目核爆', chords: ['Bb', 'F', 'C', 'Dm'] },
      { name: '星河坠落', chords: ['Dm', 'Bb', 'F', 'C'] },
      { name: '情绪拉满', chords: ['Gm', 'Bb', 'F', 'C'] },
      { name: '破晓释放', chords: ['Bb', 'C', 'Dm', 'F'] },
    ],
    drums: {
      kick: [0, 6, 10],
      snare: [8],
      clap: [8],
      chat: [0, 2, 4, 6, 8, 10, 12, 13, 14, 15],
      ohat: [4, 12],
    },
    drumPresets: [
      {
        id: 'emo-halftime',
        name: '巨浪半拍',
        hint: '第 3 拍重击 + 尾段滚镲，Future Bass 经典慢动作核爆',
        drums: { kick: [0, 6, 10], snare: [8], clap: [8], chat: [0, 2, 4, 6, 8, 10, 12, 13, 14, 15], ohat: [4, 12] },
      },
      {
        id: 'emo-sync',
        name: '星河切分',
        hint: '前段错位底鼓 + 尾拍点缀拍手，情绪拉扯感拉满',
        drums: { kick: [0, 3, 6, 10], snare: [8], clap: [8, 14], chat: [0, 2, 4, 6, 8, 10, 12, 14], ohat: [4, 12] },
      },
      {
        id: 'emo-double',
        name: '双倍炸裂',
        hint: '144 BPM 全速切入四拍直冲，适合二段高潮炸场',
        drums: { kick: [0, 4, 8, 12], snare: [4, 12], clap: [4, 12], chat: [0, 2, 4, 6, 8, 10, 12, 14], ohat: [2, 6, 10, 14] },
      },
      {
        id: 'emo-breath',
        name: '泪目留白',
        hint: '大幅减密鼓点留出呼吸空间，让和弦巨墙最催泪',
        drums: { kick: [0, 10], snare: [8], clap: [8], chat: [0, 4, 8, 12], ohat: [12] },
      },
    ],
    melody: [3, null, 2, 3, 4, null, 5, 4, 1, null, 2, 4, 3, null, 2, 0],
    melodyPresets: [
      {
        id: 'emo-burst',
        name: '泪目核爆',
        hint: '抑扬蓄势后末拍冲顶，情绪撕裂感拉满',
        melody: [3, null, 2, 3, 4, null, 5, 4, 1, null, 2, 4, 3, null, 2, 0],
      },
      {
        id: 'emo-fall',
        name: '星河坠落',
        hint: '高音倾泻而下的流星弧线，配半拍重鼓极催泪',
        melody: [0, null, 1, 2, 3, null, 2, 4, 1, null, 2, 3, 5, null, 4, 3],
      },
      {
        id: 'emo-dawn',
        name: '破晓仰望',
        hint: '步步仰望爬升至高点，宽广慢动作史诗感',
        melody: [5, null, 4, null, 3, null, 2, 1, 2, null, 1, 0, null, 1, 2, null],
      },
      {
        id: 'emo-chop',
        name: '心跳切分',
        hint: '带呼吸停顿的切分乐句，Future Bass 人声切片味',
        melody: [3, 2, null, 3, 4, 5, null, 4, 2, 1, null, 2, 3, 1, 0, null],
      },
    ],
    leadTimbre: 'supersaw',
    introStyle: 'piano-strings',
    bassPattern: 'root_hold',
    padStyle: 'stab',
  },
  tropical: {
    id: 'tropical',
    name: '热带阳光燃',
    bpm: 106,
    bpmRange: [98, 116],
    scaleNotes: ['E5', 'D5', 'B4', 'A4', 'G4', 'E4', 'D4', 'B3'],
    chords: ['Em', 'C', 'G', 'D'],
    chordPool: ['Em', 'C', 'G', 'D', 'Am', 'Bm'],
    chordPresets: [
      { name: '海岛微风', chords: ['Em', 'C', 'G', 'D'] },
      { name: '落日沙滩', chords: ['C', 'G', 'D', 'Em'] },
      { name: '椰林摇摆', chords: ['G', 'D', 'Em', 'C'] },
      { name: '夏日特调', chords: ['Am', 'C', 'G', 'D'] },
    ],
    drums: {
      kick: [0, 4, 8, 12],
      snare: [4, 12],
      clap: [4, 12],
      chat: [2, 6, 10, 14],
      ohat: [3, 7, 11, 14],
    },
    drumPresets: [
      {
        id: 'trop-island',
        name: '海岛切分',
        hint: '清脆开镲错位轻扫，海风微醺弹跳感',
        drums: { kick: [0, 4, 8, 12], snare: [4, 12], clap: [4, 12], chat: [2, 6, 10, 14], ohat: [3, 7, 11, 14] },
      },
      {
        id: 'trop-dancehall',
        name: '椰林摇摆',
        hint: '拉丁 Dancehall 切分底鼓，热带律动感十足',
        drums: { kick: [0, 3, 6, 8, 11, 14], snare: [4, 12], clap: [4, 12], chat: [2, 6, 10, 14], ohat: [14] },
      },
      {
        id: 'trop-sunset',
        name: '落日轻步',
        hint: '无军鼓柔和拍手配八分闭镲，日落沙滩松弛感',
        drums: { kick: [0, 4, 8, 12], snare: [], clap: [4, 12], chat: [0, 2, 4, 6, 8, 10, 12, 14], ohat: [6, 14] },
      },
      {
        id: 'trop-beachclap',
        name: '沙滩拍手',
        hint: '错位双拍手轻快应和，像跟着海浪打拍子',
        drums: { kick: [0, 4, 8, 12], snare: [12], clap: [4, 10, 12], chat: [2, 6, 10, 14], ohat: [2, 10] },
      },
    ],
    melody: [2, null, 4, 2, 0, 1, 2, null, 1, null, 2, 4, 3, null, 2, 1],
    melodyPresets: [
      {
        id: 'trop-breeze',
        name: '海岛微风',
        hint: '清爽切分摇摆，夏日海边度假标志旋律',
        melody: [2, null, 4, 2, 0, 1, 2, null, 1, null, 2, 4, 3, null, 2, 1],
      },
      {
        id: 'trop-walk',
        name: '落日漫步',
        hint: '慵懒留白短句，自带热带黄昏微醺松弛感',
        melody: [4, null, 2, null, 1, null, 2, 4, 2, null, 0, null, 1, null, 3, 2],
      },
      {
        id: 'trop-bounce',
        name: '椰林弹跳',
        hint: '轻快错位弹跳乐句，律动感与记忆点兼备',
        melody: [2, 4, null, 2, 1, 0, null, 2, 4, 2, null, 1, 2, 3, 4, null],
      },
      {
        id: 'trop-wave',
        name: '浪花叠起',
        hint: '柔和波浪式起伏弧线，清新治愈',
        melody: [5, null, 4, 2, 4, null, 2, 1, 2, null, 1, 0, 1, null, 2, 4],
      },
    ],
    leadTimbre: 'pluck',
    introStyle: 'piano',
    bassPattern: 'syncopated',
    padStyle: 'arp',
  },
  anime: {
    id: 'anime',
    name: '动漫/游戏冲刺燃',
    bpm: 128,
    bpmRange: [124, 144],
    scaleNotes: ['G5', 'E5', 'D5', 'B4', 'A4', 'G4', 'E4', 'D4'],
    chords: ['C', 'D', 'Em', 'G'],
    chordPool: ['C', 'D', 'Em', 'G', 'Am', 'Bm'],
    chordPresets: [
      { name: '王道冲刺', chords: ['C', 'D', 'Em', 'G'] },
      { name: '最终Boss', chords: ['Em', 'C', 'D', 'Bm'] },
      { name: '通关胜利', chords: ['C', 'G', 'D', 'Em'] },
      { name: '加速狂飙', chords: ['Am', 'Bm', 'C', 'D'] },
    ],
    drums: {
      kick: [0, 4, 8, 12, 14],
      snare: [4, 12],
      clap: [4, 12],
      chat: [0, 2, 4, 6, 8, 10, 12, 14],
      ohat: [2, 6, 10, 15],
    },
    drumPresets: [
      {
        id: 'anime-classic',
        name: '王道冲刺',
        hint: '末尾抢拍双底鼓，热血番 OP 经典冲线骨架',
        drums: { kick: [0, 4, 8, 12, 14], snare: [4, 12], clap: [4, 12], chat: [0, 2, 4, 6, 8, 10, 12, 14], ohat: [2, 6, 10, 15] },
      },
      {
        id: 'anime-combo',
        name: '连击狂飙',
        hint: '十六分滚镲 + 三连抢拍底鼓，Boss 战能量全开',
        drums: { kick: [0, 4, 8, 12, 14, 15], snare: [4, 12], clap: [4, 12], chat: [0, 1, 2, 3, 4, 6, 8, 9, 10, 11, 12, 14], ohat: [2, 6, 10, 14] },
      },
      {
        id: 'anime-rhythm',
        name: '音游切分',
        hint: '跳跃切分底鼓 + 尾格拍手，街机音游爽快连打感',
        drums: { kick: [0, 3, 6, 8, 12, 14], snare: [4, 12], clap: [4, 12, 15], chat: [2, 6, 10, 14], ohat: [6, 14] },
      },
      {
        id: 'anime-clean',
        name: '清爽四拍',
        hint: '利落标准四拍不抢戏，把聚光灯留给高速主旋律',
        drums: { kick: [0, 4, 8, 12], snare: [4, 12], clap: [4, 12], chat: [0, 2, 4, 6, 8, 10, 12, 14], ohat: [2, 6, 10, 14] },
      },
    ],
    melody: [5, 4, 3, 1, 2, null, 3, 4, 3, 2, 1, 0, 1, 2, 3, 2],
    melodyPresets: [
      {
        id: 'anime-op',
        name: '王道冲刺',
        hint: '高密度连音疾走，经典热血番 OP 副歌',
        melody: [5, 4, 3, 1, 2, null, 3, 4, 3, 2, 1, 0, 1, 2, 3, 2],
      },
      {
        id: 'anime-boss',
        name: '燃魂破界',
        hint: '高音区全力狂飙，Boss 战决胜气势拉满',
        melody: [3, 1, 0, null, 1, 2, 3, 1, 2, 0, 1, 2, 0, null, 1, 0],
      },
      {
        id: 'anime-arcade',
        name: '电玩跳跃',
        hint: '大跳音程爽快点按，街机音游炫技感',
        melody: [5, null, 3, 1, 4, null, 2, 0, 3, null, 1, 2, 4, 3, 2, 1],
      },
      {
        id: 'anime-victory',
        name: '胜利终章',
        hint: '昂扬明亮的凯旋大旋律，热血收尾',
        melody: [3, null, 2, 1, 0, null, 1, 2, 3, null, 1, 0, null, 2, 1, 0],
      },
    ],
    leadTimbre: 'pluck',
    introStyle: 'piano',
    bassPattern: 'eighth_pump',
    padStyle: 'arp',
  },
};

export const LAB_GENRE_ORDER: LabGenreKey[] = [
  'epic',
  'sunny',
  'emotional',
  'tropical',
  'anime',
];

export interface DrumSkeletonPreset {
  id: string;
  name: string;
  hint: string;
  drums: {
    kick: number[];
    snare: number[];
    clap: number[];
    chat: number[];
    ohat: number[];
  };
}

export const DRUM_SKELETON_PRESETS: DrumSkeletonPreset[] = [
  {
    id: 'four-on-floor',
    name: '四四拍标准',
    hint: '稳健四拍底鼓 + 反拍军鼓，万能舞曲骨架',
    drums: {
      kick: [0, 4, 8, 12],
      snare: [4, 12],
      clap: [4, 12],
      chat: [0, 2, 4, 6, 8, 10, 12, 14],
      ohat: [2, 6, 10, 14],
    },
  },
  {
    id: 'halftime-future',
    name: '核爆半拍',
    hint: '重击落第 3 拍 + 密集滚镲，宽广慢动作炸裂',
    drums: {
      kick: [0, 6, 10],
      snare: [8],
      clap: [8],
      chat: [0, 2, 4, 6, 8, 10, 12, 13, 14, 15],
      ohat: [4, 12],
    },
  },
  {
    id: 'tropical-sync',
    name: '热带切分',
    hint: '清脆开镲错位切分，海风微醺弹跳感',
    drums: {
      kick: [0, 4, 8, 12],
      snare: [4, 12],
      clap: [4, 12],
      chat: [2, 6, 10, 14],
      ohat: [3, 7, 11, 14],
    },
  },
  {
    id: 'anime-sprint',
    name: '高速冲刺',
    hint: '末尾加一记抢拍双底鼓，热血加速冲线',
    drums: {
      kick: [0, 4, 8, 12, 14],
      snare: [4, 12],
      clap: [4, 12],
      chat: [0, 2, 4, 6, 8, 10, 12, 14],
      ohat: [2, 6, 10, 15],
    },
  },
];

export const DRUM_TRACK_META: Array<{
  id: DrumTrackId;
  label: string;
  shortLabel: string;
  english: string;
}> = [
  { id: 'kick', label: '底鼓', shortLabel: '底鼓', english: 'Kick' },
  { id: 'snare', label: '军鼓', shortLabel: '军鼓', english: 'Snare' },
  { id: 'clap', label: '拍手', shortLabel: '拍手', english: 'Clap' },
  { id: 'chat', label: '闭镲', shortLabel: '闭镲', english: 'Closed Hat' },
  { id: 'ohat', label: '开镲', shortLabel: '开镲', english: 'Open Hat' },
];

export const BASS_PATTERN_OPTIONS: Array<{
  id: BassPatternId;
  label: string;
  desc: string;
}> = [
  { id: 'root_hold', label: '沉稳长音', desc: '整拍根音托底，低频宽厚扎实' },
  { id: 'eighth_pump', label: '八分冲刺', desc: '根音·八度·五音交替疾走' },
  { id: 'offbeat', label: '反拍弹跳', desc: '避开底鼓，根音与高八度对跳' },
  { id: 'syncopated', label: '切分律动', desc: '根·五·八度错落摇摆，海风律动' },
];

export const PAD_STYLE_OPTIONS: Array<{
  id: PadStyleId;
  label: string;
  desc: string;
}> = [
  { id: 'sustain', label: '长铺底', desc: '绵长宽广，拉满空间感' },
  { id: 'stab', label: '切分柱式', desc: '短促切分，颗粒律动强' },
  { id: 'arp', label: '灵动琶音', desc: '流动分解音符，闪亮灵动' },
];

export function stepsToBooleans(indices: number[], length = 16): boolean[] {
  const arr = new Array<boolean>(length).fill(false);
  for (const idx of indices) {
    if (idx >= 0 && idx < length) {
      arr[idx] = true;
    }
  }
  return arr;
}

export function createDrumMapFromIndices(drums: {
  kick: number[];
  snare: number[];
  clap: number[];
  chat: number[];
  ohat: number[];
}): DrumPatternMap {
  return {
    kick: stepsToBooleans(drums.kick),
    snare: stepsToBooleans(drums.snare),
    clap: stepsToBooleans(drums.clap),
    chat: stepsToBooleans(drums.chat),
    ohat: stepsToBooleans(drums.ohat),
  };
}

export function createDefaultDraft(genreKey: LabGenreKey): LabGenreDraft {
  const preset = GENRE_PRESETS[genreKey];
  return {
    genreKey,
    bpm: preset.bpm,
    drums: createDrumMapFromIndices(preset.drums),
    melody: [...preset.melody],
    leadTimbre: preset.leadTimbre,
    chords: [...preset.chords] as [string, string, string, string],
    bassPattern: preset.bassPattern,
    padStyle: preset.padStyle,
    layers: {
      drums: true,
      lead: true,
      bass: true,
      pad: true,
      sidechain: true,
      riser: true,
      preDropSilence: true,
    },
  };
}

export function createInitialDraftRecord(): Record<LabGenreKey, LabGenreDraft> {
  return {
    epic: createDefaultDraft('epic'),
    sunny: createDefaultDraft('sunny'),
    emotional: createDefaultDraft('emotional'),
    tropical: createDefaultDraft('tropical'),
    anime: createDefaultDraft('anime'),
  };
}

export interface SavedLabPreset {
  id: string;
  num: number;
  name: string;
  draft: LabGenreDraft;
}

export function cloneLabDraft(draft: LabGenreDraft): LabGenreDraft {
  const defaultTimbre = GENRE_PRESETS[draft.genreKey].leadTimbre;
  const leadTimbre: LeadTimbreId =
    draft.leadTimbre === 'supersaw' ||
    draft.leadTimbre === 'pluck' ||
    draft.leadTimbre === 'vocal' ||
    draft.leadTimbre === 'piano'
      ? draft.leadTimbre
      : defaultTimbre;

  return {
    genreKey: draft.genreKey,
    bpm: draft.bpm,
    drums: {
      kick: [...draft.drums.kick],
      snare: [...draft.drums.snare],
      clap: [...draft.drums.clap],
      chat: [...draft.drums.chat],
      ohat: [...draft.drums.ohat],
    },
    melody: [...draft.melody],
    leadTimbre,
    chords: [...draft.chords] as [string, string, string, string],
    bassPattern: draft.bassPattern,
    padStyle: draft.padStyle,
    layers: {
      drums: draft.layers.drums,
      lead: draft.layers.lead,
      bass: draft.layers.bass,
      pad: draft.layers.pad,
      sidechain: draft.layers.sidechain,
      riser: draft.layers.riser,
      preDropSilence: draft.layers.preDropSilence ?? true,
    },
  };
}

export function getModifiedSteps(
  draft: LabGenreDraft,
  baseline?: LabGenreDraft
): Record<LabStepId, boolean> {
  const base = baseline ?? createDefaultDraft(draft.genreKey);

  let drums = false;
  const drumKeys: DrumTrackId[] = ['kick', 'snare', 'clap', 'chat', 'ohat'];
  for (const k of drumKeys) {
    for (let i = 0; i < 16; i++) {
      if (draft.drums[k][i] !== base.drums[k][i]) {
        drums = true;
        break;
      }
    }
    if (drums) break;
  }

  let melody = (draft.leadTimbre ?? base.leadTimbre) !== base.leadTimbre;
  if (!melody) {
    for (let i = 0; i < 16; i++) {
      if (draft.melody[i] !== base.melody[i]) {
        melody = true;
        break;
      }
    }
  }
  if (!melody) {
    for (let i = 0; i < 4; i++) {
      if (draft.chords[i] !== base.chords[i]) {
        melody = true;
        break;
      }
    }
  }

  let drop = draft.bassPattern !== base.bassPattern || draft.padStyle !== base.padStyle;
  if (!drop) {
    const layerKeys: (keyof LabDropLayers)[] = [
      'drums',
      'lead',
      'bass',
      'pad',
      'sidechain',
      'riser',
      'preDropSilence',
    ];
    for (const lk of layerKeys) {
      if ((draft.layers[lk] ?? base.layers[lk]) !== base.layers[lk]) {
        drop = true;
        break;
      }
    }
  }

  return { drums, melody, drop };
}

export function isDraftModified(draft: LabGenreDraft, baseline?: LabGenreDraft): boolean {
  const base = baseline ?? createDefaultDraft(draft.genreKey);
  if (draft.bpm !== base.bpm) return true;
  const steps = getModifiedSteps(draft, base);
  return steps.drums || steps.melody || steps.drop;
}
