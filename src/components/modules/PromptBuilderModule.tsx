import React, { useMemo, useState } from 'react';
import { Check, Copy, Info } from 'lucide-react';
import { GENRES, GENRE_MAP } from '../../data/genres';
import { INSTRUMENTS, INSTRUMENT_MAP } from '../../data/instruments';
import { GenreId, InstrumentId } from '../../types/edm';

interface PromptBuilderModuleProps {
  activeGenreId: GenreId;
  onSelectGenre: (id: GenreId) => void;
}

const BPM_OPTIONS = [
  { bpm: 90, label: '90 BPM', desc: '慢速史诗 / 深沉大气' },
  { bpm: 110, label: '110 BPM', desc: '热带阳光 / 松弛跃动' },
  { bpm: 128, label: '128 BPM', desc: '黄金音乐节燃感' },
  { bpm: 145, label: '145 BPM', desc: '情感核爆 / 半拍巨浪' },
];

export const PromptBuilderModule: React.FC<PromptBuilderModuleProps> = ({
  activeGenreId,
  onSelectGenre,
}) => {
  const [selectedGenres, setSelectedGenres] = useState<GenreId[]>([activeGenreId]);
  const [bpm, setBpm] = useState<number>(128);
  const [introInstrument, setIntroInstrument] = useState<InstrumentId>('reverb-piano');
  const [enablePreDropPause, setEnablePreDropPause] = useState<boolean>(true);

  const [copiedTarget, setCopiedTarget] = useState<'style' | 'structure' | 'all' | null>(null);

  const toggleGenre = (id: GenreId) => {
    onSelectGenre(id);
    setSelectedGenres((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((item) => item !== id) : prev;
      }
      if (prev.length >= 2) {
        return [prev[1], id];
      }
      return [...prev, id];
    });
  };

  const { stylePrompt, structureTags } = useMemo(() => {
    const genreTokens = selectedGenres.map((gid) => GENRE_MAP[gid].promptKeywords);
    const introInst = INSTRUMENT_MAP[introInstrument];
    const pauseToken = enablePreDropPause
      ? 'dramatic half-beat pre-drop silence before explosive chorus'
      : 'seamless energetic transition into euphoric drop';

    const style = [
      'pure instrumental melodic EDM',
      ...genreTokens,
      `${bpm} BPM`,
      `intro featuring ${introInst.promptKeyword}`,
      'accelerating snare roll and white noise riser',
      pauseToken,
      'punchy four-on-the-floor kick, wide detuned supersaw lead, sidechain pumping groove, deep sub bass',
      'no vocals, no lyrics, studio mastered, crystal clear dynamic contrast',
    ].join(', ');

    const introEn = introInst.englishName;
    const structure = [
      `[Intro: Quiet & Atmospheric, ${introEn} solo, wide reverb, emotional melody]`,
      ``,
      `[Build-up: Rising energy, accelerating snare roll, sweeping white noise riser, filter opening]`,
      ...(enablePreDropPause
        ? [``, `[Pre-Drop Silence: Sudden half-beat vacuum pause, crisp cutoff]`]
        : []),
      ``,
      `[Drop: Maximum energy, massive wide supersaw synth lead, driving ${bpm} BPM kick & deep sub bass, strong sidechain pump]`,
      ``,
      `[Breakdown: Calm emotional breathing room, ${introEn} and warm orchestral strings]`,
      ``,
      `[Final Drop: Peak festival climax, full stereo width, soaring melodic hook]`,
      ``,
      `[Outro: Clean melodic fade out, instrumental only]`,
    ].join('\n');

    return { stylePrompt: style, structureTags: structure };
  }, [selectedGenres, bpm, introInstrument, enablePreDropPause]);

  const handleCopy = async (text: string, target: 'style' | 'structure' | 'all') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(target);
      setTimeout(() => setCopiedTarget(null), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <section className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#E8ECF2]">
          AI 音乐提示词积木
        </h1>
        <p className="text-[14px] text-[#9AA3B2] mt-2 max-w-2xl leading-relaxed">
          把前面听懂的流派、速度和前奏乐器自由拼装（支持最多混搭 2 种流派），
          右侧实时输出纯音乐英文风格词 + 无歌词结构标签，复制进 Suno 就能直接出歌。
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Interactive Block Selectors */}
        <div className="xl:col-span-7 space-y-6">
          {/* Block 1: Genre Templates (2-col side-by-side on mobile & desktop, 5th spans full cleanly) */}
          <div className="studio-card p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[15px] sm:text-[16px] font-bold text-[#E8ECF2]">
                1. 选择流派模板（支持单选或 2 种自定义混搭）
              </h2>
              <span className="text-[11px] text-[#9AA3B2] tabular-nums shrink-0 whitespace-nowrap">
                已选 {selectedGenres.length} / 2
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
              {GENRES.map((g) => {
                const isSelected = selectedGenres.includes(g.id);
                return (
                  <button
                    key={g.id}
                    type="button"
                    role="checkbox"
                    aria-checked={isSelected}
                    onClick={() => toggleGenre(g.id)}
                    className="group p-3 sm:p-3.5 rounded-xl border text-left theme-transition cursor-pointer hover:border-[#10B981]/55"
                    style={{
                      backgroundColor: isSelected ? 'rgba(16, 185, 129, 0.14)' : '#12151C',
                      borderColor: isSelected ? '#10B981' : 'rgba(255, 255, 255, 0.07)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[13px] sm:text-[14px] font-semibold truncate ${
                          isSelected ? 'text-[#34D399]' : 'text-[#E8ECF2]'
                        }`}
                      >
                        {g.name}
                      </span>
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 theme-transition ${
                          isSelected
                            ? 'bg-[#10B981] border border-[#10B981]'
                            : 'bg-transparent border border-[#64748B] group-hover:border-[#10B981]'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3 text-white stroke-[2.5]" />}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#9AA3B2] mt-1 truncate">
                      {g.bpmRange} · {g.englishName}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Block 2: BPM Selector */}
          <div className="studio-card p-6 space-y-4">
            <h2 className="text-[16px] font-bold text-[#E8ECF2]">
              2. 选择曲目速度（BPM）
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {BPM_OPTIONS.map((opt) => {
                const active = bpm === opt.bpm;
                return (
                  <button
                    key={opt.bpm}
                    type="button"
                    onClick={() => setBpm(opt.bpm)}
                    className="p-3.5 rounded-xl border text-left theme-transition cursor-pointer hover:border-[#10B981]/55"
                    style={{
                      backgroundColor: active ? 'rgba(16, 185, 129, 0.14)' : '#12151C',
                      borderColor: active ? '#10B981' : 'rgba(255, 255, 255, 0.07)',
                    }}
                  >
                    <div
                      className={`text-[16px] font-bold tabular-nums ${
                        active ? 'text-[#34D399]' : 'text-[#E8ECF2]'
                      }`}
                    >
                      {opt.label}
                    </div>
                    <div className="text-[11px] text-[#9AA3B2] mt-1">{opt.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Block 3: Intro Lead Instrument */}
          <div className="studio-card p-6 space-y-4">
            <h2 className="text-[16px] font-bold text-[#E8ECF2]">
              3. 选择前奏主打乐器 / 核心音色
            </h2>
            <div className="flex flex-wrap gap-2.5">
              {INSTRUMENTS.map((inst) => {
                const active = introInstrument === inst.id;
                return (
                  <button
                    key={inst.id}
                    type="button"
                    onClick={() => setIntroInstrument(inst.id)}
                    className={`px-3.5 py-2 rounded-xl text-[13px] font-medium cursor-pointer ${
                      active ? 'btn-studio-active' : 'btn-studio'
                    }`}
                  >
                    {inst.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Live Assembled Output Panel */}
        <div className="xl:col-span-5 studio-card-high p-6 space-y-5 xl:sticky xl:top-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[17px] font-bold text-[#E8ECF2]">
                实时生成结果（Suno 纯音乐配方）
              </h2>
              <p className="text-[12px] text-[#9AA3B2] mt-0.5">
                记得在 Suno 中打开「Instrumental（纯音乐）」或直接粘贴下方无歌词结构
              </p>
            </div>

            {/* Pre-Drop Silence Switch + Right-Side Info Tooltip */}
            <div className="flex items-center gap-2 shrink-0 pt-0.5">
              <button
                type="button"
                role="switch"
                aria-checked={enablePreDropPause}
                aria-label="开启 Drop 前半拍留白（Pre-Drop Silence）"
                onClick={() => setEnablePreDropPause((v) => !v)}
                className="w-11 h-6 rounded-full p-0.5 flex items-center shrink-0 theme-transition cursor-pointer"
                style={{
                  backgroundColor: enablePreDropPause ? '#10B981' : '#2A303E',
                  justifyContent: enablePreDropPause ? 'flex-end' : 'flex-start',
                }}
              >
                <span className="w-5 h-5 rounded-full bg-[#0F1115]" />
              </button>

              {/* Info Icon with Hover Tooltip */}
              <div className="relative group flex items-center">
                <button
                  type="button"
                  aria-label="查看 Drop 前半拍留白说明"
                  className="p-0.5 text-[#7C8596] hover:text-[#34D399] focus:text-[#34D399] theme-transition cursor-default focus:outline-none"
                >
                  <Info className="w-4 h-4" />
                </button>
                <div
                  role="tooltip"
                  className="pointer-events-none opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:translate-y-0 transition-all duration-150 absolute right-0 top-full mt-2 w-72 p-3.5 rounded-xl bg-[#13161D] border border-white/[0.12] shadow-xl z-30"
                >
                  <div className="text-[12px] font-semibold text-[#E8ECF2]">
                    开启「Drop 前半拍留白（Pre-Drop Silence）」
                  </div>
                  <p className="text-[12px] text-[#9AA3B2] mt-1 leading-relaxed">
                    在副歌引爆前瞬间切断所有鼓点和噪声半拍，制造极强屏息反差感（强烈推荐开启）。
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Style Prompt Box */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-[#E8ECF2]">
                英文风格提示词（Style Prompt）
              </span>
              <button
                type="button"
                onClick={() => void handleCopy(stylePrompt, 'style')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-[12px] font-medium cursor-pointer ${
                  copiedTarget === 'style' ? 'btn-studio-active' : 'btn-studio'
                }`}
              >
                {copiedTarget === 'style' ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>已复制</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>一键复制</span>
                  </>
                )}
              </button>
            </div>
            <div className="p-4 rounded-xl bg-[#0F1115] border border-white/[0.08] text-[12px] font-mono text-[#E8ECF2]/90 leading-relaxed select-all">
              {stylePrompt}
            </div>
          </div>

          {/* Structure Tags Box */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-[#E8ECF2]">
                无歌词结构标签（Custom Structure）
              </span>
              <button
                type="button"
                onClick={() => void handleCopy(structureTags, 'structure')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-[12px] font-medium cursor-pointer ${
                  copiedTarget === 'structure' ? 'btn-studio-active' : 'btn-studio'
                }`}
              >
                {copiedTarget === 'structure' ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>已复制</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>一键复制</span>
                  </>
                )}
              </button>
            </div>
            <pre className="p-4 rounded-xl bg-[#0F1115] border border-white/[0.08] text-[12px] font-mono text-[#9AA3B2] leading-relaxed whitespace-pre-wrap select-all">
              {structureTags}
            </pre>
          </div>

          {/* Copy Both Unified Button */}
          <button
            type="button"
            onClick={() =>
              void handleCopy(
                `=== Style Prompt ===\n${stylePrompt}\n\n=== Instrumental Structure ===\n${structureTags}`,
                'all'
              )
            }
            className={`w-full py-3 px-4 rounded-xl text-[13px] font-medium flex items-center justify-center gap-2 cursor-pointer ${
              copiedTarget === 'all' ? 'btn-studio-active' : 'btn-studio'
            }`}
          >
            {copiedTarget === 'all' ? (
              <>
                <Check className="w-4 h-4" />
                <span>已复制全套风格词与结构标签</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>一键复制全套提示词与结构</span>
              </>
            )}
          </button>
        </div>
      </div>
    </section>
  );
};
