import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { cx } from '@/lib/utils/cx';
import { Icon } from '../icons/Icon';

export interface FieldProps {
  label: ReactNode;
  required?: boolean;
  /** text shown after the label for optional fields (translated by caller) */
  optionalLabel?: string;
  help?: ReactNode;
  error?: string;
  /** render-prop receives ids so the control is correctly labelled and described */
  children: (ids: { id: string; describedBy: string | undefined; invalid: boolean }) => ReactNode;
  className?: string;
  requiredLabel?: string;
}

/** Visible label, required marker, helper text and inline error (blueprint §7.2, §10). */
export function Field({ label, required, optionalLabel, help, error, children, className, requiredLabel }: FieldProps) {
  const id = useId();
  const helpId = `${id}-help`;
  const errId = `${id}-err`;
  const describedBy = [help ? helpId : '', error ? errId : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div className={cx('f', error && 'err', className)}>
      <label htmlFor={id}>
        {label}
        {required && (
          <span className="req" aria-label={requiredLabel}>
            *
          </span>
        )}
        {!required && optionalLabel && <span className="muted" style={{ fontWeight: 500, textTransform: 'none', letterSpacing: 0 }}>· {optionalLabel}</span>}
      </label>
      {children({ id, describedBy, invalid: !!error })}
      {error && (
        <span id={errId} className="emsg" role="alert">
          <Icon name="alert" /> {error}
        </span>
      )}
      {help && !error && (
        <span id={helpId} className="help">
          {help}
        </span>
      )}
    </div>
  );
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & { mono?: boolean };
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ className, mono, ...rest }, ref) {
  return <input ref={ref} className={cx('inp', mono && 'mono', className)} {...rest} />;
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select(
  { className, ...rest },
  ref,
) {
  return (
    <span className="combo" style={{ display: 'block' }}>
      <select ref={ref} className={cx('inp', className)} style={{ appearance: 'none', paddingInlineEnd: 36 }} {...rest} />
      <Icon name="chevd" />
    </span>
  );
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea(
  { className, ...rest },
  ref,
) {
  return <textarea ref={ref} className={cx('inp', className)} style={{ height: 'auto', minHeight: 92, padding: '10px 12px', resize: 'vertical', lineHeight: 1.5 }} {...rest} />;
});

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: ReactNode;
}
export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox({ label, className, ...rest }, ref) {
  return (
    <label className={cx('chk', className)}>
      <input ref={ref} type="checkbox" {...rest} />
      <span>{label}</span>
    </label>
  );
});

export interface NumberStepperProps {
  id?: string;
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  decreaseLabel: string;
  increaseLabel: string;
  invalid?: boolean;
  describedBy?: string;
}
export function NumberStepper({ id, value, onChange, min = 1, max, decreaseLabel, increaseLabel, invalid, describedBy }: NumberStepperProps) {
  const clamp = (n: number) => Math.max(min, max != null ? Math.min(max, n) : n);
  return (
    <div className="row" style={{ gap: 0, flexWrap: 'nowrap' }}>
      <button type="button" className="btn s" style={{ width: 44, padding: 0, height: 'var(--stepper-h, 42px)' }} aria-label={decreaseLabel} onClick={() => onChange(clamp(value - 1))} disabled={value <= min}>
        <Icon name="flat" />
      </button>
      <input
        id={id}
        className="inp mono"
        style={{ textAlign: 'center', maxWidth: 110 }}
        inputMode="numeric"
        value={Number.isFinite(value) ? value : ''}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onChange={(e) => {
          const n = parseInt(e.target.value.replace(/\D/g, ''), 10);
          onChange(Number.isNaN(n) ? 0 : n);
        }}
      />
      <button type="button" className="btn s" style={{ width: 44, padding: 0, height: 'var(--stepper-h, 42px)' }} aria-label={increaseLabel} onClick={() => onChange(clamp(value + 1))} disabled={max != null && value >= max}>
        <Icon name="plus" />
      </button>
    </div>
  );
}

export interface SegmentedOption<V extends string> {
  value: V;
  label: ReactNode;
}
export interface SegmentedControlProps<V extends string> {
  value: V;
  onChange: (v: V) => void;
  options: SegmentedOption<V>[];
  label: string;
  size?: 'md' | 'lg';
}
export function SegmentedControl<V extends string>({ value, onChange, options, label, size = 'md' }: SegmentedControlProps<V>) {
  return (
    <div className={cx('seg', size === 'lg' && 'lg')} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" className={o.value === value ? 'on' : undefined} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export interface RadioCardOption<V extends string> {
  value: V;
  /** severity tint for the selected tile: c critical, M major, m minor */
  sev?: 'c' | 'M' | 'm';
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  meta?: ReactNode;
}
export interface RadioCardsProps<V extends string> {
  value: V | undefined;
  onChange: (v: V) => void;
  options: RadioCardOption<V>[];
  label: string;
  invalid?: boolean;
}
export function RadioCards<V extends string>({ value, onChange, options, label, invalid }: RadioCardsProps<V>) {
  return (
    <div className="tiles" role="radiogroup" aria-label={label} aria-invalid={invalid || undefined} style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))' }}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          className={cx('tile', o.value === value && 'on', o.sev)}
          onClick={() => onChange(o.value)}
        >
          {o.icon && <span className="ti" aria-hidden>{o.icon}</span>}
          <span>
            <b>{o.title}</b>
            {o.description && <small>{o.description}</small>}
            {o.meta && <small className="mono">{o.meta}</small>}
          </span>
        </button>
      ))}
    </div>
  );
}
