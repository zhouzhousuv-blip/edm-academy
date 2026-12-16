# Third-Party Licenses & Open-Source Attributions

本项目「熊厅（Melodic EDM Academy）」在音频实时合成与原声乐器采样中严格遵守以下第三方开源项目与音频素材许可协议，并在此完整保留其原始版权与许可文件。

## 使用清单与溯源说明

| 组件 / 素材 | 作者 / 项目 | 许可协议 | 本项目使用范围与变更说明 |
| :--- | :--- | :--- | :--- |
| **Tone.js** | Yotam Mann ([Tonejs/Tone.js](https://github.com/Tonejs/Tone.js)) | MIT License | 搭配浏览器原生 Web Audio API，负责全站实时音频合成、效果链处理、侧链控制与多轨节拍调度。 |
| **tonejs-instruments** | Nicholaus P. Brosowsky ([nbrosowsky/tonejs-instruments](https://github.com/nbrosowsky/tonejs-instruments)) | Code: MIT License<br/>Samples: [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) | 供 `Tone.Sampler` 本地加载原声乐器采样。本项目精选以下 3 组乐器各 4 个跨八度单音 MP3 存放于 `public/samples/`：<br/>• `piano`（`C3`, `Fs3`, `C4`, `C5`）— 源自 **VSO2**（Versilian Studios Chamber Orchestra 2 Community Edition）<br/>• `guitar-acoustic`（`G2`, `Fs3`, `C4`, `C5`）— 源自 **University of Iowa** Electronic Music Studios<br/>• `violin`（`G3`, `C4`, `G4`, `C5`）— 源自 **VSO2**（Versilian Studios Chamber Orchestra 2 Community Edition）<br/>**变更说明（CC BY 3.0）**：仅按八度精选部分单音并将其文件名中的升号 `#` 重命名为 `s`（如 `F#3.mp3` → `Fs3.mp3`）以兼容静态托管 URL 路径，音频内容本身未作其他修改。 |
| **Free Drum Samples** | Boochi44 ([Boochi44/free-drum-samples](https://github.com/Boochi44/free-drum-samples))<br/>部分衍生自 Edward Loveall TR-808 录音 | [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) | 供「互动实验室」本地加载 5 轨鼓组与 Drop 镲片单发采样（存放于 `public/samples/drums/`）：<br/>• `kick.mp3`（`02-bounce/kicks/bounce-kick-02.wav`）<br/>• `snare.mp3`（`01-hard-trap/snares/hard-snare-01.wav`）<br/>• `clap.mp3`（`02-bounce/claps/clap-01.wav`）<br/>• `chat.mp3`（`01-hard-trap/hi-hats/hi-hat-closed-01.wav`）<br/>• `ohat.mp3`（`01-hard-trap/open-hats/open-hat-01.wav`）<br/>• `crash.mp3`（`02-bounce/fx/fx-cymbal.wav`）<br/>**处理说明**：裁切尾端冗余静音、做平滑淡出与峰值响度标准化后转码为 128kbps MP3。 |
| **Scribbletune Sampler** | Scribbletune ([scribbletune/sampler](https://github.com/scribbletune/sampler)) | MIT License | 供「互动实验室」`Tone.Sampler` 本地加载 Supersaw 合成主音采样：<br/>• `public/samples/supersaw/`（`C4`, `G4`, `C5`, `G5`）— 源自 `samples/superSaw/`<br/>**处理说明**：精选跨八度锚点单音，裁切冗余静音尾段并统一峰值标准化为 `-2 dB` 后转码为 128kbps MP3。 |
| **MIDI.js Soundfonts (FluidR3_GM)** | Wrapper: Benjamin Gleitzman ([gleitz/midi-js-soundfonts](https://github.com/gleitz/midi-js-soundfonts))<br/>SoundFont: Frank Wen (`FluidR3_GM.sf2`) | Wrapper: MIT License<br/>SoundFont: [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) | 供「互动实验室」与「乐器百科」`Tone.Sampler` 本地加载和弦垫（Pad）与人声切片（Vocal Chops）采样：<br/>• `public/samples/pad/`（`C3`, `G3`, `C4`, `G4`）— 源自 `FluidR3_GM/pad_3_polysynth-mp3/`<br/>• `public/samples/vocal/`（`C4`, `G4`, `C5`, `G5`）— 源自 `FluidR3_GM/voice_oohs-mp3/`<br/>**变更说明（CC BY 3.0）**：每组仅精选 4 个跨八度单音，统一峰值响度（Pad `-3 dB` / Vocal `-2 dB`）、裁切尾段并添加平滑淡出，以适配多音部实时演奏与人声切片触发。 |
| **white noise build [174bpm] [4 bar]** | deadrobotmusic ([Freesound #669969](https://freesound.org/people/deadrobotmusic/sounds/669969/)) | [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) | 供「互动实验室」蓄力段与开关反馈使用（`public/samples/fx/riser.mp3`）。<br/>**处理说明**：截取 `1.00s–5.45s` 核心连续攀升段、添加起止平滑淡入淡出并标准化峰值为 `-2 dB`，播放时按流派 BPM 动态匹配 2 小节时长。 |

---

## 1. Tone.js — `LICENSE.md`（原文完整保留）

Source: <https://github.com/Tonejs/Tone.js/blob/dev/LICENSE.md>

```text
MIT License

Copyright (c) 2014-2020 Yotam Mann

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## 2. nbrosowsky/tonejs-instruments — `LICENSE.md`（原文完整保留）

Source: <https://github.com/nbrosowsky/tonejs-instruments/blob/master/LICENSE.md>

```text
MIT License

Copyright (c) 2018 Nicholaus P. Brosowsky

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.


SAMPLES RELEASED UNDER [CC-BY 3.0](https://creativecommons.org/licenses/by/3.0/)
```

---

## 3. nbrosowsky/tonejs-instruments — `sample-source-info.txt`（原文完整保留）

Source: <https://github.com/nbrosowsky/tonejs-instruments/blob/master/sample-source-info.txt>

```text
bass        - Karoryfer
bassoon     - VSO2
cello       - Freesound - 12408__flcellogrl__real-cello-notes
contrabass  - VSO2
flute       - VSO2
french horn - VSO2
guitar ac   - Iowa
guitar el   - Karoryfer
guitar ny   - Freesound - 11573__quartertone__classicalguitar-multisampled
harmonium   - Freesound - 330410__donyaquick__harmonium-samples-all-keys-and-drones
harp        - VSO2
organ       - VSO2
piano       - VSO2
sax         - Karoryfer
trombone    - VSO2
trumpet     - VSO2
tuba        - VSO2
violin      - VSO2
xylophone   - VSO2


https://freesound.org
https://www.karoryfer.com/karoryfer-samples
http://vis.versilstudios.net/vsco-community.html
http://theremin.music.uiowa.edu/
```

---

## 4. scribbletune/sampler — `LICENSE`（原文完整保留）

Source: <https://github.com/scribbletune/sampler/blob/master/LICENSE>

```text
MIT License

Copyright (c) 2018 Scribbletune

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## 5. gleitz/midi-js-soundfonts (`FluidR3_GM`) — `LICENSE.txt`（原文完整保留）

Source: <https://github.com/gleitz/midi-js-soundfonts/blob/gh-pages/LICENSE.txt>

```text
Copyright (C) 2012 Benjamin Gleitzman (gleitz@mit.edu)

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

- Upstream SoundFont: `FluidR3_GM.sf2` by Frank Wen, released under **Creative Commons Attribution 3.0 (CC BY 3.0)** (<https://creativecommons.org/licenses/by/3.0/>).

---

## 6. Boochi44/free-drum-samples — CC0 1.0 声明

Source: <https://github.com/Boochi44/free-drum-samples/blob/main/README.md>

```text
All samples in this repository are released under the Creative Commons Zero (CC0 1.0) license.
You are free to use, modify and redistribute the samples in personal and commercial projects without attribution.

Some samples derived from the TR-808 recordings by Edward Loveall (CC0).
```

---

## 7. Freesound #669969 (`deadrobotmusic`) — CC0 1.0 声明

- Work: `white noise build [174bpm] [4 bar]` by **deadrobotmusic**
- Source: <https://freesound.org/people/deadrobotmusic/sounds/669969/>
- License: **Creative Commons Zero (CC0 1.0 Universal)** (<https://creativecommons.org/publicdomain/zero/1.0/>)
