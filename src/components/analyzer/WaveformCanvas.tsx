import React, { useEffect, useRef } from 'react';
import { SongAnalysisReport } from '../../types/edm';
import { SEGMENT_PALETTE } from './SegmentStrip';

interface WaveformCanvasProps {
  report: SongAnalysisReport;
  /** Shared timeline duration when aligned by real time in A/B mode */
  displayDurationSec?: number;
  currentTimeSec: number;
  isTrackActive: boolean;
  /** Optional identity label ('A' or 'B') and side accent bar color for dual comparison */
  identityBadge?: {
    label: 'A' | 'B';
    color: string;
  };
  /** Optional Drop-to-Drop highlighted focus window */
  highlightRange?: {
    startSec: number;
    endSec: number;
  } | null;
  heightClassName?: string;
  onSeek: (targetSec: number) => void;
}

export const WaveformCanvas: React.FC<WaveformCanvasProps> = ({
  report,
  displayDurationSec,
  currentTimeSec,
  isTrackActive,
  identityBadge,
  highlightRange,
  heightClassName = 'h-36 sm:h-40',
  onSeek,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const totalDur = Math.max(0.1, displayDurationSec ?? report.durationSec);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const render = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      // Skip drawing while hidden (display: none) so ResizeObserver cleanly redraws when visible again
      if (rect.width < 1 || rect.height < 1) return;
      const width = Math.max(260, Math.floor(rect.width));
      const height = Math.max(88, Math.floor(rect.height));

      if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
        canvas.width = width * dpr;
        canvas.height = height * dpr;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      // Calm studio canvas background
      ctx.fillStyle = '#11141B';
      ctx.fillRect(0, 0, width, height);

      const midY = height / 2;
      const usableRatio = Math.min(1, report.durationSec / totalDur);
      const usableWidth = width * usableRatio;

      // Center zero line
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(usableWidth, midY);
      ctx.stroke();

      // Subtle segment wash tint behind waveform
      report.segments.forEach((seg) => {
        const x1 = (seg.startSec / totalDur) * width;
        const x2 = (seg.endSec / totalDur) * width;
        ctx.fillStyle = SEGMENT_PALETTE[seg.type].bg;
        ctx.globalAlpha = 0.22;
        ctx.fillRect(x1, 0, Math.max(1, x2 - x1), height);
      });
      ctx.globalAlpha = 1;

      // Dim trailing void if track is shorter than shared real-time axis
      if (usableRatio < 0.996) {
        ctx.fillStyle = 'rgba(15, 17, 21, 0.72)';
        ctx.fillRect(usableWidth, 0, width - usableWidth, height);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(usableWidth, 0);
        ctx.lineTo(usableWidth, height);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Optional Drop-to-Drop focus window highlight
      if (highlightRange) {
        const rx1 = (highlightRange.startSec / totalDur) * width;
        const rx2 = (highlightRange.endSec / totalDur) * width;
        ctx.fillStyle = 'rgba(16, 185, 129, 0.12)';
        ctx.fillRect(rx1, 0, Math.max(2, rx2 - rx1), height);
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.65)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(rx1 + 0.75, 1, Math.max(1, rx2 - rx1 - 1.5), height - 2);
      }

      // Draw waveform peak bars
      const peaks = report.peaks;
      const barCount = peaks.length;
      const barStep = usableWidth / barCount;
      const barWidth = Math.max(1.1, barStep * 0.68);
      const playRatio = totalDur > 0 ? currentTimeSec / totalDur : 0;

      for (let i = 0; i < barCount; i++) {
        const trackRatio = i / barCount;
        const timeAtBin = trackRatio * report.durationSec;
        const seg =
          report.segments.find((s) => timeAtBin >= s.startSec && timeAtBin <= s.endSec) ||
          report.segments[0];
        const segColor = seg ? SEGMENT_PALETTE[seg.type].stroke : '#10B981';

        const amp = Math.max(0.04, peaks[i]);
        const halfH = amp * (height * 0.43);
        const x = i * barStep;

        const binAxisRatio = x / width;
        const isPlayed = isTrackActive && binAxisRatio <= playRatio;
        ctx.fillStyle = segColor;
        ctx.globalAlpha = isTrackActive ? (isPlayed ? 0.98 : 0.46) : 0.42;
        ctx.fillRect(x, midY - halfH, barWidth, halfH * 2);
      }

      // Playhead cursor line
      if (isTrackActive) {
        const px = Math.max(0, Math.min(usableWidth, playRatio * width));
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#E8ECF2';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px, 0);
        ctx.lineTo(px, height);
        ctx.stroke();

        ctx.fillStyle = '#E8ECF2';
        ctx.beginPath();
        ctx.arc(px, 6, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    };

    render();
    const ro = new ResizeObserver(render);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [report, totalDur, currentTimeSec, isTrackActive, highlightRange]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const axisRatio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const clickedSec = axisRatio * totalDur;
    const clampedSec = Math.max(0, Math.min(report.durationSec - 0.05, clickedSec));
    onSeek(clampedSec);
  };

  return (
    <div className="relative flex w-full overflow-hidden bg-[#11141B]">
      {/* Left Identity Accent Strip (Dual A/B Mode) */}
      {identityBadge && (
        <div
          className="w-7 sm:w-8 shrink-0 flex flex-col items-center justify-center border-r border-white/[0.06] select-none theme-transition"
          style={{
            backgroundColor: isTrackActive
              ? `${identityBadge.color}20`
              : 'rgba(255, 255, 255, 0.02)',
          }}
        >
          <span
            className="w-5 h-5 rounded-md flex items-center justify-center text-[11px] font-bold theme-transition"
            style={{
              backgroundColor: isTrackActive ? identityBadge.color : 'rgba(255, 255, 255, 0.08)',
              color: isTrackActive ? '#0F1115' : '#9AA3B2',
            }}
          >
            {identityBadge.label}
          </span>
        </div>
      )}

      <canvas
        ref={canvasRef}
        onClick={handleClick}
        className={`flex-1 min-w-0 w-full block cursor-pointer ${heightClassName}`}
        aria-label={
          identityBadge
            ? `曲目 ${identityBadge.label} 能量波形图，点击可跳转播放`
            : '歌曲能量波形图，点击可跳转播放'
        }
      />
    </div>
  );
};
