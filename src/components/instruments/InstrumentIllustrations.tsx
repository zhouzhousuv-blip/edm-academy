import React from 'react';
import { InstrumentId } from '../../types/edm';

interface Props {
  id: InstrumentId;
  isPlaying?: boolean;
  className?: string;
}

export const InstrumentIllustration: React.FC<Props> = ({
  id,
  isPlaying = false,
  className = 'w-full h-36',
}) => {
  switch (id) {
    case 'reverb-piano':
      return (
        <svg
          viewBox="0 0 240 150"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={className}
          role="img"
          aria-label="大混响钢琴矢量插画"
        >
          <defs>
            <radialGradient id="rp-glow" cx="50%" cy="35%" r="55%">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity={isPlaying ? '0.35' : '0.18'} />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="rp-key" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#E8ECF2" />
              <stop offset="100%" stopColor="#94A3B8" />
            </linearGradient>
          </defs>
          <rect x="0" y="0" width="240" height="150" rx="14" fill="#13161D" />
          <ellipse cx="120" cy="54" rx="88" ry="44" fill="url(#rp-glow)" />

          {/* Floating Reverb Echo Arcs */}
          <path
            d="M66 56 C86 30, 154 30, 174 56"
            stroke="#38BDF8"
            strokeOpacity={isPlaying ? '0.9' : '0.55'}
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray="4 4"
          />
          <path
            d="M48 48 C78 14, 162 14, 192 48"
            stroke="#38BDF8"
            strokeOpacity={isPlaying ? '0.6' : '0.28'}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            d="M86 64 C100 48, 140 48, 154 64"
            stroke="#7DD3FC"
            strokeOpacity="0.85"
            strokeWidth="2.2"
            strokeLinecap="round"
          />

          {/* Piano Keyboard Frame */}
          <rect x="34" y="74" width="172" height="58" rx="8" fill="#1C2029" stroke="#38BDF8" strokeOpacity="0.35" strokeWidth="1.5" />
          {/* White keys */}
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
            const x = 42 + i * 20;
            const activeKey = i === 2 || i === 4 || i === 6;
            return (
              <rect
                key={i}
                x={x}
                y="82"
                width="17"
                height="44"
                rx="3"
                fill={activeKey ? '#38BDF8' : 'url(#rp-key)'}
                fillOpacity={activeKey ? (isPlaying ? '0.95' : '0.78') : '0.9'}
              />
            );
          })}
          {/* Black keys */}
          {[0, 1, 3, 4, 5].map((i) => (
            <rect
              key={i}
              x={54 + i * 20}
              y="82"
              width="11"
              height="27"
              rx="2"
              fill="#0F1115"
              stroke="#334155"
              strokeWidth="1"
            />
          ))}
          {/* Glowing Reverb Sparkles */}
          <circle cx="91" cy="52" r="3" fill="#7DD3FC" />
          <circle cx="131" cy="40" r="2.5" fill="#38BDF8" />
          <circle cx="158" cy="54" r="2" fill="#BAE6FD" />
        </svg>
      );

    case 'acoustic-guitar':
      return (
        <svg
          viewBox="0 0 240 150"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={className}
          role="img"
          aria-label="民谣木吉他矢量插画"
        >
          <defs>
            <radialGradient id="ag-glow" cx="42%" cy="55%" r="50%">
              <stop offset="0%" stopColor="#F59E0B" stopOpacity={isPlaying ? '0.32' : '0.16'} />
              <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="ag-body" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#2C241B" />
              <stop offset="100%" stopColor="#1A1614" />
            </linearGradient>
          </defs>
          <rect x="0" y="0" width="240" height="150" rx="14" fill="#13161D" />
          <ellipse cx="105" cy="80" rx="80" ry="52" fill="url(#ag-glow)" />

          {/* Tilted Acoustic Guitar */}
          <g transform="translate(120 78) rotate(-26) translate(-120 -78)">
            {/* Guitar Body (Lower & Upper bout) */}
            <path
              d="M52 78 C52 50, 82 40, 102 54 C112 60, 118 58, 126 52 C142 42, 162 56, 162 78 C162 100, 142 114, 126 104 C118 98, 112 96, 102 102 C82 116, 52 106, 52 78 Z"
              fill="url(#ag-body)"
              stroke="#F59E0B"
              strokeWidth="2"
              strokeOpacity="0.82"
            />
            {/* Soundhole */}
            <circle cx="116" cy="78" r="15" fill="#0F1115" stroke="#FBBF24" strokeWidth="2" />
            <circle cx="116" cy="78" r="19" stroke="#F59E0B" strokeOpacity="0.35" strokeWidth="1" strokeDasharray="3 3" />
            {/* Bridge */}
            <rect x="76" y="66" width="7" height="24" rx="2" fill="#F59E0B" fillOpacity="0.85" />
            {/* Neck */}
            <rect x="156" y="71" width="60" height="14" rx="2" fill="#23201E" stroke="#F59E0B" strokeOpacity="0.55" strokeWidth="1.5" />
            {/* Headstock */}
            <rect x="214" y="68" width="18" height="20" rx="3" fill="#2A241E" stroke="#F59E0B" strokeOpacity="0.7" strokeWidth="1.5" />
            {/* Strings */}
            {[-4, -1.5, 1.5, 4].map((dy, i) => (
              <line
                key={i}
                x1="82"
                y1={78 + dy}
                x2="216"
                y2={78 + dy * 0.75}
                stroke="#FDE68A"
                strokeOpacity={isPlaying ? '0.95' : '0.65'}
                strokeWidth="1"
              />
            ))}
          </g>

          {/* Warm Strum Arcs */}
          <path
            d="M42 40 C50 28, 66 24, 78 28"
            stroke="#FBBF24"
            strokeOpacity="0.6"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M174 114 C188 106, 196 92, 196 78"
            stroke="#F59E0B"
            strokeOpacity={isPlaying ? '0.9' : '0.45'}
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray="4 4"
          />
        </svg>
      );

    case 'supersaw-synth':
      return (
        <svg
          viewBox="0 0 240 150"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={className}
          role="img"
          aria-label="超锯齿合成器矢量插画"
        >
          <defs>
            <radialGradient id="ss-glow" cx="50%" cy="50%" r="54%">
              <stop offset="0%" stopColor="#A855F7" stopOpacity={isPlaying ? '0.38' : '0.2'} />
              <stop offset="100%" stopColor="#A855F7" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="ss-wave" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="50%" stopColor="#A855F7" />
              <stop offset="100%" stopColor="#EC4899" />
            </linearGradient>
          </defs>
          <rect x="0" y="0" width="240" height="150" rx="14" fill="#13161D" />
          <ellipse cx="120" cy="72" rx="94" ry="50" fill="url(#ss-glow)" />

          {/* Studio Grid */}
          <line x1="24" y1="75" x2="216" y2="75" stroke="#FFFFFF" strokeOpacity="0.08" strokeWidth="1" />
          <line x1="24" y1="45" x2="216" y2="45" stroke="#FFFFFF" strokeOpacity="0.05" strokeWidth="1" strokeDasharray="3 4" />
          <line x1="24" y1="105" x2="216" y2="105" stroke="#FFFFFF" strokeOpacity="0.05" strokeWidth="1" strokeDasharray="3 4" />

          {/* 5 Detuned Stacked Sawtooth Waves (Visualizing Unison Supersaw!) */}
          {[-14, -7, 0, 7, 14].map((offset, idx) => {
            const isCenter = idx === 2;
            return (
              <path
                key={offset}
                d={`M${26 + offset} 98 L${68 + offset} 44 L${68 + offset} 98 L${110 + offset} 44 L${110 + offset} 98 L${152 + offset} 44 L${152 + offset} 98 L${194 + offset} 44 L${194 + offset} 98`}
                stroke={isCenter ? 'url(#ss-wave)' : '#A855F7'}
                strokeOpacity={isCenter ? '1' : isPlaying ? '0.48' : '0.28'}
                strokeWidth={isCenter ? '2.8' : '1.4'}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            );
          })}

          {/* Unison Knobs Badge Bar */}
          <rect x="52" y="114" width="136" height="22" rx="11" fill="#1C202B" stroke="#A855F7" strokeOpacity="0.35" strokeWidth="1.2" />
          <circle cx="72" cy="125" r="5" fill="#A855F7" />
          <circle cx="104" cy="125" r="5" fill="#C084FC" />
          <circle cx="136" cy="125" r="5" fill="#38BDF8" />
          <circle cx="168" cy="125" r="5" fill="#EC4899" />
        </svg>
      );

    case 'pluck-synth':
      return (
        <svg
          viewBox="0 0 240 150"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={className}
          role="img"
          aria-label="拨弦合成器矢量插画"
        >
          <defs>
            <radialGradient id="pl-glow" cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#10B981" stopOpacity={isPlaying ? '0.35' : '0.18'} />
              <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="pl-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10B981" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
            </linearGradient>
          </defs>
          <rect x="0" y="0" width="240" height="150" rx="14" fill="#13161D" />
          <ellipse cx="120" cy="75" rx="90" ry="48" fill="url(#pl-glow)" />

          {/* Sharp ADSR Pluck Envelope Spikes */}
          <path
            d="M24 116 L44 38 Q56 96 86 116 L104 48 Q116 98 144 116 L162 34 Q174 96 206 116 L218 116"
            fill="url(#pl-fill)"
          />
          <path
            d="M24 116 L44 38 Q56 96 86 116 L104 48 Q116 98 144 116 L162 34 Q174 96 206 116 L218 116"
            stroke="#10B981"
            strokeWidth="2.6"
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          {/* Bouncing Pluck Particle Diamonds */}
          {[
            { cx: 44, cy: 38, r: 6 },
            { cx: 104, cy: 48, r: 5 },
            { cx: 162, cy: 34, r: 7 },
          ].map((pt, i) => (
            <g key={i}>
              <circle cx={pt.cx} cy={pt.cy} r={pt.r + 5} fill="#10B981" fillOpacity={isPlaying ? '0.28' : '0.15'} />
              <circle cx={pt.cx} cy={pt.cy} r={pt.r * 0.65} fill="#6EE7B7" />
            </g>
          ))}

          {/* Base Sequencer Steps */}
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <rect
              key={i}
              x={32 + i * 23}
              y="124"
              width="16"
              height="6"
              rx="3"
              fill={i % 2 === 0 ? '#10B981' : '#26303D'}
              fillOpacity={i % 2 === 0 ? '0.9' : '0.8'}
            />
          ))}
        </svg>
      );

    case 'kick-sub':
      return (
        <svg
          viewBox="0 0 240 150"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={className}
          role="img"
          aria-label="四四拍底鼓与超低音矢量插画"
        >
          <defs>
            <radialGradient id="ks-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#EF4444" stopOpacity={isPlaying ? '0.38' : '0.2'} />
              <stop offset="100%" stopColor="#EF4444" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect x="0" y="0" width="240" height="150" rx="14" fill="#13161D" />
          <circle cx="120" cy="70" r="62" fill="url(#ks-glow)" />

          {/* Shockwave Pulse Rings */}
          <circle cx="120" cy="70" r="56" stroke="#EF4444" strokeOpacity={isPlaying ? '0.5' : '0.22'} strokeWidth="1.5" strokeDasharray="6 4" />
          <circle cx="120" cy="70" r="44" stroke="#F87171" strokeOpacity="0.45" strokeWidth="1.5" />

          {/* Subwoofer Cone */}
          <circle cx="120" cy="70" r="35" fill="#1C1F28" stroke="#EF4444" strokeWidth="2.4" />
          <circle cx="120" cy="70" r="24" fill="#14171F" stroke="#FCA5A5" strokeOpacity="0.4" strokeWidth="1.5" />
          <circle cx="120" cy="70" r="12" fill="#EF4444" fillOpacity={isPlaying ? '0.95' : '0.78'} />
          <circle cx="116" cy="66" r="3.5" fill="#FECACA" fillOpacity="0.7" />

          {/* 4-on-the-Floor Beat Indicator Pills */}
          {[0, 1, 2, 3].map((beat) => (
            <g key={beat}>
              <rect
                x={56 + beat * 35}
                y="124"
                width="24"
                height="8"
                rx="4"
                fill="#EF4444"
                fillOpacity={isPlaying ? '0.95' : '0.68'}
              />
            </g>
          ))}
        </svg>
      );

    case 'orchestral-strings':
      return (
        <svg
          viewBox="0 0 240 150"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={className}
          role="img"
          aria-label="管弦乐弦乐组矢量插画"
        >
          <defs>
            <radialGradient id="os-glow" cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#F472B6" stopOpacity={isPlaying ? '0.32' : '0.16'} />
              <stop offset="100%" stopColor="#F472B6" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="os-ribbon" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#F472B6" />
              <stop offset="100%" stopColor="#FBBF24" />
            </linearGradient>
          </defs>
          <rect x="0" y="0" width="240" height="150" rx="14" fill="#13161D" />
          <ellipse cx="120" cy="75" rx="92" ry="48" fill="url(#os-glow)" />

          {/* Sweeping Cinematic Silk Harmonic Ribbons */}
          <path
            d="M22 102 C68 102, 86 44, 134 44 C174 44, 186 72, 218 52"
            stroke="url(#os-ribbon)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path
            d="M22 114 C72 114, 92 58, 138 58 C178 58, 190 84, 218 66"
            stroke="#F472B6"
            strokeOpacity="0.45"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M22 90 C62 90, 82 32, 130 32 C168 32, 182 58, 218 38"
            stroke="#FDE68A"
            strokeOpacity="0.35"
            strokeWidth="1.4"
            strokeLinecap="round"
          />

          {/* Stylized Violin / Cello Silhouette Center */}
          <path
            d="M120 30 C133 30, 141 42, 137 56 C134 65, 134 73, 140 83 C147 96, 139 118, 120 118 C101 118, 93 96, 100 83 C106 73, 106 65, 103 56 C99 42, 107 30, 120 30 Z"
            fill="#1D1924"
            stroke="#F472B6"
            strokeWidth="2"
            strokeOpacity="0.85"
          />
          {/* Stylized f-holes */}
          <path d="M111 66 C108 74, 112 84, 108 92" stroke="#FBCFE8" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M129 66 C132 74, 128 84, 132 92" stroke="#FBCFE8" strokeWidth="1.6" strokeLinecap="round" />
          {/* Bow crossing diagonally */}
          <line x1="70" y1="112" x2="174" y2="42" stroke="#FDE68A" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="72" y1="115" x2="176" y2="45" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="1" />
        </svg>
      );

    case 'riser-snare':
      return (
        <svg
          viewBox="0 0 240 150"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={className}
          role="img"
          aria-label="白噪声扫频与军鼓滚奏矢量插画"
        >
          <defs>
            <linearGradient id="rs-curve" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.2" />
              <stop offset="70%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
            <linearGradient id="rs-area" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.05" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.32" />
            </linearGradient>
          </defs>
          <rect x="0" y="0" width="240" height="150" rx="14" fill="#13161D" />

          {/* Sweeping Upward Riser Curve */}
          <path
            d="M24 108 C74 106, 138 92, 198 26 L198 108 Z"
            fill="url(#rs-area)"
          />
          <path
            d="M24 108 C74 106, 138 92, 198 26"
            stroke="url(#rs-curve)"
            strokeWidth="3"
            strokeLinecap="round"
          />

          {/* Pre-Drop Explosion Spark at Peak */}
          <circle cx="198" cy="26" r={isPlaying ? '10' : '7'} fill="#F59E0B" fillOpacity="0.3" />
          <circle cx="198" cy="26" r="4" fill="#FDE68A" />

          {/* Pause Vacuum Cutoff Line */}
          <line x1="208" y1="22" x2="208" y2="110" stroke="#E8ECF2" strokeOpacity="0.55" strokeWidth="1.5" strokeDasharray="3 3" />

          {/* Accelerating Snare Roll Bars (getting denser & taller left-to-right!) */}
          {[28, 54, 80, 102, 118, 134, 146, 156, 165, 173, 180, 186, 192, 197].map((x, idx) => {
            const h = 10 + idx * 1.4;
            return (
              <rect
                key={idx}
                x={x}
                y={132 - h}
                width={idx < 4 ? 5 : idx < 8 ? 4 : 3}
                height={h}
                rx="1.5"
                fill={idx >= 10 ? '#F59E0B' : '#3B82F6'}
                fillOpacity={0.5 + idx * 0.035}
              />
            );
          })}
        </svg>
      );

    case 'synth-pad':
      return (
        <svg
          viewBox="0 0 240 150"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={className}
          role="img"
          aria-label="氛围和弦垫矢量插画"
        >
          <defs>
            <radialGradient id="sp-glow" cx="50%" cy="48%" r="54%">
              <stop offset="0%" stopColor="#818CF8" stopOpacity={isPlaying ? '0.42' : '0.24'} />
              <stop offset="65%" stopColor="#6366F1" stopOpacity="0.1" />
              <stop offset="100%" stopColor="#818CF8" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="sp-wave-1" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#818CF8" stopOpacity="0.15" />
              <stop offset="50%" stopColor="#A5B4FC" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#818CF8" stopOpacity="0.15" />
            </linearGradient>
            <linearGradient id="sp-wave-2" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.1" />
              <stop offset="50%" stopColor="#818CF8" stopOpacity="0.7" />
              <stop offset="100%" stopColor="#C084FC" stopOpacity="0.1" />
            </linearGradient>
          </defs>
          <rect x="0" y="0" width="240" height="150" rx="14" fill="#13161D" />
          <ellipse cx="120" cy="72" rx="96" ry="52" fill="url(#sp-glow)" />

          {/* Layered Atmospheric Aurora Swells */}
          <path
            d="M18 96 C54 58, 92 112, 130 68 C164 30, 194 78, 222 52"
            stroke="url(#sp-wave-1)"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M18 106 C58 76, 98 118, 136 82 C170 50, 198 92, 222 68"
            stroke="url(#sp-wave-2)"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M24 84 C62 46, 96 96, 132 54 C166 18, 194 62, 218 40"
            stroke="#C7D2FE"
            strokeOpacity={isPlaying ? '0.68' : '0.35'}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeDasharray="4 4"
          />

          {/* Soft Chord Pad Matrix Bar at Base */}
          <rect x="44" y="106" width="152" height="24" rx="8" fill="#1B1F2B" stroke="#818CF8" strokeOpacity="0.35" strokeWidth="1.3" />
          {[0, 1, 2, 3].map((i) => (
            <rect
              key={i}
              x={52 + i * 36}
              y="112"
              width="28"
              height="12"
              rx="4"
              fill="#818CF8"
              fillOpacity={i === 1 || i === 2 ? (isPlaying ? '0.88' : '0.65') : '0.28'}
            />
          ))}

          {/* Floating Shimmer Stars */}
          <circle cx="72" cy="48" r="2.5" fill="#C7D2FE" />
          <circle cx="152" cy="34" r="3" fill="#A5B4FC" />
          <circle cx="188" cy="54" r="2" fill="#818CF8" />
        </svg>
      );

    case 'synth-bass':
      return (
        <svg
          viewBox="0 0 240 150"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={className}
          role="img"
          aria-label="合成贝斯矢量插画"
        >
          <defs>
            <radialGradient id="sb-glow" cx="50%" cy="55%" r="54%">
              <stop offset="0%" stopColor="#FB923C" stopOpacity={isPlaying ? '0.36' : '0.2'} />
              <stop offset="100%" stopColor="#FB923C" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="sb-saw" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#F97316" />
              <stop offset="50%" stopColor="#FDBA74" />
              <stop offset="100%" stopColor="#FB923C" />
            </linearGradient>
          </defs>
          <rect x="0" y="0" width="240" height="150" rx="14" fill="#13161D" />
          <ellipse cx="120" cy="82" rx="92" ry="46" fill="url(#sb-glow)" />

          {/* Deep Sub Sine Foundation */}
          <path
            d="M20 96 Q50 132, 80 96 T140 96 T200 96 L220 96"
            stroke="#EA580C"
            strokeOpacity="0.45"
            strokeWidth="5"
            strokeLinecap="round"
          />

          {/* Gritty Mid-Bass Harmonic Sawtooth Wave */}
          <path
            d="M22 86 L48 40 L48 86 L82 40 L82 86 L116 40 L116 86 L150 40 L150 86 L184 40 L184 86 L218 52"
            stroke="url(#sb-saw)"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Resonant Low-Pass Cutoff Curve Overlay */}
          <path
            d="M28 54 L144 54 C166 54, 174 36, 182 54 C190 72, 198 108, 216 116"
            stroke="#FDE68A"
            strokeOpacity={isPlaying ? '0.88' : '0.55'}
            strokeWidth="1.8"
            strokeDasharray="4 3"
            strokeLinecap="round"
          />
          <circle cx="176" cy="46" r={isPlaying ? '6.5' : '4.5'} fill="#FB923C" fillOpacity="0.35" />
          <circle cx="176" cy="46" r="3" fill="#FED7AA" />

          {/* Bass Octave Punch Meter Dots */}
          {[42, 74, 106, 138, 170, 202].map((x, idx) => (
            <rect
              key={x}
              x={x - 10}
              y={idx % 2 === 0 ? 114 : 120}
              width="20"
              height={idx % 2 === 0 ? 16 : 10}
              rx="3"
              fill="#FB923C"
              fillOpacity={idx % 2 === 0 ? 0.85 : 0.42}
            />
          ))}
        </svg>
      );

    case 'hi-hat':
      return (
        <svg
          viewBox="0 0 240 150"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={className}
          role="img"
          aria-label="电子踩镲矢量插画"
        >
          <defs>
            <radialGradient id="hh-glow" cx="50%" cy="46%" r="52%">
              <stop offset="0%" stopColor="#22D3EE" stopOpacity={isPlaying ? '0.38' : '0.2'} />
              <stop offset="100%" stopColor="#22D3EE" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="hh-metal" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#0891B2" />
              <stop offset="50%" stopColor="#A5F3FC" />
              <stop offset="100%" stopColor="#06B6D4" />
            </linearGradient>
          </defs>
          <rect x="0" y="0" width="240" height="150" rx="14" fill="#13161D" />
          <ellipse cx="120" cy="68" rx="90" ry="44" fill="url(#hh-glow)" />

          {/* Hi-Hat Stand Center Rod */}
          <line x1="120" y1="22" x2="120" y2="132" stroke="#475569" strokeWidth="3.2" strokeLinecap="round" />
          <rect x="112" y="28" width="16" height="8" rx="3" fill="#22D3EE" fillOpacity="0.8" />

          {/* Top Cymbal (Slightly Lifted Open Hat Gap) */}
          <path
            d="M44 62 Q120 34 196 62 Q120 72 44 62 Z"
            fill="url(#hh-metal)"
            fillOpacity="0.88"
            stroke="#CFFAFE"
            strokeWidth="1.2"
          />
          <ellipse cx="120" cy="48" rx="18" ry="6" fill="#ECFEFF" fillOpacity="0.55" />

          {/* Bottom Cymbal */}
          <path
            d="M48 76 Q120 96 192 76 Q120 70 48 76 Z"
            fill="#164E63"
            stroke="#22D3EE"
            strokeWidth="1.5"
          />

          {/* Metallic High-Frequency Shimmer Sparks */}
          <line x1="36" y1="54" x2="24" y2="46" stroke="#67E8F9" strokeWidth="2" strokeLinecap="round" />
          <line x1="34" y1="68" x2="20" y2="68" stroke="#22D3EE" strokeWidth="2" strokeLinecap="round" />
          <line x1="204" y1="54" x2="216" y2="46" stroke="#67E8F9" strokeWidth="2" strokeLinecap="round" />
          <line x1="206" y1="68" x2="220" y2="68" stroke="#22D3EE" strokeWidth="2" strokeLinecap="round" />

          {/* 16th-Note Crisp Hi-Hat Tick Strip */}
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
            const isOffbeat = i % 2 === 1;
            return (
              <rect
                key={i}
                x={42 + i * 22}
                y={isOffbeat ? 108 : 116}
                width="10"
                height={isOffbeat ? 20 : 12}
                rx="3"
                fill={isOffbeat ? '#67E8F9' : '#22D3EE'}
                fillOpacity={isOffbeat ? (isPlaying ? 0.95 : 0.85) : 0.4}
              />
            );
          })}
        </svg>
      );

    case 'clap-snare':
      return (
        <svg
          viewBox="0 0 240 150"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={className}
          role="img"
          aria-label="拍手与电子军鼓矢量插画"
        >
          <defs>
            <radialGradient id="cs-glow" cx="50%" cy="52%" r="52%">
              <stop offset="0%" stopColor="#F43F5E" stopOpacity={isPlaying ? '0.4' : '0.22'} />
              <stop offset="100%" stopColor="#F43F5E" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect x="0" y="0" width="240" height="150" rx="14" fill="#13161D" />
          <ellipse cx="120" cy="76" rx="88" ry="48" fill="url(#cs-glow)" />

          {/* Wide Stereo Clap Shockwave Arcs */}
          <path
            d="M44 46 C30 62, 30 92, 44 108"
            stroke="#FB7185"
            strokeOpacity={isPlaying ? '0.9' : '0.5'}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M28 36 C12 58, 12 96, 28 118"
            stroke="#F43F5E"
            strokeOpacity="0.35"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M196 46 C210 62, 210 92, 196 108"
            stroke="#FB7185"
            strokeOpacity={isPlaying ? '0.9' : '0.5'}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M212 36 C228 58, 228 96, 212 118"
            stroke="#F43F5E"
            strokeOpacity="0.35"
            strokeWidth="1.6"
            strokeLinecap="round"
          />

          {/* Electronic Snare Drum Shell & Glowing Top Head */}
          <rect x="66" y="76" width="108" height="36" rx="12" fill="#231922" stroke="#F43F5E" strokeOpacity="0.55" strokeWidth="1.6" />
          <ellipse cx="120" cy="76" rx="54" ry="18" fill="#1C2029" stroke="#FB7185" strokeWidth="2.2" />
          <ellipse cx="120" cy="76" rx="34" ry="10" fill="#F43F5E" fillOpacity={isPlaying ? '0.45' : '0.25'} />

          {/* Crisp Snare Transient Burst Rays */}
          <line x1="120" y1="24" x2="120" y2="46" stroke="#FDA4AF" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="94" y1="32" x2="106" y2="50" stroke="#FB7185" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="146" y1="32" x2="134" y2="50" stroke="#FB7185" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="120" cy="76" r="5" fill="#FFE4E6" />
        </svg>
      );

    case 'vocal-chops':
      return (
        <svg
          viewBox="0 0 240 150"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={className}
          role="img"
          aria-label="人声切片矢量插画"
        >
          <defs>
            <radialGradient id="vc-glow" cx="50%" cy="50%" r="54%">
              <stop offset="0%" stopColor="#C084FC" stopOpacity={isPlaying ? '0.4' : '0.22'} />
              <stop offset="100%" stopColor="#C084FC" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="vc-slice" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#E9D5FF" />
              <stop offset="100%" stopColor="#A855F7" />
            </linearGradient>
          </defs>
          <rect x="0" y="0" width="240" height="150" rx="14" fill="#13161D" />
          <ellipse cx="120" cy="75" rx="92" ry="48" fill="url(#vc-glow)" />

          {/* Melodic Pitch-Shift Jump Arcs Linking Chopped Slices */}
          <path
            d="M44 58 Q66 26 88 46"
            stroke="#E9D5FF"
            strokeOpacity="0.7"
            strokeWidth="1.6"
            strokeDasharray="3 3"
            strokeLinecap="round"
          />
          <path
            d="M96 46 Q124 18 150 40"
            stroke="#C084FC"
            strokeOpacity="0.85"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M158 40 Q180 28 198 56"
            stroke="#E9D5FF"
            strokeOpacity="0.65"
            strokeWidth="1.6"
            strokeDasharray="3 3"
            strokeLinecap="round"
          />

          {/* 4 Chopped Vocal Waveform Cards at Different Pitch Heights */}
          {[
            { x: 26, y: 62, h: 48, bars: [12, 26, 34, 18] },
            { x: 76, y: 48, h: 52, bars: [16, 36, 28, 14] },
            { x: 126, y: 38, h: 56, bars: [20, 40, 32, 18] },
            { x: 176, y: 56, h: 48, bars: [14, 30, 22, 12] },
          ].map((slice, idx) => (
            <g key={idx}>
              <rect
                x={slice.x}
                y={slice.y}
                width="38"
                height={slice.h}
                rx="8"
                fill="#1E192B"
                stroke="#C084FC"
                strokeOpacity={idx === 2 ? (isPlaying ? '0.95' : '0.8') : '0.5'}
                strokeWidth="1.5"
              />
              {slice.bars.map((bh, bIdx) => (
                <rect
                  key={bIdx}
                  x={slice.x + 7 + bIdx * 7}
                  y={slice.y + (slice.h - bh) / 2}
                  width="4"
                  height={bh}
                  rx="2"
                  fill="url(#vc-slice)"
                  fillOpacity={0.65 + (bIdx % 2) * 0.3}
                />
              ))}
            </g>
          ))}

          {/* Vertical Slice Cut Markers */}
          {[70, 120, 170].map((cx) => (
            <line
              key={cx}
              x1={cx}
              y1="26"
              x2={cx}
              y2="126"
              stroke="#F0ABFC"
              strokeOpacity="0.38"
              strokeWidth="1.2"
              strokeDasharray="3 3"
            />
          ))}
        </svg>
      );
  }
};
