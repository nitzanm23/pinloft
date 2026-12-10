/**
 * PinLoft: brand mark.
 *
 * A polaroid pinned slightly askew: the picture or idea worth keeping, put up on the wall. The
 * same drawing as public/brand/mark.svg, inline so its outline follows the theme's ink color.
 */

interface MarkProps {
  size?: number;
  className?: string;
}

/**
 * The PinLoft mark. Decorative, so it is hidden from screen readers.
 */
export function Mark({ size = 28, className }: MarkProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <g transform="rotate(-9 16 17)">
        <rect
          x="6.6"
          y="6.2"
          width="18.8"
          height="22.6"
          rx="2.2"
          fill="var(--paper)"
          stroke="currentColor"
          strokeWidth="2.3"
        />
        <rect x="9.7" y="9.4" width="12.6" height="12" rx="1" fill="#0b6b61" />
        <path d="M9.7 21.4l4.4-4.6 3 3 2.2-2.1 3 3.7z" fill="#0a4f48" />
      </g>
      <circle
        cx="15.2"
        cy="5.9"
        r="3.5"
        fill="var(--sun)"
        stroke="currentColor"
        strokeWidth="2.1"
      />
    </svg>
  );
}
