interface ParlineLogoProps {
  className?: string;
  forceDark?: boolean;
}

interface ParlineBrandProps {
  size?: "sm" | "md" | "lg";
  forceDark?: boolean;
  className?: string;
}

export default function ParlineLogo({
  className = "h-6 w-8",
  forceDark = false,
}: ParlineLogoProps) {
  return (
    <svg
      viewBox="0 0 36 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {/* Solid Par Baseline */}
      <line
        x1="2"
        y1="16.5"
        x2="34"
        y2="16.5"
        stroke="#828282"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      {/* Dip-Below-Par -> Higher-Low -> Breakout Curve */}
      <path
        d="M2.2 16.2L9.4 18.8L17.8 11.4L23.2 13.8L33.4 4.8"
        className={
          forceDark
            ? "stroke-white"
            : "stroke-zinc-950 dark:stroke-white"
        }
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const SIZE_MAP = {
  sm: { icon: "h-5 w-7", text: "text-lg" },
  md: { icon: "h-6 w-8", text: "text-xl" },
  lg: { icon: "h-7 w-9", text: "text-2xl" },
};

export function ParlineBrand({
  size = "md",
  forceDark = false,
  className = "",
}: ParlineBrandProps) {
  const dims = SIZE_MAP[size];

  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <ParlineLogo className={`${dims.icon} shrink-0`} forceDark={forceDark} />
      <span
        className={`${dims.text} font-normal tracking-[-0.03em] leading-none`}
      >
        <span
          className={
            forceDark
              ? "text-zinc-400"
              : "text-zinc-500 dark:text-zinc-400"
          }
        >
          Par
        </span>
        <span
          className={
            forceDark
              ? "font-medium text-white"
              : "font-medium text-zinc-950 dark:text-white"
          }
        >
          line
        </span>
      </span>
    </span>
  );
}