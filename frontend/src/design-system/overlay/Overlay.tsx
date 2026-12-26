import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { cx } from '@/lib/utils/cx';
import { Button } from '../button/Button';
import { Checkbox, Field, Textarea } from '../form/Form';
import { Icon } from '../icons/Icon';

export type DialogTone = 'neutral' | 'bad' | 'warn' | 'ok' | 'brand';
const TONE_STYLE: Record<DialogTone, CSSProperties | undefined> = {
  neutral: { background: 'var(--neutral-soft)' },
  bad: { background: 'var(--bad-soft)', color: 'var(--bad)' },
  warn: { background: 'var(--warn-soft)', color: 'var(--warn)' },
  ok: { background: 'var(--ok-soft)', color: 'var(--ok)' },
  brand: { background: 'var(--brand-soft)', color: 'var(--brand)' },
};

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  tone?: DialogTone;
  children?: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  closeLabel: string;
  /** block Escape/backdrop close while a request is in flight */
  busy?: boolean;
}

/** Native <dialog>: focus trap, Escape and top-layer stacking for free. */
export function Modal({ open, onClose, title, description, icon, tone = 'neutral', children, footer, wide, closeLabel, busy }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  if (!open) return null;
  return (
    <dialog
      ref={ref}
      className={cx('modal', wide && 'wide')}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="modal-h">
        {icon && (
          <span className="ib" style={TONE_STYLE[tone]} aria-hidden>
            {icon}
          </span>
        )}
        <div style={{ flex: 1 }}>
          <h3 id={titleId}>{title}</h3>
          {description && (
            <p id={descId} className="muted" style={{ margin: '6px 0 0', fontSize: 13 }}>
              {description}
            </p>
          )}
        </div>
        <button type="button" className="ib" aria-label={closeLabel} onClick={onClose} disabled={busy}>
          <Icon name="x" />
        </button>
      </div>
      {children && <div className="modal-b grid" style={{ gap: 14 }}>{children}</div>}
      {footer && <div className="modal-f">{footer}</div>}
    </dialog>
  );
}

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  tone?: DialogTone;
  confirmLabel: string;
  cancelLabel: string;
  closeLabel: string;
  confirmVariant?: 'primary' | 'danger' | 'brand';
  /** a reason is mandatory for irreversible/destructive actions where the business rule needs one */
  reason?: { label: string; help?: string; placeholder?: string; requiredMessage: string };
  /** explicit acknowledgement checkbox */
  acknowledgement?: string;
  busy?: boolean;
  children?: ReactNode;
  error?: ReactNode;
}

/** Confirmation for irreversible actions, with optional reason and acknowledgement (blueprint §10). */
export function ConfirmDialog({
  open, onClose, onConfirm, title, description, icon, tone = 'neutral', confirmLabel, cancelLabel, closeLabel,
  confirmVariant = 'primary', reason, acknowledgement, busy, children, error,
}: ConfirmDialogProps) {
  const [text, setText] = useState('');
  const [ack, setAck] = useState(false);
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (open) {
      setText('');
      setAck(false);
      setTouched(false);
    }
  }, [open]);
  const reasonMissing = !!reason && text.trim().length === 0;
  const blocked = reasonMissing || (!!acknowledgement && !ack);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      icon={icon}
      tone={tone}
      closeLabel={closeLabel}
      busy={busy}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button
            variant={confirmVariant}
            loading={busy}
            disabled={blocked && touched}
            onClick={() => {
              setTouched(true);
              if (!blocked) onConfirm(text.trim());
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
      {reason && (
        <Field label={reason.label} required help={reason.help} error={touched && reasonMissing ? reason.requiredMessage : undefined}>
          {({ id, describedBy, invalid }) => (
            <Textarea
              id={id}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              value={text}
              placeholder={reason.placeholder}
              onChange={(e) => setText(e.target.value)}
            />
          )}
        </Field>
      )}
      {acknowledgement && <Checkbox label={acknowledgement} checked={ack} onChange={(e) => setAck(e.target.checked)} />}
      {error}
    </Modal>
  );
}

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  label: string;
  children: ReactNode;
}
export function Drawer({ open, onClose, label, children }: DrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <>
      <div className="drawer-scrim" onClick={onClose} aria-hidden />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={label}>
        {children}
      </aside>
    </>
  );
}

/** Click/keyboard popover for metric definitions and small menus. */
const VIEWPORT_MARGIN = 8;

export function Popover({
  trigger, children, align = 'end', label,
}: { trigger: (p: { onClick: () => void; 'aria-expanded': boolean; 'aria-controls': string }) => ReactNode; children: ReactNode; align?: 'start' | 'end'; label: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const wrap = useRef<HTMLSpanElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  // Keep the panel inside the viewport (LTR and RTL): shift it sideways by the amount it would overflow.
  // Measured from layout (offsetLeft, offsetWidth), not from the animated box; `translate` composes with the
  // open animation's `transform`, so the animation is unchanged.
  useLayoutEffect(() => {
    if (!open) return;
    const fit = () => {
      const el = panel.current;
      const parent = el?.offsetParent;
      if (!el || !parent) return;
      el.style.translate = '';
      const left = parent.getBoundingClientRect().left + el.offsetLeft;
      const right = left + el.offsetWidth;
      const edge = document.documentElement.clientWidth - VIEWPORT_MARGIN;
      const dx = left < VIEWPORT_MARGIN ? VIEWPORT_MARGIN - left : right > edge ? edge - right : 0;
      if (dx) el.style.translate = `${Math.round(dx)}px 0`;
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return (
    <span className="rel" ref={wrap} style={{ display: 'inline-flex' }}>
      {trigger({ onClick: () => setOpen((o) => !o), 'aria-expanded': open, 'aria-controls': id })}
      {open && (
        <div
          ref={panel}
          id={id}
          role="dialog"
          aria-label={label}
          className="menu glass"
          style={{ padding: 14, minWidth: 'min(280px, calc(100vw - 16px))', maxWidth: 'min(340px, calc(100vw - 16px))', fontSize: 13, ...(align === 'start' ? { insetInlineStart: 0, insetInlineEnd: 'auto' } : null) }}
        >
          {children}
        </div>
      )}
    </span>
  );
}
