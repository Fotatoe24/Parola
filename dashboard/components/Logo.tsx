export function Logo({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M13 12h6l1.5 14h-9z" fill="currentColor" />
      <rect x="12.5" y="7" width="7" height="4" rx="1" fill="currentColor" />
      <path d="M20.5 8.2 29 5.5v7l-8.5-2.3z" fill="currentColor" opacity=".35" />
      <path d="M11.5 8.2 3 5.5v7l8.5-2.3z" fill="currentColor" opacity=".35" />
    </svg>
  );
}
