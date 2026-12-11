# 高燃旋律电音学院（Melodic EDM Academy）

面向零乐理新手的互动式旋律电音学习网站：通过“听声音、看图示、传歌拆解”，用耳朵和交互界面秒懂高燃纯电音的制作逻辑。

## 技术栈
- **前端框架**：React 18 + Vite 6 + TypeScript + Tailwind CSS v4
- **实时音频合成**：Tone.js（5 大流派 Demo、7 种核心乐器音色、术语实时开关、16 秒高潮四段拆解全由代码实时合成，零外部音频 URL 依赖）
- **本地离线音频分析**：浏览器原生 Web Audio API（`AudioContext` + `OfflineAudioContext` + Radix-2 FFT 频谱分析 + 自相关 BPM 测算）

## 目录结构

```text
edm-academy/
├── index.html
├── package.json
├── deno.json
├── vite.config.ts
├── src/
│   ├── App.tsx
│   ├── index.css                             # Material 3 暗色层级与动态情绪主题色变量
│   ├── types/edm.ts                          # 全局类型定义
│   ├── data/
│   │   ├── genres.ts                         # 5 大高燃旋律电音流派与主题色配置
│   │   └── instruments.ts                    # 7 大核心乐器/音色设定与歌曲位置举例
│   ├── audio/
│   │   ├── audioEngine.ts                    # 全局互斥音频引擎（统一音量、实时电平表、自动 Tone.start）
│   │   ├── genreDemos.ts                     # 5 种流派 4 小节实时循环 Demo
│   │   ├── instrumentDemos.ts                # 7 种乐器单音色 / 带鼓点实时试听
│   │   ├── labEngine.ts                      # 5 大术语实时开关 & 16 秒四段高潮波形引擎
│   │   ├── songAnalyzer.ts                   # Web Audio API 真实离线解码、分段、BPM 与 FFT 频谱分析
│   │   ├── sampleTrackSynth.ts               # 内置 128 BPM 电音示例 WAV 生成器（用于一键试测）
│   │   └── geminiAnalyzer.ts                 # 可选 Gemini 多模态深度听歌面板（Key 仅存本地）
│   └── components/
│       ├── layout/
│       │   ├── Sidebar.tsx                   # 桌面 220px 左侧导航栏 + 移动端顶部横向滚动标签
│       │   └── StickyAudioBar.tsx            # 底部常驻迷你全局播放控制条
│       ├── instruments/
│       │   └── InstrumentIllustrations.tsx   # 7 张原创内联 SVG 矢量乐器插画
│       └── modules/
│           ├── GenreAtlasModule.tsx          # 栏目一：高燃流派图谱
│           ├── InstrumentEncyclopediaModule.tsx # 栏目二：电音乐器与音色百科
│           ├── LabModule.tsx                 # 栏目三：术语开关与高潮拆解实验室
│           ├── SongAnalyzerModule.tsx        # 栏目四：上传歌曲智能分析仪
│           └── PromptBuilderModule.tsx       # 栏目五：AI 音乐提示词积木
```

## 快速启动

```bash
# 使用 Deno 2（推荐，当前环境自带）
deno install
deno task dev

# 或使用 Node.js / npm
npm install
npm run dev
```

打开浏览器访问 `http://127.0.0.1:5173`。
