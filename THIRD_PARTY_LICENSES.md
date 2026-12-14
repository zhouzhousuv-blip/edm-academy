# Third-Party Licenses & Open-Source Attributions

本项目「熊厅（Melodic EDM Academy）」在音频实时合成与原声乐器采样中严格遵守以下第三方开源项目与音频素材许可协议，并在此完整保留其原始版权与许可文件。

## 使用清单与溯源说明

| 组件 / 素材 | 作者 / 项目 | 许可协议 | 本项目使用范围与变更说明 |
| :--- | :--- | :--- | :--- |
| **Tone.js** | Yotam Mann ([Tonejs/Tone.js](https://github.com/Tonejs/Tone.js)) | MIT License | 搭配浏览器原生 Web Audio API，负责全站实时音频合成、效果链处理、侧链控制与多轨节拍调度。 |
| **tonejs-instruments** | Nicholaus P. Brosowsky ([nbrosowsky/tonejs-instruments](https://github.com/nbrosowsky/tonejs-instruments)) | Code: MIT License<br/>Samples: [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) | 供 `Tone.Sampler` 本地加载原声乐器采样。本项目精选以下 3 组乐器各 4 个跨八度单音 MP3 存放于 `public/samples/`：<br/>• `piano`（`C3`, `Fs3`, `C4`, `C5`）— 源自 **VSO2**（Versilian Studios Chamber Orchestra 2 Community Edition）<br/>• `guitar-acoustic`（`G2`, `Fs3`, `C4`, `C5`）— 源自 **University of Iowa** Electronic Music Studios<br/>• `violin`（`G3`, `C4`, `G4`, `C5`）— 源自 **VSO2**（Versilian Studios Chamber Orchestra 2 Community Edition）<br/>**变更说明（CC BY 3.0）**：仅按八度精选部分单音并将其文件名中的升号 `#` 重命名为 `s`（如 `F#3.mp3` → `Fs3.mp3`）以兼容静态托管 URL 路径，音频内容本身未做其他修改。 |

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
