import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileAudio,
  Loader2,
  Pause,
  Play,
  UploadCloud,
} from 'lucide-react';
import { audioEngine } from '../../audio/audioEngine';
import {
  getSavedGeminiKey,
  runGeminiAudioDeepAnalysis,
  saveGeminiKey,
} from '../../audio/geminiAnalyzer';
import { synthesizeSampleEdmWavFile } from '../../audio/sampleTrackSynth';
import { analyzeAudioFile, formatTime } from '../../audio/songAnalyzer';
import {
  GeminiDeepAnalysis,
  GenreId,
  PlaybackState,
  SongAnalysisReport,
  SongSegment,
  SongSegmentType,
} from '../../types/edm';

interface SongAnalyzerModuleProps {
  playback: PlaybackState;
  onSelectGenre: (id: GenreId) => void;
}

// Cohesive slate-to-emerald visual scale for waveform segments
const SEGMENT_STYLES: Record<
  SongSegmentType,
  { stroke: string; bg: string; badge: string; short: string }
> = {
  'intro-breakdown': {
    stroke: '#64748B',
    bg: 'rgba(100, 116, 139, 0.14)',
    badge: '前奏/间奏',
    short: 'Intro/Break',
  },
  buildup: {
    stroke: '#6EE7B7',
    bg: 'rgba(110, 231, 183, 0.14)',
    badge: '蓄力 Build-up',
    short: 'Build-up',
  },
  drop: {
    stroke: '#10B981',
    bg: 'rgba(16, 185, 129, 0.2)',
    badge: '高潮 Drop',
    short: 'Drop',
  },
};

export const SongAnalyzerModule: React.FC<SongAnalyzerModuleProps> = ({
  playback,
  onSelectGenre,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isGeneratingSample, setIsGeneratingSample] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [report, setReport] = useState<SongAnalysisReport | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  // Optional Gemini Deep Analysis Panel State
  const [aiPanelOpen, setAiPanelOpen] = useState(false);
  const [geminiKey, setGeminiKey] = useState<string>(() => getSavedGeminiKey());
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<GeminiDeepAnalysis | null>(null);
  const [copiedAiPrompt, setCopiedAiPrompt] = useState(false);

  const isThisSongPlaying =
    playback.isPlaying && playback.sourceKind === 'analyzer';

  const currentSongTime =
    playback.sourceKind === 'analyzer' ? playback.currentTimeSec : 0;

  const handleAcceptFile = useCallback((file: File) => {
    setErrorMsg(null);
    setAiError(null);
    setAiResult(null);
    const nameLower = file.name.toLowerCase();
    const validExt =
      nameLower.endsWith('.mp3') ||
      nameLower.endsWith('.wav') ||
      nameLower.endsWith('.m4a') ||
      nameLower.endsWith('.aac') ||
      nameLower.endsWith('.ogg') ||
      file.type.startsWith('audio/');
    if (!validExt) {
      setErrorMsg('暂不支持该文件格式，请上传 MP3、WAV 或 M4A 格式的本地音频文件。');
      return;
    }
    setSelectedFile(file);
  }, []);

  const runAnalysis = useCallback(async (fileToAnalyze: File) => {
    setErrorMsg(null);
    setAiResult(null);
    setAiError(null);
    setIsAnalyzing(true);
    try {
      const { buffer, report: result } = await analyzeAudioFile(fileToAnalyze);
      const inferred: Array<'kick-sub' | 'supersaw-synth' | 'reverb-piano' | 'pluck-synth'> = [];
      if (result.frequencyBands.low >= 28) inferred.push('kick-sub');
      if (result.matchedGenreIds.includes('tropical-sun')) {
        inferred.push('pluck-synth');
      } else {
        inferred.push('supersaw-synth');
      }
      if (result.frequencyBands.mid >= 32) inferred.push('reverb-piano');
      audioEngine.setAnalyzedSongBuffer(
        buffer,
        result.fileName,
        result.bpm,
        inferred.length > 0 ? inferred : ['kick-sub', 'supersaw-synth']
      );
      setReport(result);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : '音频解码失败，请确认文件未损坏且为常见 MP3 / WAV / M4A 格式。';
      setErrorMsg(`解码或分析失败：${msg}`);
    } finally {
      setIsAnalyzing(false);
    }
  }, []);

  const handleLoadBuiltInSample = async () => {
    setErrorMsg(null);
    setIsGeneratingSample(true);
    try {
      const sampleFile = await synthesizeSampleEdmWavFile();
      setSelectedFile(sampleFile);
      await runAnalysis(sampleFile);
    } catch {
      setErrorMsg('内置示例音频生成失败，请重试或直接上传本地歌曲。');
    } finally {
      setIsGeneratingSample(false);
    }
  };

  // Spacebar shortcut for play/pause when a report is loaded
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || !report) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      if (playback.sourceKind === 'analyzer') {
        audioEngine.togglePlayPause();
      } else {
        void audioEngine.playAnalyzedSong(0, report.bpm);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [report, playback.sourceKind]);

  // High-DPI Interactive Waveform Canvas Rendering
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !report) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(300, Math.floor(rect.width));
    const height = Math.max(140, Math.floor(rect.height));

    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    ctx.fillStyle = '#11141B';
    ctx.fillRect(0, 0, width, height);

    const midY = height / 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(width, midY);
    ctx.stroke();

    // Segment background tints
    report.segments.forEach((seg) => {
      const x1 = (seg.startSec / report.durationSec) * width;
      const x2 = (seg.endSec / report.durationSec) * width;
      ctx.fillStyle = SEGMENT_STYLES[seg.type].bg;
      ctx.globalAlpha = 0.35;
      ctx.fillRect(x1, 0, Math.max(1, x2 - x1), height);
    });
    ctx.globalAlpha = 1;

    // Mirrored waveform bars
    const peaks = report.peaks;
    const barCount = peaks.length;
    const barStep = width / barCount;
    const barWidth = Math.max(1.2, barStep * 0.68);
    const playRatio =
      report.durationSec > 0 ? currentSongTime / report.durationSec : 0;

    for (let i = 0; i < barCount; i++) {
      const ratio = i / barCount;
      const timeAtBin = ratio * report.durationSec;
      const seg =
        report.segments.find(
          (s) => timeAtBin >= s.startSec && timeAtBin <= s.endSec
        ) || report.segments[0];
      const segColor = seg ? SEGMENT_STYLES[seg.type].stroke : '#10B981';

      const amp = Math.max(0.04, peaks[i]);
      const halfH = amp * (height * 0.43);
      const x = i * barStep;

      const isPlayed = ratio <= playRatio && playback.sourceKind === 'analyzer';
      ctx.fillStyle = segColor;
      ctx.globalAlpha = isPlayed ? 0.98 : 0.48;
      ctx.fillRect(x, midY - halfH, barWidth, halfH * 2);
    }

    // Playhead Needle
    if (playback.sourceKind === 'analyzer') {
      const px = Math.max(0, Math.min(width, playRatio * width));
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#E8ECF2';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, height);
      ctx.stroke();

      ctx.fillStyle = '#E8ECF2';
      ctx.beginPath();
      ctx.arc(px, 6, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }, [report, currentSongTime, playback.sourceKind]);

  const handleWaveformClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!report || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetSec = ratio * report.durationSec;
    void audioEngine.playAnalyzedSong(targetSec, report.bpm);
  };

  const handleJumpSegment = (seg: SongSegment) => {
    if (!report) return;
    void audioEngine.playAnalyzedSong(seg.startSec, report.bpm);
  };

  const handleCopyPrompt = async (text: string, isAi = false) => {
    try {
      await navigator.clipboard.writeText(text);
      if (isAi) {
        setCopiedAiPrompt(true);
        setTimeout(() => setCopiedAiPrompt(false), 1800);
      } else {
        setCopiedPrompt(true);
        setTimeout(() => setCopiedPrompt(false), 1800);
      }
    } catch {
      // ignore
    }
  };

  const handleRunGemini = async () => {
    if (!selectedFile) {
      setAiError('请先上传一首音频文件再启动 AI 深度听歌。');
      return;
    }
    saveGeminiKey(geminiKey);
    setAiError(null);
    setIsAiLoading(true);
    try {
      const res = await runGeminiAudioDeepAnalysis(selectedFile, geminiKey);
      setAiResult(res);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI 深度听歌分析失败，请重试。');
    } finally {
      setIsAiLoading(false);
    }
  };

  return (
    <section className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#E8ECF2]">
          上传歌曲智能分析仪
        </h1>
        <p className="text-[14px] text-[#9AA3B2] mt-2 max-w-2xl leading-relaxed">
          把你最喜欢的电音拖进来！自动画出能量波形、识别前奏 / 蓄力 / Drop 高潮区、
          实测 BPM 与三频占比，并翻译成零基础也能一眼看懂的「听歌诊断报告」。
        </p>
      </div>

      {/* Upload Dropzone Card */}
      <div className="studio-card p-6 space-y-5">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const dropped = e.dataTransfer.files?.[0];
            if (dropped) handleAcceptFile(dropped);
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`rounded-2xl border-2 border-dashed p-8 text-center theme-transition cursor-pointer ${
            isDragging
              ? 'bg-[#20242E] border-[#10B981]'
              : 'bg-[#12151C] hover:bg-[#191D26] hover:border-[#10B981]/50'
          }`}
          style={{
            borderColor: isDragging
              ? '#10B981'
              : selectedFile
                ? 'rgba(16, 185, 129, 0.4)'
                : 'rgba(255, 255, 255, 0.14)',
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".mp3,.wav,.m4a,audio/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleAcceptFile(f);
            }}
          />

          <div className="w-12 h-12 mx-auto rounded-2xl flex items-center justify-center mb-4 bg-[#20242E] border border-white/[0.06] text-[#9AA3B2]">
            {selectedFile ? (
              <FileAudio className="w-6 h-6" />
            ) : (
              <UploadCloud className="w-6 h-6" />
            )}
          </div>

          {selectedFile ? (
            <div className="space-y-1">
              <div className="text-[16px] font-semibold text-[#E8ECF2]">
                已选择：{selectedFile.name}
              </div>
              <div className="text-[12px] text-[#9AA3B2] tabular-nums">
                文件大小：{(selectedFile.size / (1024 * 1024)).toFixed(2)} MB · 点击此处可更换文件
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="text-[16px] font-semibold text-[#E8ECF2]">
                拖拽本地歌曲到这里，或点击选择音频文件
              </div>
              <div className="text-[13px] text-[#9AA3B2]">
                支持 MP3 / WAV / M4A 本地离线解析 · 解码完成后可按键盘{' '}
                <kbd className="px-1.5 py-0.5 rounded bg-[#20242E] text-[#E8ECF2] text-[11px] border border-white/10">
                  Space 空格键
                </kbd>{' '}
                快捷播放/暂停
              </div>
            </div>
          )}
        </div>

        {/* Unified Action Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => void handleLoadBuiltInSample()}
            disabled={isAnalyzing || isGeneratingSample}
            className="btn-studio inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-[13px] font-medium cursor-pointer"
          >
            {isGeneratingSample && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>没有现成音频？一键生成 128 BPM 电音示例试测</span>
          </button>

          <button
            type="button"
            onClick={() => selectedFile && void runAnalysis(selectedFile)}
            disabled={!selectedFile || isAnalyzing}
            className={`inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-[13px] font-medium cursor-pointer ${
              selectedFile && !isAnalyzing ? 'btn-studio-active' : 'btn-studio'
            }`}
          >
            {isAnalyzing && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{isAnalyzing ? '正在离线解码与 FFT 频谱分析...' : '开始拆解'}</span>
          </button>
        </div>

        {/* Decoding Progress / Error Banner */}
        {isAnalyzing && (
          <div className="p-4 rounded-xl bg-[#20242E] border border-white/[0.08] flex items-center gap-3 text-[13px] text-[#E8ECF2]">
            <Loader2 className="w-4 h-4 animate-spin shrink-0 text-[#9AA3B2]" />
            <span>
              正在通过浏览器原生 Web Audio API 提取能量波形、测算 BPM 节拍周期与低/中/高频谱分布，请稍候...
            </span>
          </div>
        )}

        {errorMsg && (
          <div className="p-4 rounded-xl bg-[#201A1C] border border-white/[0.12] flex items-start gap-3 text-[13px] text-[#FCA5A5]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#9AA3B2]" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* Analysis Report Output */}
      {report && (
        <div className="space-y-6">
          {/* 1. Interactive Energy Waveform + Clickable Section Badges */}
          <div className="studio-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#E8ECF2] flex items-center gap-2">
                  <span>可交互能量波形图</span>
                  <span className="text-[12px] font-normal text-[#9AA3B2] tabular-nums">
                    ({formatTime(currentSongTime)} / {formatTime(report.durationSec)})
                  </span>
                </h2>
                <p className="text-[12px] text-[#9AA3B2] mt-0.5">
                  点击波形任意位置即可跳转播放，或直接点击上方段落区间空降到高潮 Drop。
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (playback.sourceKind === 'analyzer') {
                    audioEngine.togglePlayPause();
                  } else {
                    void audioEngine.playAnalyzedSong(0, report.bpm);
                  }
                }}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-medium cursor-pointer ${
                  isThisSongPlaying ? 'btn-studio-active' : 'btn-studio'
                }`}
              >
                {isThisSongPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5 fill-current" />
                    <span>暂停（空格）</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>播放全曲（空格）</span>
                  </>
                )}
              </button>
            </div>

            {/* Segment Legend */}
            <div className="flex flex-wrap items-center gap-4 text-[12px] text-[#9AA3B2]">
              {(['intro-breakdown', 'buildup', 'drop'] as SongSegmentType[]).map((type) => (
                <div key={type} className="flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-sm"
                    style={{ backgroundColor: SEGMENT_STYLES[type].stroke }}
                  />
                  <span>{SEGMENT_STYLES[type].badge}</span>
                </div>
              ))}
            </div>

            {/* Clickable Proportional Section Strip Above Waveform (Desktop/Tablet; mobile uses clean wrap chips below) */}
            <div className="hidden sm:flex w-full gap-1 overflow-hidden">
              {report.segments.map((seg) => {
                const widthPct =
                  ((seg.endSec - seg.startSec) / Math.max(0.1, report.durationSec)) * 100;
                const styleInfo = SEGMENT_STYLES[seg.type];
                const isActiveSeg =
                  playback.sourceKind === 'analyzer' &&
                  currentSongTime >= seg.startSec &&
                  currentSongTime <= seg.endSec;

                return (
                  <button
                    key={seg.id}
                    type="button"
                    onClick={() => handleJumpSegment(seg)}
                    style={{
                      width: `${Math.max(4, widthPct)}%`,
                      backgroundColor: isActiveSeg ? 'rgba(16, 185, 129, 0.22)' : styleInfo.bg,
                      borderColor: isActiveSeg ? '#10B981' : 'rgba(255,255,255,0.08)',
                    }}
                    className="px-2 py-1.5 rounded-lg border text-left truncate theme-transition cursor-pointer hover:border-[#10B981]/60"
                    title={`点击跳转试听：${seg.label} (${formatTime(seg.startSec)}–${formatTime(
                      seg.endSec
                    )})`}
                  >
                    <div
                      className="text-[11px] font-semibold truncate"
                      style={{ color: seg.type === 'intro-breakdown' ? '#CBD5E1' : styleInfo.stroke }}
                    >
                      {styleInfo.short}
                    </div>
                    <div className="text-[10px] text-[#9AA3B2] tabular-nums truncate">
                      {formatTime(seg.startSec)}–{formatTime(seg.endSec)}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Interactive High-DPI Waveform Canvas */}
            <div className="rounded-xl overflow-hidden border border-white/[0.08]">
              <canvas
                ref={canvasRef}
                onClick={handleWaveformClick}
                className="w-full h-40 sm:h-44 block cursor-pointer"
                aria-label="歌曲能量波形图，点击可跳转播放"
              />
            </div>

            {/* Quick Segment Jump Chips */}
            <div className="flex flex-wrap gap-2 pt-1">
              {report.segments.map((seg, i) => {
                const st = SEGMENT_STYLES[seg.type];
                return (
                  <button
                    key={seg.id}
                    type="button"
                    onClick={() => handleJumpSegment(seg)}
                    className="btn-studio px-3 py-1 rounded-xl text-[11px] cursor-pointer tabular-nums"
                  >
                    #{i + 1} {st.badge} · {formatTime(seg.startSec)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Core Metrics Dashboard (4 Clean Studio Cards) */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
            {/* BPM Card */}
            <div className="studio-card p-5 space-y-2.5">
              <div className="text-[12px] text-[#9AA3B2]">实测速度（BPM）</div>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-bold text-[#E8ECF2] tabular-nums">
                  {report.bpm}
                </span>
                <span className="text-[12px] text-[#9AA3B2]">拍/分钟</span>
              </div>
              <div className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#10B981]/14 text-[#34D399]">
                {report.bpmCategory}
              </div>
              <p className="text-[12px] text-[#9AA3B2] leading-snug">
                {report.bpmCategoryNote}
              </p>
            </div>

            {/* 3-Band FFT Energy Distribution */}
            <div className="studio-card p-5 space-y-3">
              <div className="text-[12px] text-[#9AA3B2]">三频能量分布（FFT）</div>
              <div className="space-y-2.5 pt-1">
                {[
                  {
                    label: '低频（底鼓/Sub）',
                    val: report.frequencyBands.low,
                    color: '#10B981',
                  },
                  {
                    label: '中频（钢琴/吉他/主音）',
                    val: report.frequencyBands.mid,
                    color: '#34D399',
                  },
                  {
                    label: '高频（白噪声/泛音亮度）',
                    val: report.frequencyBands.high,
                    color: '#64748B',
                  },
                ].map((band) => (
                  <div key={band.label} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#E8ECF2]/90">{band.label}</span>
                      <span className="font-semibold tabular-nums text-[#E8ECF2]">
                        {band.val}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#0F1115] overflow-hidden">
                      <div
                        className="h-full rounded-full theme-transition"
                        style={{ width: `${band.val}%`, backgroundColor: band.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Explosiveness & Contrast Score */}
            <div className="studio-card p-5 space-y-2.5">
              <div className="text-[12px] text-[#9AA3B2]">反差与爆发力评分</div>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-bold text-[#E8ECF2] tabular-nums">
                  {report.explosivenessScore}
                </span>
                <span className="text-[12px] text-[#9AA3B2] tabular-nums">/ 100</span>
              </div>
              <div className="h-2 rounded-full bg-[#0F1115] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#10B981]"
                  style={{ width: `${report.explosivenessScore}%` }}
                />
              </div>
              <div className="text-[12px] font-medium text-[#34D399]">
                {report.explosivenessLabel}
              </div>
              <p className="text-[11px] text-[#9AA3B2] tabular-nums">
                高潮 vs 安静区响度反差约 {report.dynamicContrastDb} dB
              </p>
            </div>

            {/* Sidechain / Groove Pump Index */}
            <div className="studio-card p-5 space-y-2.5">
              <div className="text-[12px] text-[#9AA3B2]">侧链 / 律动泵感指标</div>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-bold text-[#E8ECF2] tabular-nums">
                  {report.pumpScore}
                </span>
                <span className="text-[12px] text-[#9AA3B2] tabular-nums">/ 100</span>
              </div>
              <div className="h-2 rounded-full bg-[#0F1115] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#10B981]"
                  style={{ width: `${report.pumpScore}%` }}
                />
              </div>
              <p className="text-[12px] text-[#E8ECF2]/85 leading-snug">
                {report.pumpLabel}
              </p>
            </div>
          </div>

          {/* 3. Plain-Language Diagnosis Card + Suno Draft */}
          <div className="studio-card-high p-6 space-y-5">
            <div>
              <h2 className="text-lg font-bold text-[#E8ECF2]">
                白话知识点诊断报告
              </h2>
              <div className="flex flex-wrap items-center gap-2 mt-1.5">
                <span className="text-[12px] text-[#9AA3B2]">最接近学院流派：</span>
                {report.matchedGenreIds.map((gid, idx) => (
                  <button
                    key={gid}
                    type="button"
                    onClick={() => onSelectGenre(gid)}
                    className="btn-studio px-2.5 py-0.5 rounded-xl text-[12px] font-medium cursor-pointer"
                  >
                    {report.matchedGenreNames[idx]}
                  </button>
                ))}
              </div>
            </div>

            <p className="text-[14px] text-[#E8ECF2] leading-relaxed bg-[#13161D] p-4 rounded-xl border border-white/[0.06]">
              {report.diagnosisSummary}
            </p>

            <ul className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[13px] text-[#9AA3B2]">
              {report.diagnosisBullets.map((b, i) => (
                <li
                  key={i}
                  className="p-3 rounded-xl bg-[#171A21] border border-white/[0.05] leading-relaxed"
                >
                  {b}
                </li>
              ))}
            </ul>

            {/* One-Click Copy Suno Prompt Draft */}
            <div className="p-4 rounded-xl bg-[#0F1115] border border-white/[0.08] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-semibold text-[#E8ECF2]">
                  可直接复制到 Suno 的相似风格提示词草稿
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyPrompt(report.sunoPromptDraft, false)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] font-medium cursor-pointer ${
                    copiedPrompt ? 'btn-studio-active' : 'btn-studio'
                  }`}
                >
                  {copiedPrompt ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>已复制</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>一键复制提示词</span>
                    </>
                  )}
                </button>
              </div>
              <p className="text-[12px] font-mono text-[#9AA3B2] leading-relaxed select-all">
                {report.sunoPromptDraft}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 4. Optional Collapsible Enhancement Panel: Gemini AI Deep Listening */}
      <div className="studio-card overflow-hidden">
        <button
          type="button"
          onClick={() => setAiPanelOpen((v) => !v)}
          className="group w-full px-6 py-4 flex items-center justify-between text-left hover:bg-white/[0.02] theme-transition cursor-pointer"
        >
          <div>
            <div className="text-[14px] font-semibold text-[#E8ECF2]">
              可选增强：AI 深度听歌解析（Gemini 多模态直听）
            </div>
            <div className="text-[12px] text-[#9AA3B2] mt-0.5">
              不填 Key 纯本地分析已完整可用；自选填入 Gemini API Key 可补充精准大小调、乐器清单与复刻提示词
            </div>
          </div>
          {aiPanelOpen ? (
            <ChevronUp className="w-5 h-5 text-[#7C8596] group-hover:text-[#34D399] theme-transition shrink-0" />
          ) : (
            <ChevronDown className="w-5 h-5 text-[#7C8596] group-hover:text-[#34D399] theme-transition shrink-0" />
          )}
        </button>

        {aiPanelOpen && (
          <div className="px-6 pb-6 pt-2 border-t border-white/[0.06] space-y-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="password"
                value={geminiKey}
                onChange={(e) => {
                  setGeminiKey(e.target.value);
                  saveGeminiKey(e.target.value);
                }}
                placeholder="输入你的 Gemini API Key（仅保存在本地浏览器 localStorage，不上传第三方）"
                className="flex-1 px-4 py-2.5 rounded-xl bg-[#0F1115] border border-white/[0.1] text-[13px] text-[#E8ECF2] placeholder:text-[#9AA3B2]/60 focus:outline-none focus:border-[#10B981]"
              />
              <button
                type="button"
                onClick={() => void handleRunGemini()}
                disabled={isAiLoading || !selectedFile || !geminiKey.trim()}
                className="btn-studio px-5 py-2.5 rounded-xl text-[13px] font-medium cursor-pointer flex items-center justify-center gap-2 shrink-0"
              >
                {isAiLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isAiLoading ? 'Gemini 正在听歌...' : '启动 AI 深度听歌'}</span>
              </button>
            </div>

            {aiError && (
              <div className="p-3.5 rounded-xl bg-[#201A1C] border border-white/[0.12] text-[12px] text-[#FCA5A5]">
                {aiError}
              </div>
            )}

            {aiResult && (
              <div className="p-5 rounded-2xl bg-[#13161D] border border-white/[0.08] space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-3.5 rounded-xl bg-[#171A21] border border-white/[0.06]">
                    <div className="text-[11px] text-[#9AA3B2]">精准大调 / 小调判定</div>
                    <div className="text-[14px] font-semibold text-[#E8ECF2] mt-1">
                      {aiResult.keyAndMode}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#171A21] border border-white/[0.06]">
                    <div className="text-[11px] text-[#9AA3B2]">识别到的核心乐器与音色</div>
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {aiResult.detectedInstruments.map((inst) => (
                        <span
                          key={inst}
                          className="px-2 py-0.5 rounded-md text-[11px] bg-[#20242E] text-[#E8ECF2]"
                        >
                          {inst}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {aiResult.structureTimeline.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[12px] font-semibold text-[#E8ECF2]">
                      精细段落时间戳
                    </div>
                    <ul className="space-y-1 text-[12px] text-[#9AA3B2] tabular-nums">
                      {aiResult.structureTimeline.map((line, i) => (
                        <li key={i}>• {line}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <p className="text-[13px] text-[#E8ECF2]/90 leading-relaxed">
                  {aiResult.productionNotes}
                </p>

                <div className="p-3.5 rounded-xl bg-[#0F1115] border border-white/[0.08] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-semibold text-[#E8ECF2]">
                      Gemini 精修 Suno 复刻提示词
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyPrompt(aiResult.sunoReplicationPrompt, true)}
                      className={`text-[12px] font-medium px-3 py-1 rounded-xl cursor-pointer ${
                        copiedAiPrompt ? 'btn-studio-active' : 'btn-studio'
                      }`}
                    >
                      {copiedAiPrompt ? '已复制' : '复制'}
                    </button>
                  </div>
                  <p className="text-[12px] font-mono text-[#9AA3B2]">
                    {aiResult.sunoReplicationPrompt}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
