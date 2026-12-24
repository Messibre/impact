import { useId } from "react";

/** The mark in one colour, so that green stays free for "verified". The app icon has the original colours. */
export function Logo({ className = "h-9 w-9" }: { className?: string }) {
  const gap = useId();
  return (
    <svg viewBox="292 244 440 512" aria-hidden className={className}>
      <mask id={gap} maskUnits="userSpaceOnUse" x="292" y="244" width="440" height="512">
        <rect x="292" y="244" width="440" height="512" fill="#fff" />
        <path d="M480 483l32 32L626 401" fill="none" stroke="#000" strokeWidth="58" />
      </mask>
      <g fill="none" stroke="currentColor">
        <path strokeWidth="28" d="M512 277C565 318 630 343 698 349C710 520 650 665 512 726C374 665 314 520 326 349C394 343 459 318 512 277Z" />
        <g mask={`url(#${gap})`}>
          <path strokeWidth="22" d="M336 499C430 353 594 353 688 499C594 645 430 645 336 499Z" />
          <g strokeWidth="42">
            <path opacity=".35" d="M433 499A79 79 0 0 1 512 420" />
            <path opacity=".75" d="M512 420A79 79 0 0 1 591 499" />
            <path opacity=".45" d="M591 499A79 79 0 0 1 512 578" />
            <path opacity=".6" d="M512 578A79 79 0 0 1 433 499" />
          </g>
        </g>
        <path strokeWidth="26" d="M480 483l32 32L613 414" />
      </g>
    </svg>
  );
}
