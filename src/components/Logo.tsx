/** Original CS2Police shield + crosshair mark and wordmark. Not affiliated with Valve or any police body. */
export function Mark({ size = 32, className = "", hat = false }: { size?: number; className?: string; hat?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className={className} style={hat ? { overflow: "visible" } : undefined}>
      <defs>
        <linearGradient id="cs2p-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6BA6FF" />
          <stop offset="1" stopColor="#1F5FD1" />
        </linearGradient>
      </defs>
      <path d="M32 3 56 11v19c0 15.5-9.6 26-24 31C17.6 56 8 45.5 8 30V11Z" fill="#0B111B" stroke="url(#cs2p-g)" strokeWidth="3" strokeLinejoin="round" />
      <circle cx="32" cy="30" r="11" fill="none" stroke="#E6EDF7" strokeWidth="2.5" />
      <path d="M32 13v9M32 38v9M15 30h9M40 30h9" stroke="#E6EDF7" strokeWidth="2.5" strokeLinecap="round" />
      <path d="m27 30 3.6 3.6L37.5 26.500" fill="none" stroke="#428DFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      {hat && (
        <g transform="rotate(-16 24 10)">
          <path d="M9 9C11-7 28-14 41-6c7 4 10 12 11 20l-7-1c-2-7-6-10-10-6Z" fill="#E5383B" />
          <path d="M9 9C11-7 28-14 41-6c-9-3-19 2-24 13Z" fill="#B91C2C" opacity=".55" />
          <rect x="4" y="5" width="34" height="9" rx="4.5" fill="#fff" />
          <circle cx="49.500" cy="15.500" r="5" fill="#fff" />
        </g>
      )}
    </svg>
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`display font-bold tracking-tight ${className}`}>
      CS2<span className="text-blue">POLICE</span>
    </span>
  );
}
