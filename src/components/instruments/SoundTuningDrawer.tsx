import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Pause, Play, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import {
  getInstrumentTuning,
  playInstrumentDemo,
  resetInstrumentTuning,
  updateInstrumentTuning,
} from '../../audio/instrumentDemos';
import { getInstrumentPlugin, INSTRUMENT_PLUGINS } from '../../audio/instrumentRegistry';
import { InstrumentTuningParams } from '../../audio/instruments/types';
import { InstrumentId, PlaybackState } from '../../types/edm';

interface SoundTuningDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  targetInstrumentId: InstrumentId;
  onSelectInstrument: (id: InstrumentId) => void;
  withDrums: boolean;
  playback: PlaybackState;
}

export const SoundTuningDrawer: React.FC<SoundTuningDrawerProps> = ({
  isOpen,
  onClose,
  targetInstrumentId,
  onSelectInstrument,
  withDrums,
  playback,
}) => {
  const plugin = useMemo(() => getInstrumentPlugin(targetInstrumentId), [targetInstrumentId]);
  const [params, setParams] = useState<InstrumentTuningParams>(() =>
    getInstrumentTuning(targetInstrumentId)
  );
  const [copied, setCopied] = useState(false);

  // Sync slider values whenever target instrument changes
  useEffect(() => {
    setParams(getInstrumentTuning(targetInstrumentId));
    setCopied(false);
  }, [targetInstrumentId]);

  const isPlayingTarget =
    playback.isPlaying &&
    playback.sourceKind === 'instrument' &&
    playback.sourceId === `${targetInstrumentId}:${withDrums ? 'drums' : 'solo'}`;

  const handleParamChange = <K extends keyof InstrumentTuningParams>(
    key: K,
    value: InstrumentTuningParams[K]
  ) => {
    const next: InstrumentTuningParams = {
      ...params,
      [key]: value,
    };
    setParams(next);
    updateInstrumentTuning(targetInstrumentId, next);
  };

  const handleReset = () => {
    const defaults = resetInstrumentTuning(targetInstrumentId);
    setParams(defaults);
  };

  const handleCopyJson = async () => {
    const payload = {
      instrumentId: plugin.id,
      name: plugin.meta.name,
      engineType: plugin.engineType,
      bpm: plugin.bpm,
      params: {
        cutoffHz: Math.round(params.cutoffHz),
        attackDecay: Number(params.attackDecay.toFixed(3)),
        reverbWet: Number(params.reverbWet.toFixed(2)),
        spread: Math.round(params.spread),
        sidechainDepth: Number(params.sidechainDepth.toFixed(2)),
      },
    };
    const jsonStr = JSON.stringify(payload, null, 2);
    try {
      await navigator.clipboard.writeText(jsonStr);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback textarea copy
      const ta = document.createElement('textarea');
      ta.value = jsonStr;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  if (!isOpen) return null;

  const isKickSub = targetInstrumentId === 'kick-sub';
  const isSynthBass = targetInstrumentId === 'synth-bass';
  const cutoffMin = isKickSub ? 90 : isSynthBass ? 160 : 300;
  const cutoffMax = isKickSub ? 1600 : isSynthBass ? 4800 : 12000;
  const cutoffStep = isKickSub ? 10 : isSynthBass ? 20 : 50;

  return (
    <aside
      aria-label="调音实验室抽屉"
      className="fixed bottom-[86px] right-4 sm:right-6 z-40 w-[calc(100vw-2rem)] sm:w-[400px] max-h-[calc(100vh-140px)] flex flex-col rounded-[18px] bg-[#171A21]/96 backdrop-blur-md border border-white/[0.1] shadow-2xl shadow-black/60"
    >
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-white/[0.06] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <SlidersHorizontal className="w-4 h-4 text-[#9AA3B2] shrink-0" />
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-[#E8ECF2] truncate">
              调音实验室 · 耳听微调
            </div>
            <div className="text-[11px] text-[#9AA3B2] truncate">
              拖动滑块实时听音色变化，满意可导出 JSON
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="btn-studio p-1.5 rounded-xl cursor-pointer shrink-0"
          aria-label="关闭调音实验室"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Target Instrument Selector + Quick Audition */}
      <div className="px-4 py-3 border-b border-white/[0.06] bg-[#13161D]/70 flex items-center gap-2">
        <select
          aria-label="选择微调乐器"
          value={targetInstrumentId}
          onChange={(e) => onSelectInstrument(e.target.value as InstrumentId)}
          className="flex-1 min-w-0 bg-[#20242E] text-[#E8ECF2] text-[12px] font-medium px-3 py-2 rounded-xl border border-white/[0.08] focus:outline-none focus:border-[#10B981]/60 cursor-pointer"
        >
          {INSTRUMENT_PLUGINS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.meta.name}（{p.engineType === 'sampler' ? '采样' : '合成'}）
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => void playInstrumentDemo(targetInstrumentId, withDrums)}
          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[12px] font-medium cursor-pointer shrink-0 ${
            isPlayingTarget ? 'btn-studio-active' : 'btn-studio'
          }`}
        >
          {isPlayingTarget ? (
            <>
              <Pause className="w-3.5 h-3.5 fill-current" />
              <span>暂停</span>
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>试听</span>
            </>
          )}
        </button>
      </div>

      {/* 5 Real-Time Tuning Sliders */}
      <div className="p-4 space-y-4 overflow-y-auto">
        {/* 1. Cutoff */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[12px]">
            <span className="font-medium text-[#E8ECF2]">滤波器明亮度（Cutoff）</span>
            <span className="tabular-nums text-[#34D399] font-medium">
              {Math.round(params.cutoffHz)} Hz
            </span>
          </div>
          <input
            type="range"
            min={cutoffMin}
            max={cutoffMax}
            step={cutoffStep}
            value={Math.max(cutoffMin, Math.min(cutoffMax, params.cutoffHz))}
            onChange={(e) => handleParamChange('cutoffHz', Number(e.target.value))}
            className="studio-slider w-full"
            aria-label="滤波器明亮度 Cutoff"
          />
          <div className="text-[11px] text-[#9AA3B2]">
            越低越温暖沉闷，越高泛音越清亮穿透
          </div>
        </div>

        {/* 2. Attack / Decay */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[12px]">
            <span className="font-medium text-[#E8ECF2]">
              {plugin.tuningLabels.attackDecayLabel}
            </span>
            <span className="tabular-nums text-[#34D399] font-medium">
              {params.attackDecay.toFixed(2)} s
            </span>
          </div>
          <input
            type="range"
            min={0.01}
            max={1.0}
            step={0.01}
            value={Math.max(0.01, Math.min(1.0, params.attackDecay))}
            onChange={(e) => handleParamChange('attackDecay', Number(e.target.value))}
            className="studio-slider w-full"
            aria-label="起音或衰减 Attack Decay"
          />
          <div className="text-[11px] text-[#9AA3B2]">
            {plugin.tuningLabels.attackDecayHint}
          </div>
        </div>

        {/* 3. Reverb Wet */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[12px]">
            <span className="font-medium text-[#E8ECF2]">混响空间感（Reverb Wet）</span>
            <span className="tabular-nums text-[#34D399] font-medium">
              {Math.round(params.reverbWet * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={0.85}
            step={0.01}
            value={Math.max(0, Math.min(0.85, params.reverbWet))}
            onChange={(e) => handleParamChange('reverbWet', Number(e.target.value))}
            className="studio-slider w-full"
            aria-label="混响空间感 Reverb Wet"
          />
          <div className="text-[11px] text-[#9AA3B2]">
            0% 贴耳干声，50% 以上像置身大教堂与音乐厅
          </div>
        </div>

        {/* 4. Detune / Spread */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[12px]">
            <span className="font-medium text-[#E8ECF2]">立体声厚度（Detune / Spread）</span>
            <span className="tabular-nums text-[#34D399] font-medium">
              {Math.round(params.spread)} ct
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={80}
            step={1}
            value={Math.max(0, Math.min(80, params.spread))}
            onChange={(e) => handleParamChange('spread', Number(e.target.value))}
            className="studio-slider w-full"
            aria-label="立体声厚度 Detune Spread"
          />
          <div className="text-[11px] text-[#9AA3B2]">
            {plugin.tuningLabels.spreadHint}
          </div>
        </div>

        {/* 5. Sidechain Depth */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[12px]">
            <span className="font-medium text-[#E8ECF2]">侧链呼吸深度（Sidechain Depth）</span>
            <span className="tabular-nums text-[#34D399] font-medium">
              {Math.round(params.sidechainDepth * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={0.9}
            step={0.01}
            value={Math.max(0, Math.min(0.9, params.sidechainDepth))}
            onChange={(e) => handleParamChange('sidechainDepth', Number(e.target.value))}
            className="studio-slider w-full"
            aria-label="侧链呼吸深度 Sidechain Depth"
          />
          <div className="text-[11px] text-[#9AA3B2]">
            每拍瞬间压低音量再弹回，制造电音标志性嗡吸律动
          </div>
        </div>
      </div>

      {/* Footer Actions: Reset + Copy JSON */}
      <div className="px-4 py-3 border-t border-white/[0.06] flex items-center gap-2.5">
        <button
          type="button"
          onClick={handleReset}
          className="btn-studio inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-[12px] font-medium cursor-pointer shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>重置默认</span>
        </button>

        <button
          type="button"
          onClick={() => void handleCopyJson()}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-[12px] font-medium cursor-pointer ${
            copied ? 'btn-studio-active' : 'btn-studio'
          }`}
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5" />
              <span>已复制参数 JSON</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>复制当前参数 JSON</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
};
