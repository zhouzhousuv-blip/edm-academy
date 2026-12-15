import React from 'react';
import {
  AudioWaveform,
  Compass,
  Piano,
  Sliders,
  Sparkles,
} from 'lucide-react';
import { NavTabId } from '../../types/edm';

interface NavItem {
  id: NavTabId;
  label: string;
  icon: React.FC<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'genres',
    label: '流派图谱',
    icon: Compass,
  },
  {
    id: 'instruments',
    label: '乐器百科',
    icon: Piano,
  },
  {
    id: 'lab',
    label: '互动实验室',
    icon: Sliders,
  },
  {
    id: 'analyzer',
    label: '歌曲分析',
    icon: AudioWaveform,
  },
  {
    id: 'prompts',
    label: 'AI提示词',
    icon: Sparkles,
  },
];

interface SidebarProps {
  activeTab: NavTabId;
  onSelectTab: (tab: NavTabId) => void;
  onOpenCredits: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  onOpenCredits,
}) => {
  return (
    <>
      {/* Desktop Fixed Left Sidebar (220px) */}
      <aside className="hidden lg:flex fixed top-0 left-0 bottom-0 w-[220px] flex-col bg-[#14171E] border-r border-white/[0.06] z-30 pb-[68px]">
        {/* Brand Header */}
        <div className="px-5 pt-7 pb-6">
          <img
            src={`${import.meta.env.BASE_URL}logo-horizontal.svg`}
            alt="熊厅"
            width={104}
            height={48}
            className="w-[104px] h-12 block select-none"
            draggable={false}
          />
          <p className="mt-2.5 text-[11px] font-medium tracking-wide text-[#9AA3B2] leading-snug">
            拆解好听的秘密，gó gó gò！
          </p>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-2 space-y-1.5 overflow-y-auto" aria-label="主导航">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`group w-full text-left flex items-center gap-3 px-2 py-2.5 rounded-lg theme-transition cursor-pointer ${
                  isActive
                    ? 'text-[#10B981] font-semibold'
                    : 'text-[#9AA3B2] hover:text-white'
                }`}
              >
                <Icon
                  className={`w-[17px] h-[17px] shrink-0 theme-transition ${
                    isActive
                      ? 'text-[#10B981]'
                      : 'text-[#6E7788] group-hover:text-white'
                  }`}
                />
                <span className="text-[14px] leading-snug truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Minimal Studio Footer Note & Open-Source Attribution */}
        <footer className="px-5 pt-2 pb-4" aria-label="版权与开源致谢">
          <p className="text-[11px] text-[#9AA3B2]/80 leading-relaxed">
            © 2026 熊厅 · 音频引擎由{' '}
            <a
              href="https://tonejs.github.io/"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#E8ECF2] transition-colors"
            >
              Tone.js (MIT)
            </a>{' '}
            驱动 · 乐器采样基于{' '}
            <a
              href="https://github.com/nbrosowsky/tonejs-instruments"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#E8ECF2] transition-colors"
            >
              tonejs-instruments
            </a>{' '}
            (
            <a
              href="https://creativecommons.org/licenses/by/3.0/"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#E8ECF2] transition-colors"
            >
              CC BY 3.0
            </a>
            ) 等开源采样 ·{' '}
            <button
              type="button"
              onClick={onOpenCredits}
              className="text-[#E8ECF2] hover:text-white underline underline-offset-2 cursor-pointer transition-colors"
            >
              开源致谢
            </button>
          </p>
        </footer>
      </aside>

      {/* Mobile / Compact Top Sticky Behance-Style Underline Navigation */}
      {/* Solid bg without backdrop-blur avoids iOS Safari sticky compositing blank-paint bug;
          explicit SVG width/height prevents WebKit flex intrinsic-width collapse/overflow. */}
      <header className="lg:hidden sticky top-0 z-30 bg-[#14171E] border-b border-white/[0.06] overflow-x-clip">
        <div className="px-4 sm:px-6 pt-3 pb-1 flex items-center justify-between gap-3 min-h-[48px]">
          <img
            src={`${import.meta.env.BASE_URL}logo-horizontal.svg`}
            alt="熊厅"
            width={78}
            height={36}
            className="w-[78px] h-9 shrink-0 block select-none"
            draggable={false}
          />
          <span className="min-w-0 text-right text-[11px] font-medium text-[#9AA3B2] truncate">
            拆解好听的秘密，gó gó gò！
          </span>
        </div>

        <nav className="flex items-center gap-6 px-4 sm:px-6 overflow-x-auto" aria-label="主导航">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`group relative shrink-0 py-3 text-[13px] transition-colors duration-200 cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'text-[#10B981] font-semibold'
                    : 'text-[#9AA3B2] font-medium hover:text-[#E8ECF2]'
                }`}
              >
                <span>{item.label}</span>
                <span
                  aria-hidden="true"
                  className={`absolute left-0 right-0 bottom-0 h-[2px] bg-[#10B981] transition-opacity duration-200 ${
                    isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                  }`}
                />
              </button>
            );
          })}
        </nav>
      </header>
    </>
  );
};
