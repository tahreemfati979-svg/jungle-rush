import React from 'react';

export const GoldCoinSvg: React.FC<{ className?: string }> = ({
  className = 'w-5 h-5',
}) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <circle cx="16" cy="16" r="14" fill="#F59E0B" />
    <circle cx="16" cy="16" r="11" fill="#FBBF24" stroke="#B45309" strokeWidth="1.5" />
    <path
      d="M16 8.5L19.5 16L16 23.5L12.5 16L16 8.5Z"
      fill="#FEF3C7"
      stroke="#B45309"
      strokeWidth="1.2"
    />
  </svg>
);

export const JungleRushLogo: React.FC = () => (
  <div className="flex flex-col items-center select-none text-center">
    <svg
      viewBox="0 0 88 52"
      className="w-20 h-12 mb-1 drop-shadow-[0_4px_12px_rgba(0,0,0,0.65)]"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Temple stepped silhouette */}
      <path
        d="M12 46H76L70 36H18L12 46Z"
        fill="#1F4D34"
        stroke="#F59E0B"
        strokeWidth="2"
      />
      <path
        d="M22 36H66L60 25H28L22 36Z"
        fill="#163826"
        stroke="#FBBF24"
        strokeWidth="2"
      />
      <path
        d="M32 25H56L44 7L32 25Z"
        fill="#F59E0B"
        stroke="#FEF3C7"
        strokeWidth="1.8"
      />
      {/* Sun disc behind apex */}
      <circle cx="44" cy="19" r="5" fill="#FEF3C7" />
      {/* Leaf accents */}
      <path
        d="M16 40C10 34 8 24 14 18C18 24 20 32 16 40Z"
        fill="#34D399"
      />
      <path
        d="M72 40C78 34 80 24 74 18C70 24 68 32 72 40Z"
        fill="#34D399"
      />
    </svg>

    <h1
      className="font-display text-5xl sm:text-6xl md:text-7xl font-black tracking-wider text-transparent bg-clip-text bg-gradient-to-b from-amber-200 via-amber-400 to-amber-600 drop-shadow-[0_6px_18px_rgba(0,0,0,0.85)]"
      style={{ textWrap: 'balance' }}
    >
      JUNGLE RUSH
    </h1>
    <p className="mt-1.5 text-xs sm:text-sm tracking-[0.22em] uppercase text-emerald-200/90 font-semibold drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
      Ancient Temple Endless Runner
    </p>
  </div>
);
