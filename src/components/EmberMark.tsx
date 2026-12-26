import { useId } from 'react';

export function EmberMark({ size = 28, className }: { size?: number; className?: string }) {
  const rawId = useId();
  const id = 'ember-' + rawId.replace(/[^a-zA-Z0-9]/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="12" y1="8" x2="54" y2="58" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFC48A" />
          <stop offset="0.42" stopColor="#FF7A26" />
          <stop offset="1" stopColor="#D24A0E" />
        </linearGradient>
      </defs>
      <path
        d="M35.6 8.5c1.2 8.9-2.6 13.4-7.7 18.7-4.8 5-8.3 9.4-8.3 16.2C19.6 51.8 25.3 57 32.7 57c7.8 0 13.2-5.4 13.2-13.2 0-5.2-2.1-9-4.7-12.7 5.8 2.1 9.2 7.5 9.2 13.7 1.9-2.5 3-6 3-9.8C53.4 21.7 44.8 12.8 35.6 8.5Z"
        fill={'url(#' + id + ')'}
      />
      <path
        d="M31.7 32.6c-2.2 3.1-4.5 5.3-4.5 9.2 0 3.5 2.4 6.4 5.8 6.4 3.6 0 6-2.7 6-6.5 0-3.6-2.4-6-4.1-8.9-.8 2.7-1.7 3.9-3.2 5.4-.1-1.9 0-3.5 0-5.6Z"
        fill="#FFE4CC"
        fillOpacity="0.92"
      />
    </svg>
  );
}
