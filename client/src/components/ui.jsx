import { CueChase } from './Loader.jsx';
import { TAPE } from '../lib.js';

// A button that shows a small cue chase and a verb while its request runs, and stays disabled.
export function Btn({
  variant = 'default',
  busy,
  busyLabel,
  kbd,
  disabled,
  className = '',
  children,
  ...rest
}) {
  const base =
    'inline-flex items-center justify-between gap-3 rounded-[2px] border px-3.5 py-2.5 text-left text-[13px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40';
  const look = {
    default: 'border-rule bg-panel2 text-paper hover:border-dim',
    primary: 'border-paper bg-paper text-ink hover:bg-white',
    danger: 'border-crit bg-crit/15 text-crit hover:bg-crit/25',
  }[variant];
  return (
    <button className={`${base} ${look} ${className}`} disabled={disabled || busy} {...rest}>
      <span>{busy && busyLabel ? busyLabel : children}</span>
      {busy ? (
        <CueChase small />
      ) : kbd ? (
        <kbd className="num rounded-[2px] border border-current/30 px-1.5 text-[11px] opacity-60">
          {kbd}
        </kbd>
      ) : null}
    </button>
  );
}

const SEV_COLOR = { SEV1: 'text-crit', SEV2: 'text-warn', SEV3: 'text-info' };
export function SeverityBadge({ severity, size = 'md' }) {
  const px = size === 'lg' ? 'text-5xl' : size === 'sm' ? 'text-lg' : 'text-3xl';
  return (
    <span
      className={`font-display font-extrabold leading-none tracking-wide ${px} ${SEV_COLOR[severity]}`}
    >
      {severity}
    </span>
  );
}

// Equipment code with its department's spike-tape strip.
export function Tape({ department }) {
  return (
    <span
      className="inline-block h-4 w-[5px] shrink-0"
      style={{ background: TAPE[department] || '#777' }}
    />
  );
}

const CHIP_TONE = {
  blocked: 'border-crit/60 text-crit',
  failed: 'border-crit/60 text-crit',
  degraded: 'border-warn/60 text-warn',
  live: 'border-crit/60 text-crit',
  safe: 'border-rule text-dim',
};
export function StatusChip({ status }) {
  return (
    <span
      className={`num rounded-[2px] border px-1.5 py-px text-xs ${CHIP_TONE[status] || 'border-rule text-dim'}`}
    >
      {status}
    </span>
  );
}

export function ErrorPanel({ error, onRetry }) {
  const offline = error?.code === 'NETWORK';
  return (
    <div className="enter border border-crit/60 bg-crit/10 p-5" role="alert">
      <p className="eyebrow text-crit!">
        {offline ? 'Server unreachable' : error?.code || 'Error'}
      </p>
      <p className="mt-2 text-[15px]">{error?.message || 'Something went wrong.'}</p>
      {offline && <p className="mt-1 text-sm text-dim">Start it with npm run dev, then retry.</p>}
      {onRetry && (
        <Btn className="mt-4" onClick={onRetry}>
          Retry
        </Btn>
      )}
    </div>
  );
}

export function EmptyState({ title, hint, action }) {
  return (
    <div className="enter border border-dashed border-rule p-8 text-center">
      <p className="font-display text-2xl font-semibold tracking-wide">{title}</p>
      {hint && <p className="mt-1 text-sm text-dim">{hint}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}
