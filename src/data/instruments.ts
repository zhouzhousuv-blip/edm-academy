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
    id: 'synth-pad',
    name: '氛围和弦垫',
    englishName: 'Synth Pad',
    persona: '空间空气感地毯',
    shortDesc: '像一层温暖发光的云雾铺满背景，把所有零散音色粘成一片星空。',
    sections: ['Intro 前奏', 'Breakdown 间奏', 'Drop 高潮'],
    roleAnalysis:
      '电音合成器最核心的“三大件”就是 Lead（主音）、Bass（贝斯）和 Pad（和弦垫）。Pad 通常起音柔和、延音绵长，不抢旋律风头，却像隐形胶水一样填满左右声道空隙——关掉它，整首歌瞬间变干瘪；打开它，画面立刻变深邃开阔。',
    listeningTip: '注意听旋律背后那层持续绵延、几乎听不出音头颗粒的“雾状和声墙”，它随着和弦缓缓流动。',
    examples: [
      {
        artist: 'Alan Walker',
        track: '《Alone》',
        moment: '0:00–0:32 宽广冷冽的电子氛围垫铺底，瞬间撑开巨大夜空感',
      },
      {
        artist: 'Illenium',
        track: '《Fractures》',
        moment: '间奏与副歌背景里持续呼吸起伏的温暖电子和弦垫',
      },
      {
        artist: 'Kygo',
        track: '《Stole the Show》',
        moment: '副歌背后轻盈空气感的暖垫，把热带拨弦托得格外通透',
      },
    ],
    accentColor: '#818CF8',
    promptKeyword: 'lush wide atmospheric warm synth pad',
  },
  {
    id: 'synth-bass',
    name: '合成贝斯',
    englishName: 'Synth Bass',
    persona: '律动与抓耳低音线',
    shortDesc: '比超低音更有颗粒和锯齿质感，哪怕手机外放也能听清的弹性低音。',
    sections: ['Drop 高潮', 'Build-up 蓄力'],
    roleAnalysis:
      '如果说 Sub Bass 是“靠胸腔感受的地震”，那 Synth Bass（如 Saw Bass、Reese Bass、Pluck Bass）就是“用耳朵听见的低音律动”。制作人用带丰富泛音的锯齿波叠加低通滤波，配合八分音符冲刺或反拍弹跳，在 100–450Hz 撑起整段副歌的推进力。',
    listeningTip: '跟着底鼓的缝隙去听那条“嗡—嗡—哒嗡”上下跳动的低音旋律线，它会带着你忍不住点脚。',
    examples: [
      {
        artist: 'Avicii',
        track: '《Levels》',
        moment: '1:00 Drop 爆发处紧咬底鼓的反拍弹跳合成贝斯，推动力拉满',
      },
      {
        artist: 'Martin Garrix',
        track: '《High On Life》',
        moment: '副歌底层厚实带锯齿泛音的冲刺贝斯线，撑起万人合唱气场',
      },
      {
        artist: 'TheFatRat',
        track: '《Unity》',
        moment: '0:30 清晰跳跃的颗粒感合成贝斯，像游戏引擎一样一路推着走',
      },
    ],
    accentColor: '#FB923C',
    promptKeyword: 'driving punchy melodic saw synth bassline',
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
    id: 'hi-hat',
    name: '电子踩镲',
    englishName: 'Closed & Open Hi-Hat',
    persona: '高频速度发动机',
    shortDesc: '短促的“滋滋”和敞开的“嚓——”，一加上整首歌速度感瞬间翻倍。',
    sections: ['Drop 高潮', 'Build-up 蓄力'],
    roleAnalysis:
      '底鼓负责稳住重拍，而真正让电音“跑起来、变丝滑、有律动摇摆感”的幕后功臣其实是踩镲！闭镲（Closed Hat）用细密 8/16 分音符织出速度纹理，开镲（Open Hat）精准卡在底鼓中间的反拍“咚-嚓-咚-嚓”，听感立刻轻盈带飞。',
    listeningTip: '把注意力放到声音最上方的金属亮色高频：短促清脆的是闭镲，带一点拉长空气尾巴的是开镲。',
    examples: [
      {
        artist: 'Avicii',
        track: '《Wake Me Up》',
        moment: 'Drop 进入后反拍清脆的“嚓—嚓—”开镲，瞬间点燃舞池摇摆感',
      },
      {
        artist: 'Tobu',
        track: '《Candyland》',
        moment: '高速细密的十六分闭镲滚奏，给轻快旋律加上源源不断的冲刺油门',
      },
    ],
    accentColor: '#22D3EE',
    promptKeyword: 'crisp 16th-note closed hi-hats and shimmering offbeat open hats',
  },
  {
    id: 'clap-snare',
    name: '拍手与电子军鼓',
    englishName: 'Clap & Snare',
    persona: '反拍律动爆点',
    shortDesc: '稳稳砸在每一小节第 2、4 拍，像全场观众齐声拍手把气氛顶上去。',
    sections: ['Drop 高潮', 'Build-up 蓄力'],
    roleAnalysis:
      '如果整首歌只有底鼓，会像单调的机器敲铁；在第 2、4 拍叠加清脆宽广的电子拍手（Clap）和扎实有力的电子军鼓（Snare），就形成了经典的“咚—啪—咚—啪”推拉呼吸感。制作人常把拍手稍微拉宽立体声，让副歌像置身万人现场。',
    listeningTip: '数着“1、2、3、4”听第 2 和第 4 拍那声干脆炸开的“啪！”，留意它往往带有一丝清脆的房间空气回响。',
    examples: [
      {
        artist: 'Alan Walker',
        track: '《Fade》',
        moment: 'Drop 里每小节第 2、4 拍清脆宽广的叠层拍手，干净利落极抓耳',
      },
      {
        artist: 'Illenium',
        track: '《Good Things Fall Apart》',
        moment: '半拍节奏里落在第 3 拍的超厚重电子军鼓与拍手叠击，情绪核爆感十足',
      },
    ],
    accentColor: '#F43F5E',
    promptKeyword: 'crisp layered stereo electronic clap and punchy backbeat snare',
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
    id: 'vocal-chops',
    name: '人声切片',
    englishName: 'Vocal Chops',
    persona: '洗脑“人味”钩子',
    shortDesc: '把歌手的元音切碎重新调音高，把人声当合成器弹成魔性副歌旋律。',
    sections: ['Drop 高潮', 'Intro 前奏'],
    roleAnalysis:
      '人耳天生对人声频段最敏感！制作人把录制好的“啊 / 哦 / 咿”元音切成 0.1–0.3 秒碎片，抹掉歌词含义，再重新移调排列、叠上乒乓延迟与宽混响。它既有电子舞曲的颗粒弹跳感，又自带无法替代的温度与洗脑 Hook。',
    listeningTip: '别去听它在“唱什么词”，把它当成一件会跳跃的清亮乐器，感受短促切分与明亮回声交织的魔性抓耳感。',
    examples: [
      {
        artist: 'Major Lazer & DJ Snake',
        track: '《Lean On》',
        moment: '0:48 副歌经典魔性“啊-哦-咿”人声切片，风靡全球的教科书范本',
      },
      {
        artist: 'Kygo & Selena Gomez',
        track: '《It Ain’t Me》',
        moment: '副歌把女声切碎后与热带拨弦交织，清爽又治愈',
      },
      {
        artist: 'Marshmello',
        track: '《Alone》',
        moment: '调高音调、俏皮跳跃的元音切片主旋律，一听就能跟着哼',
      },
    ],
    accentColor: '#C084FC',
    promptKeyword: 'catchy pitched melodic vocal chops with ping-pong delay',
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
