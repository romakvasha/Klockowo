/** Корона для найгарнішої цифри: золота, з кульками-пупирцями, як на цеглинках. */
export function Crown({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 72 56" className={className} aria-hidden="true" focusable="false">
      <g stroke="#7A4B00" strokeWidth="3.4" strokeLinejoin="round">
        <path d="M11 45 L6 17 L22 28 L36 9 L50 28 L66 17 L61 45 Z" fill="#FFC21A" />
        <path d="M11 41 H61 V49 Q61 53 57 53 H15 Q11 53 11 49 Z" fill="#FFA400" />
        <circle cx="6.5" cy="14" r="4.8" fill="#FFE27A" />
        <circle cx="36" cy="7" r="5.2" fill="#FFE27A" />
        <circle cx="65.5" cy="14" r="4.8" fill="#FFE27A" />
      </g>
      <path d="M17 37 L14.5 25 L23.5 31.5" fill="none" stroke="#FFF3C4" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="36" cy="47" r="3.2" fill="#E0372C" />
      <circle cx="24" cy="47" r="2.6" fill="#2C7BE0" />
      <circle cx="48" cy="47" r="2.6" fill="#2C7BE0" />
    </svg>
  );
}
