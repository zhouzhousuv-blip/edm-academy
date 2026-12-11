import React from 'react';
import { InstrumentId } from '../../types/edm';

interface MiniIconProps {
  id: InstrumentId;
  className?: string;
}

/**
 * Simplified, razor-sharp 20x20 mini vector icons matching the 7 core EDM instruments.
 */
export const InstrumentMiniIcon: React.FC<MiniIconProps> = ({
  id,
  className = 'w-4 h-4',
}) => {
  switch (id) {
    case 'reverb-piano':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M5 7.5C8 4.5 16 4.5 19 7.5" stroke="#38BDF8" strokeWidth="1.8" strokeLinecap="round" />
          <rect x="3" y="10" width="18" height="10" rx="2.2" fill="#1C2029" stroke="#38BDF8" strokeWidth="1.5" />
          <line x1="9" y1="10" x2="9" y2="20" stroke="#94A3B8" strokeWidth="1.2" />
          <line x1="15" y1="10" x2="15" y2="20" stroke="#94A3B8" strokeWidth="1.2" />
          <rect x="7.4" y="10" width="3.2" height="6" rx="0.8" fill="#38BDF8" />
          <rect x="13.4" y="10" width="3.2" height="6" rx="0.8" fill="#38BDF8" />
        </svg>
      );

    case 'acoustic-guitar':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="9.5" cy="14.5" r="5.5" fill="#2A2218" stroke="#F59E0B" strokeWidth="1.7" />
          <circle cx="9.5" cy="14.5" r="2" fill="#0F1115" stroke="#FBBF24" strokeWidth="1.3" />
          <line x1="13.5" y1="10.5" x2="20" y2="4" stroke="#F59E0B" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="18.2" y1="3.2" x2="20.8" y2="5.8" stroke="#FDE68A" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case 'supersaw-synth':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M3 16.5L8.5 7V16.5L14 7V16.5L19.5 7V16.5"
            stroke="#A855F7"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M4.5 18.5L10 9V18.5L15.5 9V18.5L21 9V18.5"
            stroke="#38BDF8"
            strokeOpacity="0.55"
            strokeWidth="1.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'pluck-synth':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M3 18L7.5 6.5Q10 15 14 18L17.5 8.5Q19.5 15.5 21.5 18"
            stroke="#10B981"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="7.5" cy="6.5" r="2.2" fill="#6EE7B7" />
          <circle cx="17.5" cy="8.5" r="1.8" fill="#6EE7B7" />
        </svg>
      );

    case 'kick-sub':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" stroke="#EF4444" strokeWidth="1.7" />
          <circle cx="12" cy="12" r="5.2" stroke="#FCA5A5" strokeOpacity="0.55" strokeWidth="1.2" />
          <circle cx="12" cy="12" r="2.6" fill="#EF4444" />
        </svg>
      );

    case 'orchestral-strings':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 4C14.6 4 15.8 6.4 14.8 8.8C14.2 10.2 14.3 11.4 15.5 13C16.8 15 15.5 19.5 12 19.5C8.5 19.5 7.2 15 8.5 13C9.7 11.4 9.8 10.2 9.2 8.8C8.2 6.4 9.4 4 12 4Z"
            fill="#221928"
            stroke="#F472B6"
            strokeWidth="1.6"
          />
          <line x1="4.5" y1="18" x2="19.5" y2="6.5" stroke="#FDE68A" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );

    case 'riser-snare':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M3.5 17.5C9 17 14 14 19.5 5.5"
            stroke="#38BDF8"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="19.5" cy="5.5" r="2" fill="#F59E0B" />
          <line x1="5" y1="20" x2="5" y2="18.5" stroke="#3B82F6" strokeWidth="1.8" strokeLinecap="round" />
          <line x1="9.5" y1="20" x2="9.5" y2="17.5" stroke="#3B82F6" strokeWidth="1.8" strokeLinecap="round" />
          <line x1="13.5" y1="20" x2="13.5" y2="16.2" stroke="#38BDF8" strokeWidth="1.8" strokeLinecap="round" />
          <line x1="16.8" y1="20" x2="16.8" y2="14.5" stroke="#F59E0B" strokeWidth="1.8" strokeLinecap="round" />
          <line x1="19.5" y1="20" x2="19.5" y2="12.8" stroke="#F59E0B" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
  }
};
