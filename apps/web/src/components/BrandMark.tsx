'use client';

export function BrandMark({ size = 40 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <rect width="64" height="64" rx="16" fill="#FFF4C7" />
      <path d="M12 24L22 18L34 26L26 36L12 24Z" fill="#17324D" />
      <path d="M52 24L42 18L30 26L38 36L52 24Z" fill="#E4B84F" />
      <path
        d="M22 33L28 38C30 40 34 40 36 38L43 31"
        stroke="#17324D"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M25 41L29 44M32 42L36 45M39 39L42 42"
        stroke="#E4B84F"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}
