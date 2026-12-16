import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { tint } from '../lib/palette';

export function PageHeader({ eyebrow, title, children }: { eyebrow?: string; title: ReactNode; children?: ReactNode }) {
  return (
    <header className="page-head">
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h1 className="page-title">{title}</h1>
      {children && <div className="page-lede">{children}</div>}
    </header>
  );
}

export function Panel({
  title,
  sub,
  actions,
  children,
  className = '',
  flush = false,
}: {
  title?: ReactNode;
  sub?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  flush?: boolean;
}) {
  return (
    <section className={`panel ${flush ? 'is-flush' : ''} ${className}`}>
      {(title || actions) && (
        <header className="panel-head">
          <div className="panel-titles">
            {title && <h2 className="panel-title">{title}</h2>}
            {sub && <p className="panel-sub">{sub}</p>}
          </div>
          {actions && <div className="panel-actions">{actions}</div>}
        </header>
      )}
      <div className={flush ? '' : 'panel-body'}>{children}</div>
    </section>
  );
}

export function KpiTile({
  label,
  value,
  hint,
  href,
  size = 'lg',
}: {
  label: string;
  value: string;
  hint?: ReactNode;
  href?: string;
  size?: 'lg' | 'md';
}) {
  const inner = (
    <>
      <p className="kpi-label">{label}</p>
      <p className={`kpi-value kpi-value--${size}`}>{value}</p>
      {hint && <p className="kpi-hint">{hint}</p>}
    </>
  );
  return href ? (
    <a className="kpi" href={href}>
      {inner}
    </a>
  ) : (
    <div className="kpi">{inner}</div>
  );
}

export function Chip({
  active = false,
  onClick,
  children,
  color,
  title,
  count,
}: {
  active?: boolean;
  onClick?: () => void;
  children: ReactNode;
  color?: string;
  title?: string;
  count?: number;
}) {
  const style = color ? ({ '--chip': color } as CSSProperties) : undefined;
  return (
    <button
      type="button"
      className={`chip ${active ? 'is-active' : ''} ${color ? 'is-tinted' : ''}`}
      style={style}
      aria-pressed={onClick ? active : undefined}
      onClick={onClick}
      title={title}
    >
      {children}
      {count !== undefined && <span className="chip-count">{count}</span>}
    </button>
  );
}

export function Badge({ color, children, title, className = '' }: { color: string; children: ReactNode; title?: string; className?: string }) {
  return (
    <span className={`badge ${className}`} style={{ background: tint(color), color }} title={title}>
      {children}
    </span>
  );
}

export function Legend({ items }: { items: { label: string; color: string; href?: string }[] }) {
  return (
    <ul className="legend">
      {items.map((item) => (
        <li key={item.label}>
          {item.href ? (
            <a className="legend-item" href={item.href} title="Filter deals">
              <span className="dot" style={{ background: item.color }} />
              {item.label}
            </a>
          ) : (
            <span className="legend-item">
              <span className="dot" style={{ background: item.color }} />
              {item.label}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

export function SourceLink({ url, name }: { url?: string | null; name?: string | null }) {
  if (!url) return null;
  return (
    <a className="source" href={url} target="_blank" rel="noopener noreferrer">
      {name ?? 'Source'}
      <span className="source-arrow" aria-hidden="true">
        ↗
      </span>
    </a>
  );
}

export function Empty({ title, hint, action }: { title: string; hint?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <p className="empty-title">{title}</p>
      {hint && <p className="empty-hint">{hint}</p>}
      {action && <div className="empty-action">{action}</div>}
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
  return (
    <label className="searchbox">
      <span className="searchbox-icon" aria-hidden="true">
        ⌕
      </span>
      <input
        type="search"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        aria-label={placeholder}
      />
    </label>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  width = 560,
  className = '',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  width?: number;
  className?: string;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    const { overflow, paddingRight } = document.body.style;
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    if (scrollbar > 0) document.body.style.paddingRight = `${scrollbar}px`;
    closeRef.current?.focus();
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      document.body.style.paddingRight = paddingRight;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className={`modal-overlay ${className}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} style={{ width }}>
        <header className="modal-head">
          <h2 className="modal-title">{title}</h2>
          <button ref={closeRef} type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <span aria-hidden="true">
              ✕
            </span>
          </button>
        </header>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}
