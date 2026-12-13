import React, { useState } from 'react';
import {
  AlertCircle,
  Layers,
  Loader2,
  MicOff,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  getStemPresetState,
  STEM_IDS,
  StemMixerState,
  StemPresetId,
} from '../../audio/stemMixerBus';
import { StemId, StemSeparationProgress } from '../../audio/stemSeparator';
import { VocalReducerSettings } from '../../audio/vocalReducer';
import { StemUnavailableReason } from '../../utils/deviceCapability';

interface VocalAndStemPanelProps {
  isMobile: boolean;
  canRunAiStems: boolean;
  probeDone: boolean;
  unavailableReason: StemUnavailableReason;
  trackChannels: number;
  vocalSettings: VocalReducerSettings;
  onChangeVocalSettings: (next: VocalReducerSettings) => void;
  // Desktop AI 4-stem separation props
  modelCached: boolean;
  stemProgress: StemSeparationProgress | null;
  stemError: string | null;
  stemsReady: boolean;
  stemMixer: StemMixerState;
  activePreset: StemPresetId | null;
  onStartStemSeparation: () => void;
  onCancelStemSeparation: () => void;
  onChangeStemMixer: (next: StemMixerState, preset: StemPresetId | null) => void;
  onReleaseStems: () => void;
}

const STEM_META: Record<StemId, { label: string; sub: string }> = {
  vocals: { label: '人声', sub: 'Vocals' },
  drums: { label: '鼓组', sub: 'Drums' },
  bass: { label: '贝斯', sub: 'Bass' },
  other: { label: '旋律乐器', sub: '钢琴 / 合成器等' },
};

const PRESETS: Array<{ id: StemPresetId; label: string }> = [
  { id: 'original', label: '原曲' },
  { id: 'instrumental', label: '一键纯伴奏' },
  { id: 'drums-bass', label: '纯鼓+贝斯' },
  { id: 'melodic', label: '纯旋律乐器' },
];

export const VocalAndStemPanel: React.FC<VocalAndStemPanelProps> = ({
  isMobile,
  canRunAiStems,
  probeDone,
  unavailableReason,
  trackChannels,
  vocalSettings,
  onChangeVocalSettings,
  modelCached,
  stemProgress,
  stemError,
  stemsReady,
  stemMixer,
  activePreset,
  onStartStemSeparation,
  onCancelStemSeparation,
  onChangeStemMixer,
  onReleaseStems,
}) => {
  // Only shown on desktop if AI download/separation fails mid-flight and user opts into real-time fallback
  const [manualFallbackMode, setManualFallbackMode] = useState(false);

  const isSeparating = Boolean(
    stemProgress &&
      (stemProgress.phase === 'checking-cache' ||
        stemProgress.phase === 'downloading' ||
        stemProgress.phase === 'initializing' ||
        stemProgress.phase === 'separating')
  );

  // Desktop single-track shows ONLY the clean AI 4-stem entry when hardware + network probe passed!
  const showAiPrimaryMode = !isMobile && canRunAiStems && !manualFallbackMode;
  const anySolo = STEM_IDS.some((id) => stemMixer[id].solo);

  const toggleMute = (id: StemId) => {
    const next: StemMixerState = {
      ...stemMixer,
      [id]: { ...stemMixer[id], muted: !stemMixer[id].muted },
    };
    onChangeStemMixer(next, null);
  };

  const toggleSolo = (id: StemId) => {
    const next: StemMixerState = {
      ...stemMixer,
      [id]: { ...stemMixer[id], solo: !stemMixer[id].solo },
    };
    onChangeStemMixer(next, null);
  };

  const setVolume = (id: StemId, pct: number) => {
    const next: StemMixerState = {
      ...stemMixer,
      [id]: { ...stemMixer[id], volume: Math.max(0, Math.min(1, pct / 100)) },
    };
    onChangeStemMixer(next, null);
  };

  const fallbackNote = isMobile
    ? '移动端启用护底鼓实时分频弱化；电脑端打开单曲模式可解锁 AI 完整四轨分离。'
    : unavailableReason === 'network-unreachable'
      ? '当前网络暂无法直连海外 AI 模型源，已自动切换为零延迟护底鼓实时弱化人声。'
      : unavailableReason === 'no-webgpu'
        ? '当前设备/浏览器暂不支持 WebGPU 硬件加速，已自动启用零延迟护底鼓实时弱化人声。'
        : '已启用零延迟护底鼓实时分频弱化人声。';

  return (
    <div className="pt-3 border-t border-white/[0.06] space-y-3">
      {/* === CASE 1: DESKTOP AI-READY SINGLE ENTRY (Clean, zero duplicate controls) === */}
      {!stemsReady && showAiPrimaryMode && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {!isSeparating ? (
              <button
                type="button"
                onClick={onStartStemSeparation}
                className="btn-studio inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[12px] font-medium cursor-pointer shrink-0"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>启动 AI 完全四轨分离</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onCancelStemSeparation}
                className="btn-studio inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12px] font-medium cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
                <span>取消分轨</span>
              </button>
            )}

            <p className="text-[11px] text-[#9AA3B2] leading-relaxed">
              {modelCached
                ? 'HTDemucs 四轨模型已缓存至本地，可直接秒加载；全程本地算力不上传音频。'
                : '首次需下载约 172MB 模型并本地缓存，全程本地算力不上传音频。'}
            </p>
          </div>

          {/* Live Download / Separation Progress Bar */}
          {isSeparating && stemProgress && (
            <div className="p-4 rounded-xl bg-[#12151C] border border-white/[0.08] space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-[12px]">
                <div className="flex items-center gap-2 text-[#E8ECF2] min-w-0">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#34D399] shrink-0" />
                  <span className="truncate">{stemProgress.message}</span>
                </div>
                <span className="text-[12px] font-semibold text-[#34D399] tabular-nums shrink-0">
                  {stemProgress.percent}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-[#0F1115] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#10B981] transition-[width] duration-200"
                  style={{ width: `${Math.max(4, stemProgress.percent)}%` }}
                />
              </div>
              {stemProgress.phase === 'downloading' &&
                typeof stemProgress.loadedMb === 'number' &&
                typeof stemProgress.totalMb === 'number' && (
                  <div className="text-[11px] text-[#9AA3B2] tabular-nums">
                    已下载 {stemProgress.loadedMb} MB / {stemProgress.totalMb} MB ·
                    下载完成后自动写入本地缓存
                  </div>
                )}
            </div>
          )}

          {/* Mid-flight Error Banner with Retry + Fallback to Real-Time Vocal Reducer */}
          {stemError && !isSeparating && (
            <div className="p-3.5 rounded-xl bg-[#201A1C] border border-white/[0.12] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[12px] text-[#FCA5A5]">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#FCA5A5]" />
                <span className="leading-relaxed">{stemError}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onStartStemSeparation}
                  className="btn-studio inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>重试</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setManualFallbackMode(true);
                    onChangeVocalSettings({ ...vocalSettings, enabled: true });
                  }}
                  className="btn-studio inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] cursor-pointer"
                >
                  <MicOff className="w-3.5 h-3.5" />
                  <span>改用实时弱化人声</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* === CASE 2: MOBILE / NO-WEBGPU / UNREACHABLE NETWORK (Clean Real-Time Vocal Reducer ONLY) === */}
      {!stemsReady && !showAiPrimaryMode && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                aria-pressed={vocalSettings.enabled}
                onClick={() =>
                  onChangeVocalSettings({
                    ...vocalSettings,
                    enabled: !vocalSettings.enabled,
                  })
                }
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-[12px] font-medium cursor-pointer shrink-0 ${
                  vocalSettings.enabled ? 'btn-studio-active' : 'btn-studio'
                }`}
              >
                <MicOff className="w-3.5 h-3.5" />
                <span>弱化人声</span>
              </button>

              <div className="flex items-center gap-2.5 min-w-[180px] flex-1 sm:flex-none">
                <span className="text-[11px] text-[#9AA3B2] whitespace-nowrap">强度</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={vocalSettings.strength}
                  onChange={(e) =>
                    onChangeVocalSettings({
                      enabled: true,
                      strength: Number(e.target.value),
                    })
                  }
                  aria-label="弱化人声强度"
                  className="studio-slider w-28 sm:w-32"
                />
                <span className="text-[11px] font-medium text-[#E8ECF2] tabular-nums w-8 text-right">
                  {vocalSettings.strength}%
                </span>
              </div>
            </div>

            {manualFallbackMode && canRunAiStems && (
              <button
                type="button"
                onClick={() => {
                  onChangeVocalSettings({ ...vocalSettings, enabled: false });
                  setManualFallbackMode(false);
                }}
                className="btn-studio inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-medium cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>切回 AI 四轨分离</span>
              </button>
            )}
          </div>

          {probeDone && (
            <p className="text-[11px] text-[#9AA3B2] leading-relaxed">{fallbackNote}</p>
          )}

          {trackChannels === 1 && vocalSettings.enabled && (
            <p className="text-[11px] text-[#F59E0B]/90 leading-relaxed">
              温和提示：当前音频为单声道（Mono），已自动仅对中频人声频段做护底鼓衰减；使用立体声原曲可获得更显著的人声消除效果。
            </p>
          )}
        </div>
      )}

      {/* === CASE 3: DESKTOP 4-STEM SYNCHRONIZED MIXER CONSOLE === */}
      {!isMobile && stemsReady && (
        <div className="p-4 sm:p-5 rounded-2xl bg-[#12151C] border border-[#10B981]/30 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[14px] font-semibold text-[#E8ECF2] flex items-center gap-2">
                <span>AI 四轨同步混音台</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-[#10B981]/14 text-[#34D399]">
                  已同步波形与段落跳转
                </span>
              </div>
              <p className="text-[11px] text-[#9AA3B2] mt-0.5">
                四条分轨共享同一时钟严格对齐，可一键切预设或单独静音（M）/ 独奏（S）精听配器。
              </p>
            </div>

            <button
              type="button"
              onClick={onReleaseStems}
              className="btn-studio inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-medium cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
              <span>关闭四轨（释放内存）</span>
            </button>
          </div>

          {/* 4 One-Click Presets */}
          <div className="flex flex-wrap items-center gap-2">
            {PRESETS.map((preset) => {
              const isActive = activePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onChangeStemMixer(getStemPresetState(preset.id), preset.id)}
                  className={`px-3.5 py-1.5 rounded-xl text-[12px] font-medium cursor-pointer ${
                    isActive ? 'btn-studio-active' : 'btn-studio'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {/* 4 Independent Channel Strips */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {STEM_IDS.map((id) => {
              const ch = stemMixer[id];
              const isAudible = !ch.muted && (!anySolo || ch.solo);
              const volPct = Math.round(ch.volume * 100);
              const meta = STEM_META[id];

              return (
                <div
                  key={id}
                  className="p-3.5 rounded-xl bg-[#171A21] border space-y-3 theme-transition"
                  style={{
                    borderColor: ch.solo
                      ? 'rgba(16, 185, 129, 0.55)'
                      : 'rgba(255, 255, 255, 0.06)',
                    opacity: isAudible ? 1 : 0.58,
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-[#E8ECF2] truncate">
                        {meta.label}
                      </div>
                      <div className="text-[11px] text-[#9AA3B2] truncate">{meta.sub}</div>
                    </div>

                    {/* Independent M / S buttons */}
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-pressed={ch.muted}
                        onClick={() => toggleMute(id)}
                        title={`静音 ${meta.label}`}
                        className={`w-7 h-7 rounded-lg text-[11px] font-bold flex items-center justify-center cursor-pointer ${
                          ch.muted ? 'btn-studio-danger' : 'btn-studio'
                        }`}
                      >
                        M
                      </button>
                      <button
                        type="button"
                        aria-pressed={ch.solo}
                        onClick={() => toggleSolo(id)}
                        title={`独奏 ${meta.label}`}
                        className={`w-7 h-7 rounded-lg text-[11px] font-bold flex items-center justify-center cursor-pointer ${
                          ch.solo ? 'btn-studio-active' : 'btn-studio'
                        }`}
                      >
                        S
                      </button>
                    </div>
                  </div>

                  {/* Volume Slider 0% - 100% */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-[#9AA3B2]">
                      <span className="inline-flex items-center gap-1">
                        {isAudible && volPct > 0 ? (
                          <Volume2 className="w-3 h-3" />
                        ) : (
                          <VolumeX className="w-3 h-3" />
                        )}
                        <span>音量</span>
                      </span>
                      <span className="tabular-nums font-medium text-[#E8ECF2]">{volPct}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={volPct}
                      onChange={(e) => setVolume(id, Number(e.target.value))}
                      aria-label={`${meta.label}音量`}
                      className="studio-slider w-full"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
