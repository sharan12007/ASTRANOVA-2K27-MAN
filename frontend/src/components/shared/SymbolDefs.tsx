/** The Astranova emblem (A + star + orbit + split ring) as a reusable <symbol id="sym">. */
export function SymbolDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        <linearGradient id="silvS" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset=".55" stopColor="#c7d0d4" />
          <stop offset="1" stopColor="#77848a" />
        </linearGradient>
        <symbol id="sym" viewBox="0 0 200 200">
          <path d="M92 15.4 A85 85 0 0 0 92 184.6" fill="none" stroke="url(#silvS)" strokeWidth="8" />
          <path d="M108 15.4 A85 85 0 0 1 108 184.6" fill="none" stroke="#4ef0b4" strokeWidth="8" />
          <path d="M100 18 L162 172 L141 160 L100 64 L59 160 L38 172 Z" fill="url(#silvS)" />
          <ellipse
            cx="100"
            cy="124"
            rx="62"
            ry="13"
            transform="rotate(-14 100 124)"
            fill="none"
            stroke="#4ef0b4"
            strokeWidth="4"
          />
          <path d="M100 96 L104 119 L126 123 L104 127 L100 166 L96 127 L74 123 L96 119 Z" fill="#c9ffe9" />
        </symbol>
      </defs>
    </svg>
  );
}

/** Inline emblem that references the symbol above. */
export function Emblem() {
  return (
    <svg>
      <use href="#sym" />
    </svg>
  );
}
