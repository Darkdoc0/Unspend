// The Unspend mark: a U-turn (money coming back) resting on the highlighter band that marks a charge.
// Colours come from CSS (.logo-*), so the same mark works on paper and on the night desk.
export function LogoMark({ size = 28 }) {
  return (
    <svg className="logo-mark" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <rect className="logo-tile" width="64" height="64" rx="14" />
      <rect className="logo-band" x="10" y="44" width="44" height="9" />
      <path className="logo-turn" d="M42 16v17a10 10 0 0 1-20 0v-9" fill="none" strokeWidth="7" />
      <path className="logo-head" d="M13 25 22 11 31 25z" />
    </svg>
  );
}

export default function Logo() {
  return (
    <span className="logo">
      <LogoMark />
      <span className="logo-word">
        <i>Un</i>spend
      </span>
    </span>
  );
}
