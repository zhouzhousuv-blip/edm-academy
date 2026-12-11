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
  shortDesc: string;
  icon: React.FC<{ className?: string }>;
}

export const NAV_ITEMS: NavItem[] = [
  {
    id: 'genres',
    label: '高燃流派图谱',
    shortDesc: '5 大电音情绪 Demo',
    icon: Compass,
  },
  {
    id: 'instruments',
    label: '乐器与音色百科',
    shortDesc: '7 种核心声音图鉴',
    icon: Piano,
  },
  {
    id: 'lab',
    label: '术语与高潮实验室',
    shortDesc: '开关听懂 Drop 逻辑',
    icon: Sliders,
  },
  {
    id: 'analyzer',
    label: '歌曲智能分析仪',
    shortDesc: '上传 / 链接 / 边放边录',
    icon: AudioWaveform,
  },
  {
    id: 'prompts',
    label: 'AI 提示词积木',
    shortDesc: 'Suno 纯音乐配方',
    icon: Sparkles,
  },
];

interface SidebarProps {
  activeTab: NavTabId;
  onSelectTab: (tab: NavTabId) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ activeTab, onSelectTab }) => {
  return (
    <>
      {/* Desktop Fixed Left Sidebar (220px) */}
      <aside className="hidden lg:flex fixed top-0 left-0 bottom-0 w-[220px] flex-col bg-[#14171E] border-r border-white/[0.06] z-30 pb-24">
        {/* Brand Header */}
        <div className="px-5 pt-6 pb-5 border-b border-white/[0.06]">
          <div className="text-[15px] font-semibold tracking-tight text-[#E8ECF2] leading-tight">
            高燃旋律电音学院
          </div>
          <div className="text-[11px] text-[#9AA3B2] mt-1 truncate">
            Melodic EDM Academy
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="主导航">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`group relative w-full text-left flex items-center gap-3 px-3.5 py-2.5 rounded-lg theme-transition cursor-pointer ${
                  isActive
                    ? 'text-[#10B981] font-semibold'
                    : 'text-[#9AA3B2] hover:text-[#E8ECF2]'
                }`}
              >
                {/* Minimal left indicator bar matching Behance underline language */}
                <span
                  aria-hidden="true"
                  className={`absolute left-0 top-2.5 bottom-2.5 w-[2px] rounded-full bg-[#10B981] transition-opacity duration-200 ${
                    isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                  }`}
                />
                <Icon
                  className={`w-[17px] h-[17px] shrink-0 theme-transition ${
                    isActive
                      ? 'text-[#10B981]'
                      : 'text-[#6E7788] group-hover:text-[#10B981]'
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-[13px] leading-snug truncate">{item.label}</div>
                  <div className="text-[11px] font-normal text-[#9AA3B2]/70 truncate mt-0.5">
                    {item.shortDesc}
                  </div>
                </div>
              </button>
            );
          })}
        </nav>

        {/* Minimal Studio Footer Note */}
        <div className="px-4 py-4 border-t border-white/[0.06]">
          <div className="text-[11px] text-[#9AA3B2]/80 leading-relaxed">
            零乐理互动学习 · 全站音频由 Tone.js 本地实时合成
          </div>
        </div>
      </aside>

      {/* Mobile / Compact Top Sticky Behance-Style Underline Navigation */}
      <header className="lg:hidden sticky top-0 z-30 bg-[#14171E]/95 backdrop-blur-md border-b border-white/[0.06]">
        <div className="px-4 sm:px-6 pt-3 pb-1 flex items-center justify-between">
          <span className="text-[15px] font-semibold tracking-tight text-[#E8ECF2]">
            高燃旋律电音学院
          </span>
          <span className="text-[11px] text-[#9AA3B2]">Melodic EDM Academy</span>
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
