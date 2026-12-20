import type { SVGProps } from "react";

export function TailorLogo({
  className = "h-8 w-auto",
  ...props
}: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
      {...props}
    >
      {/* Measuring tape horizontal crossbar (T top) */}
      <path
        d="M8 9H56C57.1046 9 58 9.89543 58 11V19C58 20.1046 57.1046 21 56 21H39V47C39 49.2091 37.2091 51 35 51H29C26.7909 51 25 49.2091 25 47V21H8C6.89543 21 6 20.1046 6 19V11C6 9.89543 6.89543 9 8 9Z"
        stroke="#EA580C"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />

      {/* Ruler tick marks along the top edge of the measuring tape */}
      <path
        d="M12 9V14.5M16 9V12.5M20 9V14.5M24 9V12.5M40 9V12.5M44 9V14.5M48 9V12.5M52 9V14.5"
        stroke="#EA580C"
        strokeWidth="2.2"
        strokeLinecap="round"
      />

      {/* Central sewing needle (uses currentColor for light/dark theme contrast) */}
      <path
        d="M32 5C33.8 5 35 6.8 35 9.2L33.5 55.5L32 60L30.5 55.5L29 9.2C29 6.8 30.2 5 32 5Z"
        fill="currentColor"
      />
      {/* Needle eye cutout */}
      <rect x="31" y="9" width="2" height="6.5" rx="1" fill="var(--color-surface)" />

      {/* Threaded upward career trajectory arrow */}
      <path
        d="M32 13.5C24.5 16.5 21 22 25 27.5"
        stroke="#EA580C"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M27.5 34.5C17.5 40 16.5 48.5 24 48.5C32.5 48.5 42.5 40.5 49 28.5"
        stroke="#EA580C"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M43.5 29.5L50.5 26L51.5 33.8"
        stroke="#EA580C"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
