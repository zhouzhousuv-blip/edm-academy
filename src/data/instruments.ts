import { InstrumentCardData } from '../types/edm';

export const INSTRUMENTS: InstrumentCardData[] = [
  {
    id: 'reverb-piano',
    name: '大混响钢琴',
    englishName: 'Reverberant Piano',
    persona: '情绪定调大师',
    shortDesc: '像在空旷教堂里弹响第一声，一秒把听众拉进故事。',
    sections: ['Intro 前奏', 'Breakdown 间奏'],
    roleAnalysis:
      '高燃电音绝不是从头炸到尾！先用干净却带有长尾“回声空间感（Reverb）”的钢琴弹奏核心旋律，建立孤独、唯美或充满希望的画面，为后面的巨大反差埋下伏笔。',
    listeningTip: '注意听琴键按下去后，声音并没有立刻消失，而是像雾气一样在空气里缓缓散开。',
    examples: [
      {
        artist: 'Alan Walker',
        track: '《Faded》',
        moment: '0:00–0:24 开篇标志性孤冷钢琴独奏，全曲灵魂旋律',
      },
      {
        artist: 'Avicii',
        track: '《Waiting For Love》',
        moment: '0:00–0:30 明亮轻快的跳跃和弦钢琴，瞬间点燃期待',
      },
    ],
    accentColor: '#38BDF8',
    promptKeyword: 'atmospheric reverberant grand piano',
  },
  {
    id: 'acoustic-guitar',
    name: '民谣木吉他',
    englishName: 'Acoustic Guitar',
    persona: '自由与叙事感来源',
    shortDesc: '给冰冷的电子合成器注入阳光、公路和人情味。',
    sections: ['Intro 前奏', 'Breakdown 间奏'],
    roleAnalysis:
      '纯电子音色容易听久发腻。把清脆的木吉他扫弦或指弹放进前奏和间奏，会立刻产生“开车迎着日出出发”的辽阔叙事感，让副歌的电子爆发显得格外热血动人。',
    listeningTip: '留意拨片扫过琴弦时轻微的“擦弦木头质感”，它让整首歌瞬间有了温度。',
    examples: [
      {
        artist: 'Avicii',
        track: '《Wake Me Up》',
        moment: '0:00–0:35 经典民谣扫弦开篇，把乡村与电音完美融合',
      },
      {
        artist: 'Avicii',
        track: '《The Nights》',
        moment: '0:00–0:28 充满冒险精神的轻快吉他节奏铺垫',
      },
    ],
    accentColor: '#F59E0B',
    promptKeyword: 'bright strummed acoustic folk guitar',
  },
  {
    id: 'supersaw-synth',
    name: '超锯齿合成器',
    englishName: 'Supersaw Synth',
    persona: '副歌炸裂主角',
    shortDesc: '7 把以上微微错开的锯齿波同时齐鸣，瞬间铺满左右声道。',
    sections: ['Drop 高潮'],
    roleAnalysis:
      '这就是电音副歌“突然变宽、变厚、燃到起鸡皮疙瘩”的终极武器！制作人把多条锯齿波音色做极细微的音高错位（Detune）并向左右声道摊开，形成如海浪般席卷全场的声音巨墙。',
    listeningTip: '对比单音钢琴，感受它像激光束一样厚实、宽广且充满高频毛刺的辉煌感。',
    examples: [
      {
        artist: 'Alan Walker',
        track: '《Spectre》',
        moment: '0:45 首次 Drop 爆发，高亢厚重的标志性电音主音',
      },
      {
        artist: 'Avicii',
        track: '《Levels》',
        moment: '1:00 经典副歌核心旋律，音乐节全场高举双手的瞬间',
      },
      {
        artist: 'Martin Garrix',
        track: '《High On Life》',
        moment: '0:52 超宽立体声和弦与主音齐鸣，情绪直冲顶点',
      },
    ],
    accentColor: '#A855F7',
    promptKeyword: 'massive wide detuned supersaw lead synth',
  },
  {
    id: 'pluck-synth',
    name: '拨弦合成器',
    englishName: 'Pluck Synth',
    persona: '颗粒感与推进引擎',
    shortDesc: '音头清脆、收尾干脆，像一颗颗弹跳的光点推着节奏往前跑。',
    sections: ['Intro 前奏', 'Build-up 蓄力', 'Drop 高潮'],
    roleAnalysis:
      '把合成器的音量包络调成“瞬间出声、迅速衰减”，就能得到极具颗粒弹性的 Pluck。它既能担任热带电音的清爽主角，也能在蓄力段随着滤波器逐渐打开，让画面越来越明亮紧迫。',
    listeningTip: '听每一个音符像水滴或弹珠一样“哒哒哒”弹跳，干净利落绝不拖泥带水。',
    examples: [
      {
        artist: 'Alan Walker',
        track: '《Force》',
        moment: '0:00–0:45 标志性高频弹跳拨弦旋律，一听就上头',
      },
      {
        artist: 'Kygo',
        track: '《Firestone》',
        moment: '0:50 热带风清脆马林巴拨弦 Drop，松弛又抓耳',
      },
      {
        artist: 'TheFatRat',
        track: '《Unity》',
        moment: '0:15 富有游戏感的弹跳合成器主旋律',
      },
    ],
    accentColor: '#10B981',
    promptKeyword: 'crisp bouncy melodic pluck synth',
  },
  {
    id: 'kick-sub',
    name: '四四拍底鼓与超低音',
    englishName: 'Kick & Sub Bass',
    persona: '心脏与胸腔震动',
    shortDesc: '每拍一下“咚！咚！咚！咚！”，直接接管你的心跳和脚步。',
    sections: ['Drop 高潮'],
    roleAnalysis:
      '高燃电音的地基由两部分组成：底鼓（Kick）负责每一拍干脆利落的“拳击敲击感”；超低音（Sub Bass）负责在 40–80Hz 铺满浑厚的胸腔震动。两者咬合，听众就会忍不住点头晃肩。',
    listeningTip: '戴上耳机能明显感到耳膜下方有一股沉稳、弹性十足的空气震动推着节拍走。',
    examples: [
      {
        artist: '几乎所有 128 BPM 高燃电音',
        track: '《Fade》《Levels》《Unity》等',
        moment: 'Drop 高潮核心骨架：每一小节均匀砸下 4 下强劲底鼓',
      },
      {
        artist: 'Martin Garrix',
        track: '《Animals / High On Life》',
        moment: '副歌高潮处，底鼓与深沉 Sub Bass 撑起整个音乐节低频能量',
      },
    ],
    accentColor: '#EF4444',
    promptKeyword: 'punchy four-on-the-floor kick and deep warm sub bass',
  },
  {
    id: 'orchestral-strings',
    name: '管弦乐弦乐组',
    englishName: 'Orchestral Strings',
    persona: '电影级史诗气场',
    shortDesc: '大提琴托底、小提琴拉高，瞬间把舞曲升级成好莱坞大片。',
    sections: ['Breakdown 间奏', 'Build-up 蓄力', 'Drop 高潮'],
    roleAnalysis:
      '在电音里加入拉长音的小提琴和大提琴群奏，能立刻填满中高频空气并赋予作品“史诗、宏大、英雄出征”的画面感。就算你看不懂五线谱，弦乐一拉高，情绪立马跟着起飞。',
    listeningTip: '听背景里像丝绸一样连绵不断、逐渐攀升的合奏长音，它在默默托举整首曲子。',
    examples: [
      {
        artist: 'Avicii',
        track: '《The Nights》',
        moment: '副歌与间奏铺底弦乐，烘托出青春无悔的宏大叙事',
      },
      {
        artist: 'TheFatRat',
        track: '《Monody》',
        moment: '0:00–0:45 史诗感弦乐与长笛交织，宛如奇幻冒险开场',
      },
      {
        artist: 'Alan Walker',
        track: '《Alone》',
        moment: '间奏过渡段柔和弦乐铺陈，拉满孤独又温暖的史诗氛围',
      },
    ],
    accentColor: '#F472B6',
    promptKeyword: 'cinematic soaring orchestral string section',
  },
  {
    id: 'riser-snare',
    name: '白噪声扫频与军鼓滚奏',
    englishName: 'Riser & Snare Roll',
    persona: '情绪引爆倒计时',
    shortDesc: '军鼓越敲越密、电流声越升越高——所有人都在屏息等炸！',
    sections: ['Build-up 蓄力'],
    roleAnalysis:
      '进副歌前 4–8 小节的“过山车爬坡神器”。军鼓从 1 拍敲 1 下加速到 2 下、4 下、8 下（滚奏），同时白噪声（像喷气机起飞的沙沙声）音高不断攀升，把听众的期待值拉到极限，然后猛然停顿半拍——BOOM！',
    listeningTip: '注意听鼓点从慢变快像心跳加速，背景的“嘶——呼——”声像气球快吹破一样不断拔高。',
    examples: [
      {
        artist: '几乎所有高燃 EDM',
        track: '《Spectre》《Levels》《Hope》',
        moment: '每次进入 Drop 前的最后 4–8 小节蓄力冲刺段',
      },
      {
        artist: 'Avicii',
        track: '《Levels》',
        moment: '0:45–0:59 教科书级军鼓加速滚奏 + 扫频拉升，随后精准爆发',
      },
    ],
    accentColor: '#3B82F6',
    promptKeyword: 'accelerating snare roll and intense white noise sweep riser',
  },
];

export const INSTRUMENT_MAP: Record<InstrumentCardData['id'], InstrumentCardData> =
  INSTRUMENTS.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<InstrumentCardData['id'], InstrumentCardData>
  );
