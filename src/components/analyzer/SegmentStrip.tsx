import React, { useEffect, useRef, useState } from 'react';
import { formatTime } from '../../audio/songAnalyzer';
import { SongSegment, SongSegmentType } from '../../types/edm';

export const SEGMENT_PALETTE: Record<
  SongSegmentType,
  { stroke: string; bg: string; activeBg: string; badge: string; compactLabel: string }
> = {
  'intro-breakdown': {
    stroke: '#64748B',
    bg: 'rgba(100, 116, 139, 0.22)',
    activeBg: 'rgba(148, 163, 184, 0.34)',
    badge: '前奏/间奏',
    compactLabel: '间奏',
  },
  buildup: {
    stroke: '#6EE7B7',
    bg: 'rgba(110, 231, 183, 0.16)',
    activeBg: 'rgba(110, 231, 183, 0.30)',
    badge: '蓄力 Build-up',
    compactLabel: '蓄力',
  },
  drop: {
    stroke: '#10B981',
    bg: 'rgba(16, 185, 129, 0.24)',
    activeBg: 'rgba(16, 185, 129, 0.42)',
    badge: '高潮 Drop',
    compactLabel: '高潮 Drop',
  },
};

function getSegmentCompactLabel(seg: SongSegment): string {
  if (seg.type === 'drop') return '高潮 Drop';
  if (seg.type === 'buildup') return '蓄力 Build-up';
  if (seg.label.startsWith('前奏')) return '前奏';
  if (seg.label.startsWith('尾奏')) return '尾奏';
  return '间奏';
}

interface SegmentStripProps {
  segments: SongSegment[];
  trackDurationSec: number;
  /** Optional shared timeline duration when aligned by real time in A/B mode */
  displayDurationSec?: number;
  currentTimeSec: number;
  isTrackActive: boolean;
  compact?: boolean;
  tooltipPlacement?: 'top' | 'bottom';
  onSelectSegment: (seg: SongSegment) => void;
}

export const SegmentStrip: React.FC<SegmentStripProps> = ({
  segments,
  trackDurationSec,
  displayDurationSec,
  currentTimeSec,
  isTrackActive,
  compact = false,
  tooltipPlacement = 'top',
  onSelectSegment,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(640);
  const [hoveredSeg, setHoveredSeg] = useState<{
    seg: SongSegment;
    centerPct: number;
  } | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) setContainerWidth(rect.width);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const totalDur = Math.max(0.1, displayDurationSec ?? trackDurationSec);
  const occupiedPct = Math.min(100, (trackDurationSec / totalDur) * 100);

  return (
    <div ref={containerRef} className="relative w-full select-none">
      <div
        className={`w-full flex items-stretch gap-[2px] ${
          compact ? 'h-6' : 'h-7'
        }`}
      >
        {segments.map((seg) => {
          const span = Math.max(0, seg.endSec - seg.startSec);
          const widthPct = (span / totalDur) * 100;
          const approxPx = (widthPct / 100) * containerWidth;
          // Strictly hide text whenever width < 60px to eliminate "B..." / "In..." truncation
          const showLabel = approxPx >= 60;
          const showTime = approxPx >= 145 && !compact;

          const palette = SEGMENT_PALETTE[seg.type];
          const isActiveSeg =
            isTrackActive && currentTimeSec >= seg.startSec && currentTimeSec <= seg.endSec;

          const startPct = (seg.startSec / totalDur) * 100;
          const centerPct = Math.max(10, Math.min(90, startPct + widthPct / 2));

          return (
            <button
              key={seg.id}
              type="button"
              onClick={() => onSelectSegment(seg)}
              onMouseEnter={() => setHoveredSeg({ seg, centerPct })}
              onMouseLeave={() => setHoveredSeg((prev) => (prev?.seg.id === seg.id ? null : prev))}
              style={{
                width: `${widthPct}%`,
                backgroundColor: isActiveSeg ? palette.activeBg : palette.bg,
                borderColor: isActiveSeg ? palette.stroke : 'rgba(255, 255, 255, 0.08)',
              }}
              aria-label={`跳转到 ${seg.label} (${formatTime(seg.startSec)}–${formatTime(
                seg.endSec
              )})`}
              className={`h-full rounded-md border flex items-center justify-center px-1.5 overflow-hidden cursor-pointer theme-transition hover:brightness-125 ${
                compact ? 'text-[10px]' : 'text-[11px]'
              }`}
            >
              {showLabel && (
                <span
                  className="font-medium whitespace-nowrap leading-none flex items-center gap-1.5"
                  style={{
                    color:
                      seg.type === 'intro-breakdown' ? '#CBD5E1' : palette.stroke,
                  }}
                >
                  <span>{getSegmentCompactLabel(seg)}</span>
                  {showTime && (
                    <span className="text-[10px] text-[#9AA3B2] tabular-nums font-normal">
                      {formatTime(seg.startSec)}–{formatTime(seg.endSec)}
                    </span>
                  )}
                </span>
              )}
            </button>
          );
        })}

        {/* Muted filler tail when aligned by real time and this song is shorter */}
        {occupiedPct < 99.6 && (
          <div
            aria-hidden="true"
            style={{ width: `${100 - occupiedPct}%` }}
            className="h-full rounded-md bg-white/[0.02] border border-dashed border-white/[0.05]"
          />
        )}
      </div>

      {/* Desktop Hover Tooltip showing full segment name & exact timestamp range */}
      {hoveredSeg && (
        <div
          role="tooltip"
          style={{ left: `${hoveredSeg.centerPct}%` }}
          className={`hidden sm:flex pointer-events-none absolute -translate-x-1/2 z-30 items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#13161D]/96 border border-white/[0.12] shadow-xl whitespace-nowrap text-[11px] ${
            tooltipPlacement === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          }`}
        >
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: SEGMENT_PALETTE[hoveredSeg.seg.type].stroke }}
          />
          <span className="font-semibold text-[#E8ECF2]">{hoveredSeg.seg.label}</span>
          <span className="text-[#9AA3B2] tabular-nums">
            {formatTime(hoveredSeg.seg.startSec)}–{formatTime(hoveredSeg.seg.endSec)}
          </span>
        </div>
      )}
    </div>
  );
};
