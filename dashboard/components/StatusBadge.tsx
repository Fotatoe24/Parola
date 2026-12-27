import { STATUS_LABEL, type Status } from "@/lib/status";

// Status never relies on color alone: each has its own icon shape plus a text label.
function Icon({ status }: { status: Status }) {
  const common = { width: 12, height: 12, viewBox: "0 0 12 12", "aria-hidden": true } as const;
  switch (status) {
    case "up":
      return (
        <svg {...common}>
          <circle cx="6" cy="6" r="6" fill="var(--status)" />
          <path d="M3.4 6.2 5.2 8 8.7 4.3" stroke="#fff" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "down":
      return (
        <svg {...common}>
          <circle cx="6" cy="6" r="6" fill="var(--status)" />
          <path d="M4 4l4 4M8 4 4 8" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case "degraded":
      return (
        <svg {...common}>
          <path d="M6 .8 11.4 10.6H.6z" fill="var(--status)" stroke="var(--status)" strokeLinejoin="round" />
          <path d="M6 4.3v3" stroke="#191919" strokeWidth="1.4" strokeLinecap="round" />
          <circle cx="6" cy="9" r=".8" fill="#191919" />
        </svg>
      );
    case "paused":
      return (
        <svg {...common}>
          <rect x="2" y="1.5" width="3" height="9" rx="1" fill="var(--status)" />
          <rect x="7" y="1.5" width="3" height="9" rx="1" fill="var(--status)" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <circle cx="6" cy="6" r="5" fill="none" stroke="var(--status)" strokeWidth="1.6" strokeDasharray="2.2 1.8" />
        </svg>
      );
  }
}

export function StatusBadge({ status }: { status: Status }) {
  return (
    <span className={`badge status-${status}`}>
      <Icon status={status} />
      {STATUS_LABEL[status]}
    </span>
  );
}
