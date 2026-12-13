# 高燃旋律电音学院 · 音频引擎与音色开发规范（SOUND_DESIGN_SPEC）

本文件固化本项目的专业音频母带规范、四层音色设计标准、开源采样本地化红线与插件化注册模板。**后续所有新增乐器或音色升级均默认先读取并严格遵循本规范。**

---

## 1. 全局唯一母带链与侧链总线（MasterBus & SidechainBus）

所有乐器、流派试听、实验室模块均**严禁直连 `Tone.Destination`**，必须统一经过 `src/audio/masterBus.ts` 导出的全局唯一母带链：

```text
[乐器插件 / SessionBus]
   ↓
[SidechainBus (可选动态避让)]
   ↓
[MasterBus.input (Tone.Gain)]
   ↓
[Tone.EQ3]          low: 0dB, mid: -2dB (削减 250Hz 浑浊低中频), high: +1.5dB (160Hz / 3200Hz)
   ↓
[Tone.Compressor]   threshold: -16dB, ratio: 3.5, attack: 0.01s, release: 0.15s
   ↓
[Tone.Limiter]      -1dB 真峰值安全天花板
   ↓
[Tone.Destination]  + 后级 Meter / FFT(64) 实时频谱采样
```

### 防爆音与资源释放铁律
1. 每次试听均分配独立 `sessionBus = createSessionBus()` 接入 `masterBus.input`。
2. 切换试听或停止时：
   - 立即停止并清空 `Tone.Transport` 调度（`transport.stop(); transport.cancel(0); transport.position = 0`）。
   - 对旧 `sessionBus` 执行 **`0.05s` 平滑线性淡出**（`fadeOutAndDisposeSession`），待淡出完成后（约 `75ms`）统一 `stop()` + `dispose()` 所有 Tone 节点，彻底杜绝 Click/Pop 爆音、音轨重叠与 Web Audio 内存泄漏。
3. 采样异步加载期间若用户切走或点停，必须通过 `isCancelled()` 令牌立即中止并销毁已建节点。

---

## 2. 开源采样本地化规范（Sampler 乐器红线）

原声类乐器（`engineType: 'sampler'`）优先采用高质量开源采样，严禁运行时请求第三方外链：

1. **目录与体积**：存放于 `public/samples/<instrument>/`，每件乐器精选 **4 个跨八度代表性单音 MP3**，全站总采样体积严格控制在 **1MB 以内**。
2. **文件命名严禁 `#` 字符**：升号统一用字母 `s` 替代（如 `Fs3.mp3`），避免静态服务器或 GitHub Pages URL 锚点截断；传入 `Tone.Sampler` 的 `urls` 映射表时再写标准音名（如 `{ 'F#3': 'Fs3.mp3' }`）。
3. **动态部署路径**：`baseUrl` 必须通过 `getSampleBaseUrl(folder)` 动态拼接 `${import.meta.env.BASE_URL}samples/<folder>/`，保证根域名与子路径（如 GitHub Pages）零 404。
4. **加载与降级兜底**：
   - 必须通过 `loadSamplerSafe()` 等待 `Tone.loaded()` 完成后再开始调度播放。
   - 若采样加载超时、404 或解码异常，**自动静默降级至纯 Tone.js 合成引擎**，严禁报错或静音。

---

## 3. 四层专业调音标准（Four-Layer Sound Design）

每件乐器模块设计必须完整覆盖以下四层，杜绝“干瘪单振荡器 + 机械等时单音”：

| 层级 | 设计目标 | 典型实践 |
| :--- | :--- | :--- |
| **第一层：发声体厚度（Body & Layering）** | 决定音色真实度与声场体量 | 原声乐器用多八度真实采样；电子主音用双层叠加（7 声部 `fatsawtooth` + 低八度滤波 `MonoSynth`）；底鼓叠瞬态高频 Click 层；超低音用 `triangle` 三角波确保手机/笔记本外放可听清。 |
| **第二层：滤波器与力度动态（Filter & Velocity）** | 塑造音头颗粒感与演奏呼吸 | 配置低通/带通滤波器与 `filterEnvelope`；分解和弦设置 `0.65–0.88` 力度起伏；扫弦按 `18–25ms` 错峰触发（下扫低→高，上扫高→低）。 |
| **第三层：空间与防浑浊效果链（FX & Clean Mix）** | 拉开立体声宽度并保持低频干净 | 旋律类声部加高通切泥（如 `140Hz`）防止打架；按需串接 `EQ3`、`Vibrato`、`Chorus`、`FeedbackDelay / PingPongDelay`、`Reverb`；核心高潮乐器接入 `SidechainBus`。 |
| **第四层：真实电音律动乐句（2–4 Bars Musical Phrase）** | 听完即懂在真实电音里的用法 | 编写 2–4 小节完整和弦进行与旋律（如 `Am→F→C→G`、`G→D→Em→C`、`F1→G1→A1`），支持「单音色试听」与「带鼓点试听」一键对比，且响应调音抽屉 5 个滑块实时参数热更新。 |

---

## 4. 新增乐器插件注册模板

新增乐器只需 3 步（无需修改核心播放引擎）：

1. 在 `src/audio/instruments/<newInstrument>.ts` 新建插件模块，实现 `InstrumentPlugin` 接口；
2. 在 `src/audio/instrumentRegistry.ts` 的 `INSTRUMENT_PLUGINS` 数组中注册该插件；
3. 若为原声采样乐器，将 4 个无 `#` 命名的 MP3 放入 `public/samples/<folder>/`。

### 最小插件代码模板

```ts
import * as Tone from 'tone';
import { INSTRUMENT_MAP } from '../../data/instruments';
import { InstrumentPlugin, InstrumentTuningParams } from './types';

export const myNewInstrumentPlugin: InstrumentPlugin = {
  id: 'pluck-synth', // 替换为新 InstrumentId
  meta: INSTRUMENT_MAP['pluck-synth'],
  iconId: 'pluck-synth',
  engineType: 'synth', // 或 'sampler'
  bpm: 128,
  durationSec: 7.5, // 4 bars @ 128 BPM
  defaultParams: {
    cutoffHz: 5200,
    attackDecay: 0.16,
    reverbWet: 0.28,
    spread: 24,
    sidechainDepth: 0.45,
  },
  tuningLabels: {
    attackDecayLabel: '起音 / 衰减',
    attackDecayHint: '数值越小颗粒越干脆，越大延音越饱满',
    spreadHint: '控制声部微调与立体声宽度',
  },
  async buildRig({ sidechainBus, params }) {
    const reverb = new Tone.Reverb({ decay: 2.2, wet: params.reverbWet }).connect(
      sidechainBus.input
    );
    const filter = new Tone.Filter(params.cutoffHz, 'lowpass').connect(reverb);
    const synth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'fatsawtooth', count: 3, spread: params.spread },
      envelope: { attack: 0.005, decay: params.attackDecay, sustain: 0.1, release: 0.25 },
      volume: -9,
    }).connect(filter);

    const part = new Tone.Part(
      (time, v) => {
        synth.triggerAttackRelease(v.note, v.dur, time, v.vel);
      },
      [
        { time: '0:0:0', note: 'A4', dur: '8n', vel: 0.8 },
        { time: '0:1:0', note: 'C5', dur: '8n', vel: 0.72 },
      ]
    ).start(0);

    const applyTuning = (next: InstrumentTuningParams) => {
      filter.frequency.rampTo(next.cutoffHz, 0.04);
      reverb.wet.rampTo(next.reverbWet, 0.04);
      synth.set({
        oscillator: { spread: next.spread },
        envelope: { decay: next.attackDecay },
      });
      sidechainBus.setDepth(next.sidechainDepth);
    };

    applyTuning(params);

    return {
      disposables: [part, synth, filter, reverb],
      applyTuning,
    };
  },
};
```
