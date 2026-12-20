interface TailorLoaderProps {
  label?: string;
  size?: "sm" | "md";
  tone?: "ink" | "inverse";
  className?: string;
}

/**
 * Editorial sewing-stitch drafting mark fitting the Warm Print Dossier aesthetic
 * (#1C1917 ink + #C2410C vermilion). Zero spinning circles or glow effects.
 */
export function TailorLoader({
  label,
  size = "md",
  tone = "ink",
  className = "",
}: TailorLoaderProps) {
  const isSmall = size === "sm";
  const width = isSmall ? 24 : 44;
  const height = isSmall ? 12 : 20;
  const strokeMain = tone === "inverse" ? "#FFFDF8" : "#1C1917";
  const strokeMuted = tone === "inverse" ? "rgba(255,253,248,0.45)" : "#D6CEC0";
  const accent = tone === "inverse" ? "#FFFDF8" : "#C2410C";

  return (
    <span
      role="status"
      aria-live="polite"
      className={`inline-flex items-center gap-2.5 ${className}`}
    >
      <svg
        width={width}
        height={height}
        viewBox="0 0 44 20"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Top guide seam */}
        <line
          x1="2"
          y1="5"
          x2="42"
          y2="5"
          stroke={strokeMuted}
          strokeWidth="1.5"
        />
        {/* Animated stitch line */}
        <line
          x1="2"
          y1="10"
          x2="42"
          y2="10"
          stroke={strokeMain}
          strokeWidth="2"
          strokeLinecap="square"
          className="tailor-stitch"
        />
        {/* Secondary offset drafting stitch */}
        <line
          x1="2"
          y1="15"
          x2="34"
          y2="15"
          stroke={strokeMuted}
          strokeWidth="1.5"
          strokeLinecap="square"
          className="tailor-stitch-delay"
        />
        {/* Vermilion tailor needle marker */}
        <rect
          x="10"
          y="7"
          width="6"
          height="6"
          rx="1"
          fill={accent}
          className="tailor-marker"
        />
      </svg>
      {label ? (
        <span
          className={`font-mono-data ${
            isSmall ? "text-[12px]" : "text-[12px]"
          } ${tone === "inverse" ? "text-[#FFFDF8]" : "text-[var(--color-muted)]"}`}
        >
          {label}
        </span>
      ) : (
        <span className="sr-only">Loading</span>
      )}
    </span>
  );
}
