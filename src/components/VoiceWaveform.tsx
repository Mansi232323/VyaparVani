import React from 'react';

interface VoiceWaveformProps {
  levels: number[];
  active: boolean;
  speaking?: boolean;
}

export function VoiceWaveform({ levels, active, speaking }: VoiceWaveformProps) {
  return (
    <div
      className="flex h-12 items-center justify-center gap-1.5 px-3"
      aria-label={active ? 'Listening audio waveform' : speaking ? 'Speaking waveform' : 'Idle audio waveform'}
    >
      {levels.map((lvl, idx) => {
        const scale = active
          ? Math.max(0.22, lvl)
          : speaking
          ? 0.35 + ((idx % 4) * 0.18)
          : 0.16 + ((idx % 3) * 0.06);
        return (
          <span
            key={idx}
            style={{ transform: `scaleY(${scale.toFixed(2)})` }}
            className={`h-9 w-1 origin-center rounded-full transition-transform duration-150 ${
              active
                ? 'bg-[#8157FF]'
                : speaking
                ? 'bg-[#D6B46A]'
                : 'bg-[#2C3154]'
            }`}
          />
        );
      })}
    </div>
  );
}
