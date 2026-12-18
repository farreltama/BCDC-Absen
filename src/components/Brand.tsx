/** Logo BCDC (gambar ulang vektor dari logo klinik). Dekoratif bila diberi label kosong. */
const LOGO_PATHS: readonly (readonly [string, string])[] = [
  ['#22489A', 'M540 0 A540 540 0 1 1 539.9 0 Z'],
  ['#29A9E1', 'M323 272 H460 A54 54 0 0 1 460 380 H323 Z'],
  ['#29A9E1', 'M323 420 H462 A55 55 0 0 1 462 530 H323 Z'],
  ['#E8CB1E', 'M751.9 308.1 A130 130 0 1 0 751.9 491.9 L712.3 452.3 A74 74 0 1 1 712.3 347.7 Z'],
  ['#E8CB1E', 'M637 393 A11 11 0 1 1 659 393 A11 11 0 1 1 637 393 Z'],
  ['#E8CB1E', 'M667 368 A11 11 0 1 1 689 368 A11 11 0 1 1 667 368 Z'],
  ['#E8CB1E', 'M655 433 L705 391 L719 405 L669 447 Z'],
  ['#4CB262', 'M323 550 H420 A115 129 0 0 1 420 808 H323 Z'],
  ['#22489A', 'M432 688 H441 V808 H432 Z'],
  ['#22489A', 'M434 702 C402 702 372 680 366 638 C402 636 432 656 434 702 Z'],
  ['#22489A', 'M439 716 C444 682 464 664 494 661 C492 692 470 713 439 716 Z'],
  ['#CF2E8E', 'M751.9 588.1 A130 130 0 1 0 751.9 771.9 L712.3 732.3 A74 74 0 1 1 712.3 627.7 Z'],
  ['#CF2E8E', 'M668 680 A20 20 0 1 1 708 680 A20 20 0 1 1 668 680 Z'],
];

export function BcdcLogo({ size = 36, label = 'Logo BCDC' }: { size?: number; label?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 1080 1080"
      role={label ? 'img' : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
      className="shrink-0"
    >
      {LOGO_PATHS.map(([fill, d]) => (
        <path key={d} d={d} fill={fill} />
      ))}
    </svg>
  );
}
