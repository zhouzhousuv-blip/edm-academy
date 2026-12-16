import React, { useEffect } from 'react';
import { ExternalLink, X } from 'lucide-react';

interface OpenSourceCreditsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const OpenSourceCreditsModal: React.FC<OpenSourceCreditsModalProps> = ({
  isOpen,
  onClose,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="open-source-credits-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[85vh] overflow-y-auto rounded-2xl bg-[#171A21] border border-white/[0.08] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 sm:px-6 pt-5 pb-4 border-b border-white/[0.06]">
          <div>
            <h2
              id="open-source-credits-title"
              className="text-[16px] font-semibold text-[#E8ECF2]"
            >
              开源致谢与版权声明
            </h2>
            <p className="mt-1 text-[12px] text-[#9AA3B2]">
              © 2026 熊厅 · 遵循以下开源音频引擎与采样素材许可协议
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭开源致谢"
            className="btn-studio w-9 h-9 rounded-xl flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Attribution Content */}
        <div className="px-5 sm:px-6 py-5 space-y-4 text-[13px] leading-relaxed text-[#E8ECF2]/85">
          {/* Tone.js */}
          <section
            aria-label="音频引擎致谢"
            className="rounded-xl bg-[#13161D] border border-white/[0.06] p-4 space-y-2"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-[14px] font-semibold text-[#E8ECF2]">
                Tone.js 实时音频合成引擎
              </h3>
              <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#20242E] text-[#10B981]">
                MIT License
              </span>
            </div>
            <p className="text-[12px] text-[#9AA3B2]">
              全站音频合成、母带效果链、侧链呼吸与多轨节拍调度由{' '}
              <a
                href="https://tonejs.github.io/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#10B981] hover:text-[#34D399] underline underline-offset-2"
              >
                Tone.js
              </a>{' '}
              搭配浏览器原生 Web Audio API 本地实时驱动。
            </p>
            <p className="text-[11px] text-[#7C8596]">
              Copyright (c) 2014-2020 Yotam Mann ·{' '}
              <a
                href="https://github.com/Tonejs/Tone.js/blob/dev/LICENSE.md"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[#E8ECF2] underline underline-offset-2"
              >
                查看 MIT 协议原文
              </a>
            </p>
          </section>

          {/* tonejs-instruments */}
          <section
            aria-label="真实乐器采样库致谢"
            className="rounded-xl bg-[#13161D] border border-white/[0.06] p-4 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-[14px] font-semibold text-[#E8ECF2]">
                nbrosowsky/tonejs-instruments 乐器采样库
              </h3>
              <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#20242E] text-[#10B981]">
                CC BY 3.0 / MIT
              </span>
            </div>
            <p className="text-[12px] text-[#9AA3B2]">
              钢琴、民谣木吉他与管弦乐弦乐组等原声采样均源自{' '}
              <a
                href="https://github.com/nbrosowsky/tonejs-instruments"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#10B981] hover:text-[#34D399] underline underline-offset-2"
              >
                tonejs-instruments
              </a>
              （Copyright (c) 2018 Nicholaus P. Brosowsky；代码采用 MIT 协议，采样素材采用{' '}
              <a
                href="https://creativecommons.org/licenses/by/3.0/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#10B981] hover:text-[#34D399] underline underline-offset-2"
              >
                CC BY 3.0
              </a>{' '}
              署名协议），经 Tone.Sampler 本地加载演奏。
            </p>

            <div className="pt-1 space-y-1.5 text-[12px] text-[#E8ECF2]/80">
              <p className="text-[11px] font-medium text-[#9AA3B2]">
                原始采样溯源（依据 sample-source-info.txt）：
              </p>
              <ul className="space-y-1 text-[12px] text-[#9AA3B2] list-disc pl-4">
                <li>
                  <span className="text-[#E8ECF2]/90">大混响钢琴（Piano）&amp; 管弦乐弦乐组（Violin）</span>：
                  <a
                    href="http://vis.versilstudios.net/vsco-community.html"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-[#34D399] underline underline-offset-2"
                  >
                    Versilian Studios Chamber Orchestra 2 (VSO2)
                  </a>
                </li>
                <li>
                  <span className="text-[#E8ECF2]/90">民谣木吉他（Acoustic Guitar）</span>：
                  <a
                    href="http://theremin.music.uiowa.edu/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-[#34D399] underline underline-offset-2"
                  >
                    University of Iowa Electronic Music Studios
                  </a>
                </li>
              </ul>
              <p className="text-[11px] text-[#7C8596] pt-1">
                变更说明：本项目精选每件乐器 4 个跨八度单音 MP3 本地托管，仅将文件名中的升号{' '}
                <code className="px-1 py-0.5 rounded bg-[#20242E] text-[#E8ECF2]/80">#</code>{' '}
                重命名为{' '}
                <code className="px-1 py-0.5 rounded bg-[#20242E] text-[#E8ECF2]/80">s</code>{' '}
                （如 <code className="px-1 py-0.5 rounded bg-[#20242E] text-[#E8ECF2]/80">Fs3.mp3</code>）以适配静态路径，音频内容本身未作修改。
              </p>
            </div>
          </section>

          {/* Interactive Lab EDM Drum & Riser Samples (CC0 1.0) */}
          <section
            aria-label="互动实验室电子鼓与扫频采样致谢"
            className="rounded-xl bg-[#13161D] border border-white/[0.06] p-4 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-[14px] font-semibold text-[#E8ECF2]">
                电子鼓组与上升扫频采样（互动实验室 / 乐器百科）
              </h3>
              <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#20242E] text-[#10B981]">
                CC0 1.0
              </span>
            </div>
            <ul className="space-y-1.5 text-[12px] text-[#9AA3B2] list-disc pl-4">
              <li>
                <span className="text-[#E8ECF2]/90">
                  底鼓 Kick / 军鼓 Snare / 拍手 Clap / 闭镲 / 开镲 / 爆发镲片
                </span>
                ：源自{' '}
                <a
                  href="https://github.com/Boochi44/free-drum-samples"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#10B981] hover:text-[#34D399] underline underline-offset-2"
                >
                  Boochi44/free-drum-samples
                </a>
                （
                <a
                  href="https://creativecommons.org/publicdomain/zero/1.0/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#E8ECF2] underline underline-offset-2"
                >
                  CC0 1.0
                </a>
                ；部分单发衍生自 Edward Loveall 的 TR-808 录音，CC0）。
              </li>
              <li>
                <span className="text-[#E8ECF2]/90">上升扫频（Riser）</span>：源自{' '}
                <a
                  href="https://freesound.org/people/deadrobotmusic/sounds/669969/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#10B981] hover:text-[#34D399] underline underline-offset-2"
                >
                  Freesound #669969 — white noise build by deadrobotmusic
                </a>
                （CC0 1.0）。
              </li>
            </ul>
            <p className="text-[11px] text-[#7C8596]">
              处理说明：已对原始素材裁切冗余尾段静音、添加平滑淡出并统一峰值响度，压缩为轻量 MP3 本地托管。
            </p>
          </section>

          {/* Interactive Lab Synth Samples (MIT + CC BY 3.0) */}
          <section
            aria-label="互动实验室电音合成器采样致谢"
            className="rounded-xl bg-[#13161D] border border-white/[0.06] p-4 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-[14px] font-semibold text-[#E8ECF2]">
                电音合成器与人声采样（Supersaw / Pad / Vocal Chops）
              </h3>
              <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#20242E] text-[#10B981]">
                MIT / CC BY 3.0
              </span>
            </div>
            <ul className="space-y-1.5 text-[12px] text-[#9AA3B2] list-disc pl-4">
              <li>
                <span className="text-[#E8ECF2]/90">
                  Supersaw 主音（superSaw）
                </span>
                ：源自{' '}
                <a
                  href="https://github.com/scribbletune/sampler"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#10B981] hover:text-[#34D399] underline underline-offset-2"
                >
                  scribbletune/sampler
                </a>
                （Copyright (c) 2018 Scribbletune，MIT License）。
              </li>
              <li>
                <span className="text-[#E8ECF2]/90">
                  和弦垫（Pad · pad_3_polysynth）与人声切片（Vocal Chops · voice_oohs）
                </span>
                ：源自{' '}
                <a
                  href="https://github.com/gleitz/midi-js-soundfonts"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#10B981] hover:text-[#34D399] underline underline-offset-2"
                >
                  gleitz/midi-js-soundfonts
                </a>
                （Copyright (C) 2012 Benjamin Gleitzman，MIT）所打包的{' '}
                <span className="text-[#E8ECF2]/90">FluidR3_GM</span> SoundFont（Frank Wen，
                <a
                  href="https://creativecommons.org/licenses/by/3.0/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#10B981] hover:text-[#34D399] underline underline-offset-2"
                >
                  CC BY 3.0
                </a>
                ）。
              </li>
            </ul>
            <p className="text-[11px] text-[#7C8596]">
              变更说明（CC BY 3.0）：Pad（C3 / G3 / C4 / G4）与 Vocal（C4 / G4 / C5 / G5）各精选 4 个跨八度单音，统一峰值响度、裁切时长并加平滑淡出，以适配浏览器多音部实时演奏。
            </p>
          </section>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between gap-3 px-5 sm:px-6 py-4 border-t border-white/[0.06] flex-wrap">
          <a
            href="https://github.com/zhouzhousuv-blip/edm-academy/blob/main/THIRD_PARTY_LICENSES.md"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-[12px] text-[#9AA3B2] hover:text-[#34D399] transition-colors"
          >
            <span>完整第三方协议（THIRD_PARTY_LICENSES.md）</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          </a>
          <button
            type="button"
            onClick={onClose}
            className="btn-studio px-4 py-2 rounded-xl text-[12px] font-medium cursor-pointer"
          >
            我知道了
          </button>
        </div>
      </div>
    </div>
  );
};
