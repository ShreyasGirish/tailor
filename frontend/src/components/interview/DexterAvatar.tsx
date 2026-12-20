"use client";

export type DexterState = "idle" | "speaking" | "listening" | "evaluating";

interface DexterAvatarProps {
  state: DexterState;
  elapsedSeconds: number;
  roleLabel?: string;
}

function formatTimer(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

const STATE_META: Record<DexterState, { label: string; color: string }> = {
  idle: { label: "STANDBY", color: "#A8A29E" },
  speaking: { label: "SPEAKING", color: "#C2410C" },
  listening: { label: "LISTENING", color: "#166534" },
  evaluating: { label: "REVIEWING", color: "#1D4ED8" },
};

/**
 * Vintage Braun-inspired broadcast monitor frame featuring Dexter, a calm
 * custom-illustrated editorial SVG portrait (Senior Hiring Manager).
 */
export function DexterAvatar({
  state,
  elapsedSeconds,
  roleLabel = "Senior Hiring Manager",
}: DexterAvatarProps) {
  const meta = STATE_META[state];

  return (
    <div className="overflow-hidden rounded-[6px] border-[1.5px] border-[var(--color-ink)] bg-[#1C1917] text-[#F4EFE6] shadow-[3px_3px_0px_#1C1917]">
      {/* Top Broadcast Monitor Bar */}
      <div className="flex items-center justify-between border-b border-[#3F3B36] px-4 py-2.5 font-mono-data text-[11px]">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block h-2 w-2 rounded-[1px]"
            style={{ backgroundColor: "#EA580C" }}
          />
          <span className="font-semibold tracking-[0.06em] text-[#F4EFE6]">REC / LIVE</span>
        </div>
        <span className="tracking-[0.05em] text-[#D6D3D1]">{formatTimer(elapsedSeconds)}</span>
      </div>

      {/* Screen Area */}
      <div className="relative flex flex-col items-center justify-center bg-[#EAE3D5] px-6 py-7">
        <span aria-hidden="true" className="absolute left-3 top-3 h-3 w-3 border-l-[1.5px] border-t-[1.5px] border-[#1C1917]/40" />
        <span aria-hidden="true" className="absolute right-3 top-3 h-3 w-3 border-r-[1.5px] border-t-[1.5px] border-[#1C1917]/40" />
        <span aria-hidden="true" className="absolute bottom-3 left-3 h-3 w-3 border-b-[1.5px] border-l-[1.5px] border-[#1C1917]/40" />
        <span aria-hidden="true" className="absolute bottom-3 right-3 h-3 w-3 border-b-[1.5px] border-r-[1.5px] border-[#1C1917]/40" />

        {/* Editorial SVG Illustration of Dexter */}
        <svg
          width="164"
          height="164"
          viewBox="0 0 180 180"
          fill="none"
          role="img"
          aria-label={`Dexter, ${roleLabel}, currently ${state}`}
          className="rounded-[4px] border-[1.5px] border-[#1C1917] bg-[#FFFDF8]"
        >
          <line x1="0" y1="142" x2="180" y2="142" stroke="#D6CEC0" strokeWidth="1" />
          <line x1="20" y1="20" x2="160" y2="20" stroke="#EAE3D5" strokeWidth="1" />

          {/* Tweed Jacket / Shoulders */}
          <path
            d="M28 180C28 140 54 124 90 124C126 124 152 140 152 180H28Z"
            fill="#292524"
            stroke="#1C1917"
            strokeWidth="2"
          />
          {/* Crisp shirt collar & tie */}
          <path d="M74 125L90 154L106 125H74Z" fill="#FFFDF8" stroke="#1C1917" strokeWidth="1.5" />
          <path d="M87 132H93L95 150L90 158L85 150L87 132Z" fill="#C2410C" />

          {/* Neck */}
          <rect x="78" y="106" width="24" height="22" rx="4" fill="#E8C7A8" stroke="#1C1917" strokeWidth="1.5" />

          {/* Ears */}
          <ellipse cx="56" cy="82" rx="6" ry="9" fill="#E8C7A8" stroke="#1C1917" strokeWidth="1.5" />
          <ellipse cx="124" cy="82" rx="6" ry="9" fill="#E8C7A8" stroke="#1C1917" strokeWidth="1.5" />

          {/* Head */}
          <rect
            x="58"
            y="42"
            width="64"
            height="72"
            rx="28"
            fill="#F1D5B8"
            stroke="#1C1917"
            strokeWidth="2"
          />

          {/* Silver-slate neatly parted hair */}
          <path
            d="M56 76C54 50 68 35 90 35C113 35 126 50 124 76C121 63 114 55 104 54C91 53 76 58 63 60C59 64 57 70 56 76Z"
            fill="#44403C"
            stroke="#1C1917"
            strokeWidth="1.5"
          />
          <path d="M76 42C86 38 100 39 109 45" stroke="#78716C" strokeWidth="2" strokeLinecap="round" />

          {/* Eyebrows */}
          <path d="M68 70C72 68 78 68 82 70" stroke="#292524" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M98 70C102 68 108 68 112 70" stroke="#292524" strokeWidth="2.2" strokeLinecap="round" />

          {/* Tortoiseshell editorial glasses */}
          <rect x="65" y="75" width="21" height="14" rx="3" fill="#FFFDF8" fillOpacity="0.45" stroke="#1C1917" strokeWidth="2" />
          <rect x="94" y="75" width="21" height="14" rx="3" fill="#FFFDF8" fillOpacity="0.45" stroke="#1C1917" strokeWidth="2" />
          <line x1="86" y1="81" x2="94" y2="81" stroke="#1C1917" strokeWidth="2" />

          {/* Eyes */}
          <circle cx="75.5" cy="82" r="2.5" fill="#1C1917" />
          <circle cx="104.5" cy="82" r="2.5" fill="#1C1917" />

          {/* Nose */}
          <path d="M90 82V94C90 95.5 87.5 96.5 86 96" stroke="#1C1917" strokeWidth="1.5" strokeLinecap="round" />

          {/* Mouth reacting calmly to state */}
          {state === "speaking" ? (
            <ellipse cx="90" cy="103" rx="6" ry="3.5" fill="#7C2D12" stroke="#1C1917" strokeWidth="1.2" />
          ) : state === "listening" ? (
            <path d="M82 103C86 106 94 106 98 103" stroke="#1C1917" strokeWidth="1.8" strokeLinecap="round" />
          ) : (
            <path d="M83 103.5H97" stroke="#1C1917" strokeWidth="1.8" strokeLinecap="round" />
          )}
        </svg>

        <div className="mt-4 flex h-6 items-center gap-3">
          {state === "speaking" ? (
            <div className="flex h-5 items-end gap-1" aria-hidden="true">
              {[0, 0.14, 0.28, 0.08, 0.22].map((delay, i) => (
                <span
                  key={i}
                  className="arthur-bar inline-block h-5 w-1.5 rounded-[1px] bg-[#C2410C]"
                  style={{ animationDelay: `${delay}s` }}
                />
              ))}
            </div>
          ) : state === "listening" ? (
            <div className="flex h-5 items-end gap-1" aria-hidden="true">
              {[0.1, 0.25, 0.05].map((delay, i) => (
                <span
                  key={i}
                  className="arthur-bar inline-block h-4 w-1.5 rounded-[1px] bg-[#166534]"
                  style={{ animationDelay: `${delay}s` }}
                />
              ))}
            </div>
          ) : null}
          <span
            className="rounded-[3px] border border-[#1C1917] bg-[#FFFDF8] px-2 py-0.5 font-mono-data text-[10px] font-semibold tracking-[0.06em]"
            style={{ color: meta.color === "#A8A29E" ? "#57534E" : meta.color }}
          >
            {meta.label}
          </span>
        </div>
      </div>

      {/* Bottom Braun Hardware Nameplate & Speaker Grille */}
      <div className="flex items-center justify-between border-t border-[#3F3B36] px-4 py-3">
        <div>
          <p className="font-heading text-[15px] font-semibold text-[#F4EFE6]">Dexter</p>
          <p className="font-mono-data text-[10px] text-[#A8A29E]">{roleLabel}</p>
        </div>
        <div className="grid grid-cols-5 gap-1" aria-hidden="true">
          {Array.from({ length: 10 }).map((_, i) => (
            <span key={i} className="inline-block h-1 w-1 rounded-full bg-[#57534E]" />
          ))}
        </div>
      </div>
    </div>
  );
}
