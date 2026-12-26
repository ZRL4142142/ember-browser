import { useEffect, useState } from 'react';
import { Globe } from 'lucide-react';
import { faviconUrlFor, hostOf } from '@/lib/url';
import { cn } from '@/lib/cn';

const GRADIENTS: [string, string][] = [
  ['#FF8A3D', '#C2410C'],
  ['#FBBF24', '#B45309'],
  ['#FB7185', '#9F1239'],
  ['#A78BFA', '#5B21B6'],
  ['#38BDF8', '#075985'],
  ['#34D399', '#065F46'],
];

function hashText(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i += 1) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h;
}

interface FaviconProps {
  url: string;
  title?: string;
  size?: number;
  className?: string;
  roundedClass?: string;
}

/** 优先加载站点自身的 /favicon.ico；失败时退回品牌化首字母徽标，不请求第三方图标服务。 */
export function Favicon({ url, title, size = 18, className, roundedClass = 'rounded-[6px]' }: FaviconProps) {
  const src = url ? faviconUrlFor(url) : null;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!url) {
    return (
      <span
        style={{ width: size, height: size }}
        className={cn('inline-flex shrink-0 items-center justify-center bg-white/[0.06] text-dim', roundedClass, className)}
      >
        <Globe size={Math.round(size * 0.7)} strokeWidth={1.8} />
      </span>
    );
  }

  if (src && !failed) {
    return (
      <img
        src={src}
        alt=""
        width={size}
        height={size}
        draggable={false}
        onError={() => setFailed(true)}
        className={cn('shrink-0 object-contain', roundedClass, className)}
        style={{ width: size, height: size }}
      />
    );
  }

  const host = hostOf(url) || url;
  const letter = (title || host).trim().replace(/^www\./i, '').slice(0, 1).toUpperCase() || 'E';
  const [from, to] = GRADIENTS[hashText(host) % GRADIENTS.length];
  return (
    <span
      style={{
        width: size,
        height: size,
        fontSize: Math.max(8, Math.round(size * 0.52)),
        backgroundImage: 'linear-gradient(135deg, ' + from + ', ' + to + ')',
      }}
      className={cn('inline-flex shrink-0 items-center justify-center font-bold leading-none text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]', roundedClass, className)}
    >
      {letter}
    </span>
  );
}
