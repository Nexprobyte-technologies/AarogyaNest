import { useEffect } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Inbox, Moon, RefreshCw, Search, Sun, X } from 'lucide-react';
import { classNames, initials, toneFor } from '../lib/format.js';
import { pageList } from '../lib/usePagination.js';

export function Badge({ tone = 'gray', children, dot = false, lg = false }) {
  return (
    <span className={classNames('badge', tone, lg && 'lg')}>
      {dot && <span className="dot" />}
      {children}
    </span>
  );
}

export function StatusBadge({ status, dot = true, lg = false }) {
  return (
    <Badge tone={toneFor(status)} dot={dot} lg={lg}>
      {status}
    </Badge>
  );
}

export function Avatar({ name, size = '' }) {
  return <span className={classNames('avatar', size)}>{initials(name)}</span>;
}

export function Loading({ label = 'Loading…' }) {
  return (
    <div className="loading">
      <span className="spinner" /> {label}
    </div>
  );
}

export function ErrorBox({ message, onRetry }) {
  return (
    <div className="error-box">
      <AlertTriangle size={18} />
      <span className="grow">{message || 'Something went wrong.'}</span>
      {onRetry && (
        <button type="button" className="btn btn-sm btn-outline" onClick={onRetry}>
          <RefreshCw size={14} /> Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({ icon, title, text, action }) {
  return (
    <div className="empty">
      <div className="empty-icon">{icon || <Inbox size={24} />}</div>
      <h4>{title || 'Nothing here yet'}</h4>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder = 'Search…' }) {
  return (
    <div className="search-box">
      <Search size={16} />
      <input className="input" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
    </div>
  );
}

export function Pagination({
  page,
  pageCount,
  total,
  start,
  end,
  onPageChange,
  pageSize,
  onPageSizeChange,
  pageSizeOptions,
  label = 'items',
}) {
  if (!total) return null;
  const pages = pageList(page, pageCount);
  const go = (p) => {
    if (p >= 1 && p <= pageCount && p !== page) onPageChange?.(p);
  };

  return (
    <div className="pagination" role="navigation" aria-label="Pagination">
      <span className="pagination-info">
        Showing <b>{start}</b>–<b>{end}</b> of <b>{total}</b> {label}
      </span>
      <div className="pagination-controls">
        {onPageSizeChange && pageSizeOptions?.length > 0 && (
          <label className="pagination-size">
            Per page
            <select
              className="select"
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              aria-label="Items per page"
            >
              {pageSizeOptions.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        )}
        <button type="button" className="page-btn" onClick={() => go(1)} disabled={page <= 1} aria-label="First page" title="First page">
          <ChevronsLeft size={15} />
        </button>
        <button type="button" className="page-btn" onClick={() => go(page - 1)} disabled={page <= 1} aria-label="Previous page" title="Previous page">
          <ChevronLeft size={15} />
        </button>
        {pages.map((p, i) =>
          p === '…' ? (
            <span className="page-ellipsis" key={`gap-${i}`} aria-hidden="true">
              …
            </span>
          ) : (
            <button
              type="button"
              key={p}
              className={classNames('page-btn', p === page && 'active')}
              onClick={() => go(p)}
              aria-label={`Page ${p}`}
              aria-current={p === page ? 'page' : undefined}
            >
              {p}
            </button>
          ),
        )}
        <button type="button" className="page-btn" onClick={() => go(page + 1)} disabled={page >= pageCount} aria-label="Next page" title="Next page">
          <ChevronRight size={15} />
        </button>
        <button type="button" className="page-btn" onClick={() => go(pageCount)} disabled={page >= pageCount} aria-label="Last page" title="Last page">
          <ChevronsRight size={15} />
        </button>
      </div>
    </div>
  );
}

export function ThemeToggle({ theme, toggle }) {
  const dark = theme === 'dark';
  return (
    <button type="button" className="icon-btn" onClick={toggle} title={dark ? 'Switch to light theme' : 'Switch to dark green theme'} aria-label="Toggle theme">
      {dark ? <Sun size={17} /> : <Moon size={17} />}
    </button>
  );
}

export function Modal({ open, onClose, title, subtitle, children, footer, wide = false }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()} role="dialog" aria-modal="true" aria-label={title}>
      <div className={classNames('modal', wide && 'wide')}>
        <div className="modal-head">
          <div className="grow">
            <h3>{title}</h3>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button type="button" className="icon-btn sm" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ open, onClose, onConfirm, title = 'Please confirm', message, confirmLabel = 'Confirm', tone = 'danger', busy = false }) {
  return (
    <Modal
      open={open}
      onClose={busy ? undefined : onClose}
      title={title}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className={classNames('btn', tone === 'danger' ? 'btn-danger' : 'btn-primary')} onClick={onConfirm} disabled={busy}>
            {busy && <span className="spinner sm" />}
            {confirmLabel}
          </button>
        </>
      }
    >
      <p className="confirm-text">{message}</p>
    </Modal>
  );
}
