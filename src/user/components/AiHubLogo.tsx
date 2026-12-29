import { useState } from 'react';

const BRAND_LOGO_SRC = '/assets/aistudio/logo_9c7539b1.jpg';

interface AiHubLogoProps {
  compact?: boolean;
}

export function AiHubLogo({ compact = false }: AiHubLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className={`${compact ? '' : 'desktop-auth-logo-row'} flex items-center gap-2.5 shrink-0`.trim()}>
      <div
        className={`${
          compact
            ? 'w-8 h-8 rounded-[0.5rem] border border-[var(--border)] p-0.5'
            : 'desktop-auth-logo-mark w-16 h-16 rounded-[0.75rem]'
        } ai-hub-logo-frame flex items-center justify-center shrink-0 overflow-hidden`}
      >
        {!imgFailed ? (
          <img
            src={BRAND_LOGO_SRC}
            alt="AI Hub logo"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-contain"
          />
        ) : (
          <svg
            viewBox="0 0 40 40"
            fill="none"
            aria-label="AI Hub logo"
            className="w-full h-full"
          >
            <rect width="40" height="40" rx="8" fill="#8d8d8d" />
            <circle cx="20" cy="20" r="10" stroke="#00C9B1" strokeWidth="2.5" />
            <circle cx="20" cy="20" r="3.5" fill="#00C9B1" />
            <path
              d="M20 6V10M20 30V34M6 20H10M30 20H34"
              stroke="#00C9B1"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </svg>
        )}
      </div>
      <span
        className={`font-headline font-bold text-[var(--text)] tracking-tight whitespace-nowrap shrink-0 ${
          compact
            ? 'text-[1.0625rem] leading-tight'
            : 'desktop-auth-logo-text text-[1.375rem] sm:text-[1.5rem] lg:text-[clamp(1.25rem,2.2vh,1.5rem)] leading-tight'
        }`}
      >
        AI Hub
      </span>
    </div>
  );
}
