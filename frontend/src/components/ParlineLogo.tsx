interface ParlineLogoProps {
  className?: string;
}

export default function ParlineLogo({ className = "h-6 w-6" }: ParlineLogoProps) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <rect width="28" height="28" rx="7" fill="#09090B" />
      {/* Dashed Par Baseline */}
      <line
        x1="5.5"
        y1="15.5"
        x2="22.5"
        y2="15.5"
        stroke="#71717A"
        strokeWidth="1.5"
        strokeDasharray="2 2"
      />
      {/* Outperforming Stock Curve */}
      <path
        d="M5.5 18.5L10.5 16L15 11.5L18.5 13L22.5 8"
        stroke="#FAFAFA"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="22.5" cy="8" r="2" fill="#FAFAFA" />
    </svg>
  );
}