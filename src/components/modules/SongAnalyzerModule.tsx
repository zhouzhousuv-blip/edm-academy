import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileAudio,
  Link2,
  Loader2,
  Mic,
  MonitorSpeaker,
  Pause,
  Play,
  Square,
  UploadCloud,
  X,
} from 'lucide-react';
import { audioEngine } from '../../audio/audioEngine';
import {
  detectUnsupportedPlatform,
  fetchDirectAudioUrlAsFile,
  getSavedGeminiKey,
  parseYoutubeUrl,
  runGeminiAudioDeepAnalysis,
  runGeminiYoutubeAnalysis,
  saveGeminiKey,
} from '../../audio/geminiAnalyzer';
import { LiveAudioRecorder, RecordSourceMode } from '../../audio/liveRecorder';
import { synthesizeSampleEdmWavFile } from '../../audio/sampleTrackSynth';
import { analyzeAudioFile, formatTime } from '../../audio/songAnalyzer';
import {
  GeminiDeepAnalysis,
  GeminiYoutubeAnalysis,
  GenreId,
  PlaybackState,
  SongAnalysisReport,
  SongSegment,
  SongSegmentType,
} from '../../types/edm';
import { YoutubeReportPanel } from './YoutubeReportPanel';

type InputMode = 'file' | 'url' | 'record';

interface SongAnalyzerModuleProps {
  playback: PlaybackState;
  onSelectGenre: (id: GenreId) => void;
}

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
  const recorderRef = useRef<LiveAudioRecorder | null>(null);

  const [inputMode, setInputMode] = useState<InputMode>('file');

  // File / Local Analysis State
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isGeneratingSample, setIsGeneratingSample] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [report, setReport] = useState<SongAnalysisReport | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  // Media URL Mode State
  const [mediaUrl, setMediaUrl] = useState('');
  const [analyzedUrl, setAnalyzedUrl] = useState<string | null>(null);
  const [isParsingUrl, setIsParsingUrl] = useState(false);
  const [youtubeReport, setYoutubeReport] = useState<GeminiYoutubeAnalysis | null>(null);

  // Live Record Mode State
  const [isRecording, setIsRecording] = useState(false);
  const [recordMode, setRecordMode] = useState<RecordSourceMode>('tab');
  const [recordElapsedSec, setRecordElapsedSec] = useState(0);
  const [recordBars, setRecordBars] = useState<number[]>(() => new Array(20).fill(0.14));

  // Optional Gemini Deep Analysis Panel State
  const [aiPanelOpen, setAiPanelOpen] = useState(false);
  const [geminiKey, setGeminiKey] = useState<string>(() => getSavedGeminiKey());
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<GeminiDeepAnalysis | null>(null);
  const [copiedAiPrompt, setCopiedAiPrompt] = useState(false);

  const supportsTabCapture = useMemo(() => LiveAudioRecorder.supportsTabCapture(), []);
  const detectedYoutube = useMemo(() => parseYoutubeUrl(mediaUrl), [mediaUrl]);
  const unsupportedPlatform = useMemo(
    () => (detectedYoutube ? null : detectUnsupportedPlatform(mediaUrl)),
    [mediaUrl, detectedYoutube]
  );

  const isThisSongPlaying =
    playback.isPlaying && playback.sourceKind === 'analyzer';

  const currentSongTime =
    playback.sourceKind === 'analyzer' ? playback.currentTimeSec : 0;

  // Cleanup recorder if user navigates away
  useEffect(() => {
    return () => {
      recorderRef.current?.cleanup();
      recorderRef.current = null;
    };
  }, []);

  const handleClearAll = useCallback(() => {
    setSelectedFile(null);
    setReport(null);
    setYoutubeReport(null);
    setMediaUrl('');
    setAnalyzedUrl(null);
    setErrorMsg(null);
    setAiError(null);
    setAiResult(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    audioEngine.setAnalyzedSongBuffer(null, '', null);
  }, []);

  const handleAcceptFile = useCallback((file: File) => {
    setErrorMsg(null);
    setAiError(null);
    setAiResult(null);
    setYoutubeReport(null);
    const nameLower = file.name.toLowerCase();
    const validExt =
      nameLower.endsWith('.mp3') ||
      nameLower.endsWith('.wav') ||
      nameLower.endsWith('.m4a') ||
      nameLower.endsWith('.aac') ||
      nameLower.endsWith('.ogg') ||
      nameLower.endsWith('.webm') ||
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
    setYoutubeReport(null);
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

  // Handle Media URL Submission (YouTube via Gemini or Direct Audio URL via fetch)
  const handleAnalyzeMediaUrl = async () => {
    const trimmed = mediaUrl.trim();
    if (!trimmed) {
      setErrorMsg('请先粘贴一个 YouTube 链接或公开的音频文件直链。');
      return;
    }
    setErrorMsg(null);
    setAiError(null);

    if (unsupportedPlatform) {
      setErrorMsg(
        `检测到「${unsupportedPlatform}」分享链接：因浏览器跨域保护与平台防盗链限制，纯前端静态网页无法直接抓取音频流。请点击下方「切到边放边录」，播放该歌曲的同时录制 20–30 秒即可完整拆解！`
      );
      return;
    }

    setIsParsingUrl(true);
    try {
      if (detectedYoutube) {
        if (!geminiKey.trim()) {
          throw new Error('解析 YouTube 链接需要填入你的免费 Gemini API Key（仅存于本地浏览器）。');
        }
        saveGeminiKey(geminiKey);
        const ytRes = await runGeminiYoutubeAnalysis(trimmed, geminiKey);
        setReport(null);
        setYoutubeReport(ytRes);
        setAnalyzedUrl(trimmed);
      } else {
        const fetchedFile = await fetchDirectAudioUrlAsFile(trimmed);
        setSelectedFile(fetchedFile);
        await runAnalysis(fetchedFile);
        setAnalyzedUrl(trimmed);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '链接解析失败，请检查地址后重试。');
    } finally {
      setIsParsingUrl(false);
    }
  };

  // Handle Live Recording Start / Stop
  const handleStartRecording = async (mode: RecordSourceMode) => {
    setErrorMsg(null);
    setYoutubeReport(null);
    // Pause any playing academy audio so it doesn't bleed into the recording
    if (playback.isPlaying) {
      audioEngine.pauseCurrentToneSession();
    }

    const recorder = new LiveAudioRecorder();
    recorderRef.current = recorder;
    setRecordMode(mode);
    setRecordElapsedSec(0);
    setRecordBars(new Array(20).fill(0.14));

    try {
      await recorder.start(
        mode,
        {
          onLevel: (bars, elapsed) => {
            setRecordBars(bars);
            setRecordElapsedSec(elapsed);
          },
          onAutoStop: (recordedFile) => {
            setIsRecording(false);
            recorderRef.current = null;
            setSelectedFile(recordedFile);
            void runAnalysis(recordedFile);
          },
        },
        45
      );
      setIsRecording(true);
    } catch (err) {
      recorder.cleanup();
      recorderRef.current = null;
      setIsRecording(false);
      setErrorMsg(err instanceof Error ? err.message : '无法启动录音，请检查浏览器权限。');
    }
  };

  const handleStopRecordingAndAnalyze = async () => {
    const rec = recorderRef.current;
    if (!rec) return;
    setIsRecording(false);
    const file = await rec.stop();
    recorderRef.current = null;
    if (!file) {
      setErrorMsg('录制的音频过短或为空，请确保声音正在播放并至少录制 5 秒以上。');
      return;
    }
    setSelectedFile(file);
    await runAnalysis(file);
  };

  // Spacebar shortcut for play/pause when a local report is loaded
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

    report.segments.forEach((seg) => {
      const x1 = (seg.startSec / report.durationSec) * width;
      const x2 = (seg.endSec / report.durationSec) * width;
      ctx.fillStyle = SEGMENT_STYLES[seg.type].bg;
      ctx.globalAlpha = 0.35;
      ctx.fillRect(x1, 0, Math.max(1, x2 - x1), height);
    });
    ctx.globalAlpha = 1;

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

  const handleCopyPrompt = async (
    text: string,
    target: 'local' | 'ai'
  ) => {
    try {
      await navigator.clipboard.writeText(text);
      if (target === 'ai') {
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
      setAiError('请先上传或录制一段音频再启动 AI 深度听歌。');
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

  const modeIndex = inputMode === 'file' ? 0 : inputMode === 'url' ? 1 : 2;

  return (
    <section className="space-y-8">
      {/* Header + 3-Mode Segmented Control */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#E8ECF2]">
            歌曲智能分析仪
          </h1>
          <p className="text-[14px] text-[#9AA3B2] mt-2 max-w-2xl leading-relaxed">
            支持本地上传、粘贴 YouTube / 音频直链，或直接边放边录 20–30 秒，
            一键看透高燃电音的波形起伏、BPM 速度、三频比例与 Drop 结构。
          </p>
        </div>

        {/* 3-Mode Segmented Control */}
        <div
          role="tablist"
          aria-label="歌曲输入方式切换"
          className="relative inline-grid grid-cols-3 p-1 rounded-xl bg-[#13161D] border border-white/[0.08] shrink-0 self-start"
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(33.333%-2.67px)] rounded-lg bg-[#10B981] transition-transform duration-200 ease-[cubic-bezier(0.2,0,0,1)]"
            style={{ transform: `translateX(${modeIndex * 100}%)` }}
          />
          {(
            [
              { id: 'file', label: '上传文件' },
              { id: 'url', label: '媒体链接' },
              { id: 'record', label: '边放边录' },
            ] as const
          ).map((tab) => {
            const active = inputMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setInputMode(tab.id);
                  setErrorMsg(null);
                }}
                className={`relative z-10 px-3.5 py-1.5 rounded-lg text-[12px] font-medium transition-colors duration-200 cursor-pointer whitespace-nowrap ${
                  active
                    ? 'text-[#0F1115] font-semibold'
                    : 'text-[#9AA3B2] hover:text-[#34D399]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Input Card Area (Switches cleanly between File / URL / Live Record) */}
      <div className="studio-card p-6 space-y-5">
        {/* === MODE 1: LOCAL FILE UPLOAD === */}
        {inputMode === 'file' && (
          <>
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

              {(() => {
                const isFileAnalyzed = Boolean(
                  !isAnalyzing &&
                    selectedFile &&
                    report &&
                    report.fileName === selectedFile.name &&
                    report.fileSizeBytes === selectedFile.size
                );
                if (isFileAnalyzed) {
                  return (
                    <button
                      type="button"
                      onClick={handleClearAll}
                      className="btn-studio-danger inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl text-[13px] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                      <span>清除分析结果</span>
                    </button>
                  );
                }
                return (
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
                );
              })()}
            </div>
          </>
        )}

        {/* === MODE 2: MEDIA LINK === */}
        {inputMode === 'url' && (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="text-[14px] font-semibold text-[#E8ECF2]">
                粘贴 YouTube 公开链接 或 音频文件直链（.mp3 / .wav / .m4a）
              </div>
              <p className="text-[12px] text-[#9AA3B2] leading-relaxed">
                YouTube 链接将通过 Gemini 多模态直接听歌拆解；音频直链将拉取到本地画出完整能量波形。
                网易云 / QQ 音乐 / B 站 / Spotify 链接受浏览器防盗链限制，请改用右侧「边放边录」。
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Link2 className="w-4 h-4 text-[#7C8596] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="url"
                  value={mediaUrl}
                  onChange={(e) => {
                    setMediaUrl(e.target.value);
                    setErrorMsg(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleAnalyzeMediaUrl();
                  }}
                  placeholder="例如：https://www.youtube.com/watch?v=... 或 https://.../track.mp3"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#0F1115] border border-white/[0.1] text-[13px] text-[#E8ECF2] placeholder:text-[#9AA3B2]/55 focus:outline-none focus:border-[#10B981]"
                />
              </div>

              {(() => {
                const isUrlAnalyzed = Boolean(
                  !isParsingUrl &&
                    !isAnalyzing &&
                    analyzedUrl &&
                    analyzedUrl === mediaUrl.trim() &&
                    (youtubeReport || report)
                );
                if (isUrlAnalyzed) {
                  return (
                    <button
                      type="button"
                      onClick={handleClearAll}
                      className="btn-studio-danger px-6 py-2.5 rounded-xl text-[13px] cursor-pointer shrink-0 inline-flex items-center justify-center gap-1.5"
                    >
                      <X className="w-4 h-4" />
                      <span>清除链接分析</span>
                    </button>
                  );
                }
                return (
                  <button
                    type="button"
                    onClick={() => void handleAnalyzeMediaUrl()}
                    disabled={isParsingUrl || isAnalyzing || !mediaUrl.trim()}
                    className={`px-6 py-2.5 rounded-xl text-[13px] font-medium cursor-pointer shrink-0 inline-flex items-center justify-center gap-2 ${
                      mediaUrl.trim() && !isParsingUrl && !isAnalyzing
                        ? 'btn-studio-active'
                        : 'btn-studio'
                    }`}
                  >
                    {(isParsingUrl || isAnalyzing) && (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    )}
                    <span>
                      {isParsingUrl
                        ? detectedYoutube
                          ? 'Gemini 正在直听 YouTube...'
                          : '正在拉取音频流...'
                        : '开始解析链接'}
                    </span>
                  </button>
                );
              })()}
            </div>

            {/* Contextual hint when YouTube URL detected */}
            {detectedYoutube && (
              <div className="p-3.5 rounded-xl bg-[#12151C] border border-white/[0.08] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                  <span className="text-[#34D399] font-medium">
                    已识别 YouTube 公开链接 · 将调用 Gemini 免费多模态模型直接听歌
                  </span>
                  <span className="text-[#9AA3B2]">
                    {geminiKey.trim() ? '已读取本地保存的 Gemini Key' : '请先填入免费 Gemini Key'}
                  </span>
                </div>
                {!geminiKey.trim() && (
                  <input
                    type="password"
                    value={geminiKey}
                    onChange={(e) => {
                      setGeminiKey(e.target.value);
                      saveGeminiKey(e.target.value);
                    }}
                    placeholder="粘贴你的免费 Gemini API Key（仅存本地浏览器，填一次永久记住）"
                    className="w-full px-3.5 py-2 rounded-xl bg-[#0F1115] border border-white/[0.1] text-[12px] text-[#E8ECF2] placeholder:text-[#9AA3B2]/55 focus:outline-none focus:border-[#10B981]"
                  />
                )}
              </div>
            )}

            {/* Friendly shortcut when user pastes NetEase/QQ/Bilibili/Spotify link */}
            {unsupportedPlatform && (
              <div className="p-4 rounded-xl bg-[#12151C] border border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-[12px] text-[#9AA3B2] leading-relaxed">
                  检测到 <strong className="text-[#E8ECF2]">{unsupportedPlatform}</strong> 链接：
                  浏览器跨域与防盗链会拦截纯静态网页直接下载音频流。直接用「边放边录」抓 20 秒声音，照样能出完整波形和 BPM！
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setInputMode('record');
                    setErrorMsg(null);
                  }}
                  className="btn-studio shrink-0 px-4 py-2 rounded-xl text-[12px] font-medium cursor-pointer"
                >
                  切到「边放边录」
                </button>
              </div>
            )}
          </div>
        )}

        {/* === MODE 3: LIVE RECORD (TAB AUDIO CAPTURE OR MIC) === */}
        {inputMode === 'record' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-[14px] font-semibold text-[#E8ECF2]">
                  无需下载文件，边放边录 20–30 秒即可完整拆解
                </div>
                <p className="text-[12px] text-[#9AA3B2] mt-1 leading-relaxed">
                  通吃网易云 / QQ 音乐 / B 站 / Apple Music / Spotify！建议从「蓄力段」开始录到「副歌 Drop」约 20 秒，停录立刻出完整波形、实测 BPM 与三频报告。
                </p>
              </div>
              {!isRecording && !isAnalyzing && report && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="btn-studio-danger shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[12px] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>清除录制分析</span>
                </button>
              )}
            </div>

            {!isRecording ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Option A: Desktop Tab High-Def Digital Capture */}
                <button
                  type="button"
                  disabled={!supportsTabCapture || isAnalyzing}
                  onClick={() => void handleStartRecording('tab')}
                  className="btn-studio p-5 rounded-2xl text-left flex flex-col justify-between gap-3 cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <MonitorSpeaker className="w-5 h-5" />
                    <span className="px-2 py-0.5 rounded-full text-[10px] bg-[#13161D] text-[#9AA3B2]">
                      {supportsTabCapture ? '电脑推荐 · 无杂音' : '仅桌面浏览器支持'}
                    </span>
                  </div>
                  <div>
                    <div className="text-[14px] font-semibold">抓取网页标签页声音</div>
                    <p className="text-[12px] text-[#9AA3B2] mt-1 leading-snug">
                      纯数字内录 B 站 / 网易云网页版 / QQ 音乐网页版（弹窗中务必勾选「同时共享标签页音频」）。
                    </p>
                  </div>
                </button>

                {/* Option B: Mic Capture (Mobile & Desktop) */}
                <button
                  type="button"
                  disabled={isAnalyzing}
                  onClick={() => void handleStartRecording('mic')}
                  className="btn-studio p-5 rounded-2xl text-left flex flex-col justify-between gap-3 cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <Mic className="w-5 h-5" />
                    <span className="px-2 py-0.5 rounded-full text-[10px] bg-[#13161D] text-[#9AA3B2]">
                      手机 / 电脑通用
                    </span>
                  </div>
                  <div>
                    <div className="text-[14px] font-semibold">麦克风实时收音录制</div>
                    <p className="text-[12px] text-[#9AA3B2] mt-1 leading-snug">
                      已关闭语音降噪以保留电音低频与合成器细节，对着音箱或外放手机录 20 秒即可。
                    </p>
                  </div>
                </button>
              </div>
            ) : (
              /* Active Live Recording Panel */
              <div className="p-5 rounded-2xl bg-[#11141B] border border-[#10B981]/45 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#10B981] playing-pulse" />
                    <span className="text-[14px] font-semibold text-[#E8ECF2]">
                      正在{recordMode === 'tab' ? '高清内录网页音频' : '麦克风实时收音'}...
                    </span>
                  </div>
                  <span className="text-[14px] font-semibold text-[#34D399] tabular-nums">
                    {formatTime(recordElapsedSec)} / 0:45
                  </span>
                </div>

                {/* Live 20-bar Bouncing Recording Visualizer */}
                <div className="h-16 px-3 py-2 rounded-xl bg-[#0F1115] border border-white/[0.06] flex items-center gap-1">
                  {recordBars.map((val, i) => (
                    <span
                      key={i}
                      className="flex-1 rounded-full transition-[height] duration-75"
                      style={{
                        height: `${Math.max(12, Math.round(val * 100))}%`,
                        backgroundColor: val > 0.65 ? '#34D399' : '#10B981',
                        opacity: 0.55 + val * 0.45,
                      }}
                    />
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-[12px] text-[#9AA3B2]">
                    {recordElapsedSec < 10
                      ? '建议至少录满 15–25 秒（包含蓄力与副歌 Drop 效果最佳）'
                      : '时长已足够，随时可以点击停止并立刻拆解！'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleStopRecordingAndAnalyze()}
                    className="btn-studio-active inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-[13px] cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>停止录制并立刻拆解</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Decoding Progress / Error Banner */}
        {(isAnalyzing || isParsingUrl) && (
          <div className="p-4 rounded-xl bg-[#20242E] border border-white/[0.08] flex items-center gap-3 text-[13px] text-[#E8ECF2]">
            <Loader2 className="w-4 h-4 animate-spin shrink-0 text-[#9AA3B2]" />
            <span>
              {isParsingUrl && detectedYoutube
                ? 'Gemini 多模态模型正在完整聆听该 YouTube 视频的编曲、BPM、调式与段落结构，通常需要 10–25 秒...'
                : '正在通过浏览器原生 Web Audio API 提取能量波形、测算 BPM 节拍周期与低/中/高频谱分布，请稍候...'}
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

      {/* === INTERACTIVE YOUTUBE BREAKDOWN REPORT === */}
      {youtubeReport && <YoutubeReportPanel report={youtubeReport} />}

      {/* === LOCAL WEB AUDIO ANALYSIS REPORT (Uploaded File / Direct Audio URL / Live Recording) === */}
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
                  点击波形任意位置即可跳转播放，或直接点击段落按钮空降到高潮 Drop。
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

            {/* Clickable Proportional Section Strip Above Waveform (Desktop/Tablet) */}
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

          {/* 2. Core Metrics Dashboard */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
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

            <div className="p-4 rounded-xl bg-[#0F1115] border border-white/[0.08] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-semibold text-[#E8ECF2]">
                  可直接复制到 Suno 的相似风格提示词草稿
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyPrompt(report.sunoPromptDraft, 'local')}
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

      {/* 4. Optional Collapsible Enhancement Panel: Gemini AI Deep Listening for Uploaded / Recorded Audio */}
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
              对已上传或刚才录制的音频进行深度听辨：补充精准大小调、人声/歌词判断、乐器清单与复刻提示词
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
                          className="px-2 py-0.5 rounded-full text-[11px] bg-[#20242E] text-[#E8ECF2]/85"
                        >
                          {inst}
                        </span>
                      ))}
                    </div>
                  </div>
                  {aiResult.vocalSummary && (
                    <div className="md:col-span-2 p-3.5 rounded-xl bg-[#171A21] border border-white/[0.06]">
                      <div className="text-[11px] text-[#9AA3B2]">人声与歌词情况</div>
                      <div className="text-[13px] text-[#E8ECF2]/90 mt-1">
                        {aiResult.vocalSummary}
                      </div>
                    </div>
                  )}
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
                      onClick={() => void handleCopyPrompt(aiResult.sunoReplicationPrompt, 'ai')}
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
