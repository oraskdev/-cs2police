/** True for giveaways whose title marks them as a Christmas / winter promotion. */
export const isSeasonal = (title: string) => /christmas|xmas|winter|holiday/i.test(title);

function Flake({ size, className }: { size: number; className: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" className={`absolute ${className}`}>
      <path d="M12 2v20M3.34 7l17.32 10M3.34 17 20.66 7" />
      <path d="M12 5.500 9.800 3.800M12 5.500l2.200-1.700M12 18.500l-2.200 1.700M12 18.500l2.200 1.700M6.370 8.750 3.800 9.800M6.370 8.750 6 6M17.630 15.250l2.570-1.050M17.630 15.250 18 18M6.370 15.250 3.800 14.200M6.370 15.250 6 18M17.630 8.750l2.570 1.050M17.630 8.750 18 6" />
    </svg>
  );
}

/**
 * Restrained seasonal decoration: a few faint line-drawn snowflakes in brand blue. Purely decorative, absolutely
 * positioned inside a `relative overflow-hidden` parent, so it takes no space and cannot shift the layout.
 */
export function Snowflakes() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden text-blue-2">
      <Flake size={56} className="right-[6%] top-3 opacity-[.16]" />
      <Flake size={28} className="right-[22%] top-10 opacity-[.12]" />
      <Flake size={36} className="left-[46%] bottom-4 hidden opacity-[.1] md:block" />
      <Flake size={20} className="right-[12%] bottom-6 opacity-[.14]" />
    </div>
  );
}
