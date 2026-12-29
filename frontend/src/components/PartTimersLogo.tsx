import { cn } from './UI';

export interface PartTimersLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  subtitle?: string;
  variant?: 'default' | 'dark' | 'light';
  className?: string;
}

/**
 * Simple, minimal flat monogram logo for Part-Timers.
 */
export function PartTimersLogo({
  size = 'md',
  showWordmark = true,
  subtitle,
  variant = 'default',
  className,
}: PartTimersLogoProps) {
  const sizes = {
    sm: { box: 'w-8 h-8 rounded-lg text-xs', title: 'text-base', sub: 'text-[10px]' },
    md: { box: 'w-9 h-9 rounded-xl text-sm', title: 'text-lg', sub: 'text-[11px]' },
    lg: { box: 'w-11 h-11 rounded-xl text-base', title: 'text-xl', sub: 'text-xs' },
  };

  const wordmarkColor =
    variant === 'light'
      ? 'text-white'
      : variant === 'dark'
        ? 'text-slate-950'
        : 'text-slate-900 dark:text-white';

  const subtitleColor =
    variant === 'light'
      ? 'text-slate-400'
      : 'text-slate-500 dark:text-slate-400';

  const markStyle =
    variant === 'dark'
      ? 'bg-slate-950 text-amber-400'
      : 'bg-amber-400 text-slate-950';

  return (
    <span className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <span
        className={cn(
          'inline-flex items-center justify-center font-black tracking-tight shrink-0',
          markStyle,
          sizes[size].box
        )}
        aria-hidden="true"
      >
        PT
      </span>
      {showWordmark && (
        <span className="flex flex-col leading-none">
          <span className={cn('font-extrabold tracking-tight', wordmarkColor, sizes[size].title)}>
            Part-Timers
          </span>
          {subtitle && (
            <span className={cn('font-medium mt-0.5', subtitleColor, sizes[size].sub)}>
              {subtitle}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
