import { GenreTheme } from '../types/edm';

export const GENRES: GenreTheme[] = [
  {
    id: 'cold-epic',
    name: '冷冽史诗燃',
    englishName: 'Melodic Electro House',
    emotionLabel: '史诗燃',
    colorName: '冰川青',
    accentHex: '#38BDF8',
    accentRgb: '56, 189, 248',
    accentSoft: 'rgba(56, 189, 248, 0.14)',
    accentGlow: 'rgba(56, 189, 248, 0.28)',
    tagline: '孤独钢琴拉满空间感，副歌瞬间化作冰川风暴',
    plainTags: ['大混响孤冷钢琴', '厚重超锯齿主音', '电影级宿命感', '反差拉满'],
    references: [
      { artist: 'Alan Walker', tracks: '《Fade》《Spectre》《Force》' },
    ],
    bpmRange: '90 / 128 BPM',
    demoBpm: 128,
    scaleColor: '小调（深邃、冷峻、悲壮）',
    keySignature: 'F# Minor / A Minor',
    soundRecipe: '前奏用带长尾混响的孤冷钢琴定调，高潮叠加宽广超锯齿合成器 + 稳健四四拍底鼓。',
    promptKeywords:
      'cold epic melodic electro house, Alan Walker style, atmospheric reverberant piano, soaring wide supersaw lead, deep sub bass, cinematic melancholic minor key, massive euphoric drop',
  },
  {
    id: 'sunny-anthemic',
    name: '阳光热血燃',
    englishName: 'Anthemic Progressive House',
    emotionLabel: '热血燃',
    colorName: '琥珀橙',
    accentHex: '#F59E0B',
    accentRgb: '245, 158, 11',
    accentSoft: 'rgba(245, 158, 11, 0.15)',
    accentGlow: 'rgba(245, 158, 11, 0.28)',
    tagline: '明亮切分钢琴配民谣扫弦，把万人音乐节的日落装进耳朵',
    plainTags: ['明亮切分钢琴', '民谣木吉他质感', '万人合唱副歌', '热泪盈眶'],
    references: [
      { artist: 'Avicii', tracks: '《Levels》《The Nights》《Wake Me Up》' },
      { artist: 'Martin Garrix', tracks: '《High On Life》' },
    ],
    bpmRange: '128 BPM',
    demoBpm: 128,
    scaleColor: '大调（阳光、辽阔、积极向上）',
    keySignature: 'C Major / G Major',
    soundRecipe: '轻快跳跃的切分钢琴或木吉他扫弦铺路，进入 Drop 后管弦弦乐托底、明亮旋律直冲云霄。',
    promptKeywords:
      'uplifting anthemic progressive house, Avicii festival style, bright syncopated piano chords, warm acoustic guitar strums, euphoric festival supersaw melody, driving four-on-the-floor kick, sunny major key',
  },
  {
    id: 'emotional-future',
    name: '情感核爆燃',
    englishName: 'Melodic Future Bass',
    emotionLabel: '情感燃',
    colorName: '霓虹紫',
    accentHex: '#A855F7',
    accentRgb: '168, 85, 247',
    accentSoft: 'rgba(168, 85, 247, 0.15)',
    accentGlow: 'rgba(168, 85, 247, 0.30)',
    tagline: '半拍重击配摇摆和弦墙，像烟花在夜空慢动作炸开',
    plainTags: ['140–150 半拍巨浪', '摇摆超锯齿和弦', '炸裂情绪冲击', '宽广立体声'],
    references: [
      { artist: 'Illenium', tracks: '《Fractures》《Good Things Fall Apart》' },
      { artist: 'Seven Lions', tracks: '《Rush Over Me》' },
    ],
    bpmRange: '140–150 BPM（半拍感）',
    demoBpm: 146,
    scaleColor: '大/小调交织（宏大、炽热、泪目）',
    keySignature: 'D# Major / C Minor',
    soundRecipe: '虽然速度高达 146 BPM，但军鼓落在第 3 拍制造“慢半拍巨浪”，配合呼吸起伏的摇摆和弦合成器轰鸣。',
    promptKeywords:
      'emotional melodic future bass, Illenium and Seven Lions inspired, halftime heavy drums, lush wobbling supersaw chord stacks, shimmering arps, huge emotional wall of sound, cinematic impact',
  },
  {
    id: 'tropical-sun',
    name: '热带阳光燃',
    englishName: 'Tropical House',
    emotionLabel: '热带燃',
    colorName: '薄荷绿',
    accentHex: '#10B981',
    accentRgb: '16, 185, 129',
    accentSoft: 'rgba(16, 185, 129, 0.15)',
    accentGlow: 'rgba(16, 185, 129, 0.28)',
    tagline: '清脆木琴拨弦与海风节拍，零压迫感的夏日微醺燃',
    plainTags: ['清脆马林巴拨弦', '轻松跃动节拍', '海岛微风感', '明快松弛'],
    references: [
      { artist: 'Kygo', tracks: '《Firestone》《Stole the Show》' },
    ],
    bpmRange: '100–110 BPM',
    demoBpm: 106,
    scaleColor: '大调（清爽、治愈、假日阳光）',
    keySignature: 'F Major / A Major',
    soundRecipe: '放慢到 106 BPM 左右的舒缓脚步，用圆润弹跳的马林巴/拨弦 Pluck 代替刺耳主音，配清脆响指与柔和底鼓。',
    promptKeywords:
      'melodic tropical house, Kygo style, crisp marimba and tropical pluck lead, warm airy pads, bouncy relaxed 106 BPM groove, soft punchy kick and finger snaps, sunny beach atmosphere',
  },
  {
    id: 'anime-sprint',
    name: '动漫/游戏冲刺燃',
    englishName: 'Melodic House / Glitch Hop',
    emotionLabel: '冲刺燃',
    colorName: '电光蓝',
    accentHex: '#3B82F6',
    accentRgb: '59, 130, 246',
    accentSoft: 'rgba(59, 130, 246, 0.16)',
    accentGlow: 'rgba(59, 130, 246, 0.30)',
    tagline: '跳跃 8-bit 芯片音色高速连击，自带通关加速 Buff',
    plainTags: ['8-bit 芯片旋律', '高密度跳跃音符', '游戏冒险爽感', '停不下来'],
    references: [
      { artist: 'TheFatRat', tracks: '《Unity》《Monody》' },
      { artist: 'Tobu', tracks: '《Hope》《Candyland》' },
    ],
    bpmRange: '128 BPM',
    demoBpm: 128,
    scaleColor: '大调（元气、热血、高密度冲刺）',
    keySignature: 'G Major / E Major',
    soundRecipe: '方波/脉冲波芯片合成器高速跑动，配合清脆八分音符贝斯与明亮击掌声，每一拍都充满跳跃推进力。',
    promptKeywords:
      'energetic melodic electro glitch hop, TheFatRat and Tobu style, bright 8-bit chiptune square lead, bouncy high-density arpeggios, crisp electronic drums, anime gaming rush, triumphant major melody',
  },
];

export const GENRE_MAP: Record<GenreTheme['id'], GenreTheme> = GENRES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<GenreTheme['id'], GenreTheme>
);
