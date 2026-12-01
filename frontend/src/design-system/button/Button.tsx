import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router';
import { cx } from '@/lib/utils/cx';
import { Icon } from '../icons/Icon';

/* Buttons use the design reference classes: .btn + p (primary ink) / s (secondary outline) / br (brand) / d (danger) / ds (danger outline) / g (ghost). */
export type ButtonVariant = 'primary' | 'secondary' | 'brand' | 'danger' | 'dangerOutline' | 'ghost' | 'link';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'xl';

interface CommonProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  /** Brand arrow block on the trailing edge, for the one primary forward action. */
  arrow?: boolean;
  block?: boolean;
  loading?: boolean;
  children?: ReactNode;
}

const V: Record<ButtonVariant, string> = { primary: 'p', secondary: 's', brand: 'br', danger: 'd', dangerOutline: 'ds', ghost: 'g', link: 'lnk' };

export const buttonClass = (variant: ButtonVariant = 'secondary', size: ButtonSize = 'md', block?: boolean, extra?: string) =>
  variant === 'link' ? cx('lnk', extra) : cx('btn', V[variant], size !== 'md' && size, block && 'w', extra);

function Inner({ icon, arrow, loading, children }: CommonProps) {
  return (
    <>
      {loading ? <Icon name="sync" className="spin" /> : icon}
      {children}
      {arrow && <Icon name="arrow" className="go" />}
    </>
  );
}

export type ButtonProps = CommonProps & ButtonHTMLAttributes<HTMLButtonElement>;

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', icon, arrow, block, loading, className, children, disabled, type = 'button', style, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cx(buttonClass(variant, size, block, className), loading && 'load')}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      style={block ? { width: '100%', ...style } : style}
      {...rest}
    >
      <Inner icon={icon} arrow={arrow} loading={loading}>
        {children}
      </Inner>
    </button>
  );
});

export type ButtonLinkProps = CommonProps & LinkProps;

export function ButtonLink({ variant = 'secondary', size = 'md', icon, arrow, block, className, children, style, ...rest }: ButtonLinkProps) {
  return (
    <Link className={buttonClass(variant, size, block, className)} style={block ? { width: '100%', ...style } : style} {...rest}>
      <Inner icon={icon} arrow={arrow}>
        {children}
      </Inner>
    </Link>
  );
}

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  small?: boolean;
  children: ReactNode;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, small, className, children, type = 'button', style, ...rest },
  ref,
) {
  return (
    <button ref={ref} type={type} aria-label={label} title={label} className={cx('ib', className)} style={small ? { width: 32, height: 32, ...style } : style} {...rest}>
      {children}
    </button>
  );
});
