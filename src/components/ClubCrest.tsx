import React, { useEffect, useState } from 'react';

interface ClubCrestProps {
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  crestUrl?: string;
  name?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const ClubCrest: React.FC<ClubCrestProps> = ({
  shortName,
  primaryColor,
  secondaryColor,
  crestUrl,
  name,
  size = 'md',
}) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [crestUrl]);

  const dims =
    size === 'sm' ? 'w-7 h-7 text-[10px]' : size === 'lg' ? 'w-12 h-12 text-sm' : 'w-9 h-9 text-xs';

  if (crestUrl && !imgError) {
    return (
      <div
        className={`${dims} relative shrink-0 inline-flex items-center justify-center select-none rounded-md bg-slate-900/40 p-0.5 border border-white/10`}
        title={name ?? shortName}
      >
        <img
          src={crestUrl}
          alt={name ?? shortName}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-contain drop-shadow-sm"
        />
      </div>
    );
  }

  return (
    <div
      className={`${dims} relative shrink-0 inline-flex items-center justify-center select-none font-display font-bold tracking-tight`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 40 44" className="w-full h-full drop-shadow-sm">
        <path
          d="M20 2 L37 7 V21 C37 32 28 39 20 42 C12 39 3 32 3 21 V7 Z"
          fill={primaryColor}
          stroke={secondaryColor}
          strokeWidth="2.5"
        />
        <path
          d="M20 4.5 L34.5 8.8 V20.8 C34.5 30 27 36.4 20 39.2 V4.5 Z"
          fill={secondaryColor}
          fillOpacity="0.16"
        />
      </svg>
      <span
        className="absolute inset-0 flex items-center justify-center font-display font-bold leading-none"
        style={{
          color:
            primaryColor.toLowerCase() === '#f8fafc' || primaryColor.toLowerCase() === '#ffffff'
              ? '#0F172A'
              : '#FFFFFF',
          textShadow:
            primaryColor.toLowerCase() === '#f8fafc' ? 'none' : '0 1px 2px rgba(0,0,0,0.6)',
        }}
      >
        {shortName}
      </span>
    </div>
  );
};
