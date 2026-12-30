import { DEFAULT_SCHOOL_NAME, SCHOOL_LOGO_URL } from '../utils/constants';

export function BrandMark({
  className = 'h-9 w-9',
  variant = 'light',
}: {
  className?: string;
  variant?: 'light' | 'dark';
}) {
  const frameClass =
    variant === 'light'
      ? 'bg-white ring-1 ring-white/30 shadow-sm'
      : 'bg-white border border-slate-200 shadow-xs';

  return (
    <img
      src={SCHOOL_LOGO_URL}
      alt={`Logo ${DEFAULT_SCHOOL_NAME}`}
      className={`${className} rounded-full object-contain p-0.5 ${frameClass}`}
      loading="eager"
      decoding="async"
    />
  );
}
