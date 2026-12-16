import React from "react";

export interface BrandLogoProps {
  size?: "sm" | "md" | "lg";
  showWordmark?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: 28,
  md: 34,
  lg: 44,
};

/**
 * Unique CoFounder.AI geometric emblem: interlocking Founder C-Vector and AI A-Fulcrum
 * anchored by a central gold diamond node inside a chamfered obsidian monolith.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = "md",
  showWordmark = true,
  className = "",
}) => {
  const px = SIZE_MAP[size];
  const gradId = React.useId();

  return (
    <span className={`inline-flex items-center gap-3 shrink-0 group ${className}`}>
      <svg
        width={px}
        height={px}
        viewBox="0 0 48 48"
        fill="none"
        aria-hidden="true"
        className="shrink-0 transition-transform duration-300 group-hover:scale-[1.04]"
      >
        <defs>
          <linearGradient
            id={`${gradId}-gold`}
            x1="6"
            y1="6"
            x2="42"
            y2="42"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#F6E09B" />
            <stop offset="50%" stopColor="#C9A84C" />
            <stop offset="100%" stopColor="#8A6B25" />
          </linearGradient>
          <linearGradient
            id={`${gradId}-ivory`}
            x1="12"
            y1="10"
            x2="36"
            y2="38"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#FBF7EF" />
            <stop offset="100%" stopColor="#D4CFC4" stopOpacity="0.72" />
          </linearGradient>
        </defs>

        <path
          d="M11 3H37L45 11V37L37 45H11L3 37V11L11 3Z"
          fill="#0D0D0B"
          stroke={`url(#${gradId}-gold)`}
          strokeWidth="1.6"
          strokeOpacity="0.82"
        />
        <path
          d="M12.5 6H35.5L42 12.5V35.5L35.5 42H12.5L6 35.5V12.5L12.5 6Z"
          stroke="#C9A84C"
          strokeOpacity="0.2"
          strokeWidth="1"
        />
        <path
          d="M23 13C16.9249 13 12 17.9249 12 24C12 30.0751 16.9249 35 23 35"
          stroke={`url(#${gradId}-ivory)`}
          strokeWidth="3"
          strokeLinecap="square"
        />
        <path
          d="M25 13L35.5 34.5H28.5L25 26.8"
          stroke={`url(#${gradId}-gold)`}
          strokeWidth="3"
          strokeLinecap="square"
          strokeLinejoin="miter"
        />
        <path
          d="M18.5 24H29.5"
          stroke={`url(#${gradId}-gold)`}
          strokeWidth="2.2"
        />
        <polygon points="24,19.5 27.5,24 24,28.5 20.5,24" fill="#E8C97A" />
      </svg>

      {showWordmark && (
        <span className="inline-flex items-baseline leading-none tracking-tight">
          <span className="text-[#fbf7ef] font-display font-semibold text-[18px]">
            co
          </span>
          <span className="text-[#e8c97a] font-display font-extrabold text-[19px] tracking-[-0.02em]">
            founder
          </span>
          <span className="text-[#c9a84c] font-mono font-semibold text-[13px] ml-0.5">
            .ai
          </span>
        </span>
      )}
    </span>
  );
};
