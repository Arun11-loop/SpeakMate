export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <span className={`brand-lockup${compact ? " brand-lockup--compact" : ""}`}>
      <svg
        aria-hidden="true"
        className="brand-mark"
        fill="none"
        viewBox="0 0 40 40"
      >
        <rect height="36" rx="12" width="36" x="2" y="2" />
        <path d="M10.5 20h2.8M16.2 14.5v11M21.9 10.5v19M27.6 15.5v9M33.3 18h-1.8" />
        <circle cx="10.5" cy="20" r="1.25" />
      </svg>
      <span className="brand-wordmark">
        Speak<span>Mate</span>
      </span>
    </span>
  );
}
