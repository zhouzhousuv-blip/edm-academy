import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface LabPresetOption {
  id: string;
  name: string;
  hint: string;
}

interface LabPresetSelectProps {
  options: LabPresetOption[];
  selectedId: string | null;
  customLabel: string;
  ariaLabel: string;
  align?: 'left' | 'right';
  onSelect: (id: string) => void;
}

export const LabPresetSelect: React.FC<LabPresetSelectProps> = ({
  options,
  selectedId,
  customLabel,
  ariaLabel,
  align = 'left',
  onSelect,
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (rootRef.current && target && !rootRef.current.contains(target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const activeOption = options.find((opt) => opt.id === selectedId) ?? null;

  return (
    <div ref={rootRef} className="relative inline-block shrink-0">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex items-center justify-between gap-2.5 min-w-[124px] px-3 py-1.5 rounded-xl text-[12px] font-medium cursor-pointer ${
          open ? 'btn-studio-active' : 'btn-studio'
        }`}
      >
        <span className="truncate">{activeOption ? activeOption.name : customLabel}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className={`absolute ${
            align === 'right' ? 'right-0' : 'left-0'
          } mt-1.5 z-30 w-60 rounded-xl bg-[#171A21] border border-white/[0.1] shadow-[0_12px_32px_rgba(0,0,0,0.48)] p-1.5 space-y-0.5`}
        >
          {options.map((opt) => {
            const isSelected = opt.id === selectedId;
            return (
              <button
                key={opt.id}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onSelect(opt.id);
                  setOpen(false);
                }}
                className={`w-full px-2.5 py-2 rounded-lg text-left flex items-start justify-between gap-2 theme-transition cursor-pointer ${
                  isSelected
                    ? 'bg-[#10B981]/15 text-[#34D399]'
                    : 'text-[#E8ECF2] hover:bg-[#20242E]'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-[12px] font-semibold leading-tight">{opt.name}</div>
                  <div className="text-[11px] text-[#9AA3B2] leading-snug mt-0.5">{opt.hint}</div>
                </div>
                {isSelected && <Check className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#10B981]" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
