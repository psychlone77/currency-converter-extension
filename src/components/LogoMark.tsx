interface LogoMarkProps {
  className?: string;
}

export function LogoMark({ className = "h-5 w-5" }: LogoMarkProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 128 128"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect x="0" y="0" width="128" height="128" rx="16" fill="#111111" />
      <circle cx="64" cy="64" r="28" stroke="#F7F7F5" strokeWidth="11" />
      <line
        x1="44"
        y1="44"
        x2="29"
        y2="29"
        stroke="#F7F7F5"
        strokeWidth="11"
        strokeLinecap="butt"
      />
      <line
        x1="84"
        y1="44"
        x2="99"
        y2="29"
        stroke="#F7F7F5"
        strokeWidth="11"
        strokeLinecap="butt"
      />
      <line
        x1="44"
        y1="84"
        x2="29"
        y2="99"
        stroke="#F7F7F5"
        strokeWidth="11"
        strokeLinecap="butt"
      />
      <line
        x1="84"
        y1="84"
        x2="99"
        y2="99"
        stroke="#F7F7F5"
        strokeWidth="11"
        strokeLinecap="butt"
      />
      <circle cx="64" cy="64" r="10.5" fill="#D92D20" />
    </svg>
  );
}
