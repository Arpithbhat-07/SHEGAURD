import { ShieldCheck } from 'lucide-react';

export default function Logo({ size = 'md' }) {
  const isSmall = size === 'sm';
  return (
    <span className="inline-flex items-center gap-2 select-none">
      <span
        className={`inline-flex items-center justify-center rounded-md bg-red-600 text-white ${
          isSmall ? 'h-7 w-7' : 'h-8 w-8'
        }`}
      >
        <ShieldCheck className={isSmall ? 'h-4 w-4' : 'h-5 w-5'} strokeWidth={2.25} />
      </span>
      <span
        className={`font-bold tracking-tight text-neutral-900 dark:text-neutral-100 ${
          isSmall ? 'text-base' : 'text-lg'
        }`}
      >
        SHEGUARD
      </span>
    </span>
  );
}
