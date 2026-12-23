import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { ArrowRight, SearchX } from 'lucide-react';
import { clientColor, softColor } from '../lib/palette';
import { titleCase } from '../lib/format';

export function Card({
  children,
  className = '',
  as: Tag = 'section',
}: {
  children: ReactNode;
  className?: string;
  as?: 'section' | 'article' | 'div';
}) {
  return <Tag className={`card ${className}`.trim()}>{children}</Tag>;
}

export function Eyebrow({ children, light = false }: { children: ReactNode; light?: boolean }) {
  return <p className={`eyebrow ${light ? 'eyebrow-light' : ''}`.trim()}>{children}</p>;
}

export function CardHeader({
  eyebrow,
  title,
  subtitle,
  action,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="card-header">
      <div className="card-header-text">
        {eyebrow ? <p className="card-eyebrow">{eyebrow}</p> : null}
        <h2 className="card-title">{title}</h2>
        {subtitle ? <p className="card-subtitle">{subtitle}</p> : null}
      </div>
      {action ? <div className="card-header-action">{action}</div> : null}
    </div>
  );
}

interface SegmentedProps<T extends string> {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  size?: 'sm' | 'md';
}

export function Segmented<T extends string>({ options, value, onChange, ariaLabel, size = 'md' }: SegmentedProps<T>) {
  return (
    <div className={`segmented segmented-${size}`} role="group" aria-label={ariaLabel}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={`segmented-item ${value === option.value ? 'is-active' : ''}`.trim()}
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function ClientBadge({ client, muted = false }: { client: string; muted?: boolean }) {
  const color = clientColor(client);
  return (
    <span
      className={`client-badge ${muted ? 'is-muted' : ''}`.trim()}
      style={{ backgroundColor: softColor(color, '16'), color: muted ? undefined : color }}
    >
      <span className="client-dot" style={{ backgroundColor: color }} />
      {titleCase(client)}
    </span>
  );
}

export function EmptyState({
  icon: Icon = SearchX,
  title,
  text,
  command,
  actionLabel,
  onAction,
}: {
  icon?: LucideIcon;
  title: string;
  text: string;
  command?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="empty-state">
      <div className="empty-icon" aria-hidden="true">
        <Icon size={22} strokeWidth={1.8} />
      </div>
      <h3>{title}</h3>
      <p>{text}</p>
      {command ? <code className="empty-command">{command}</code> : null}
      {actionLabel && onAction ? (
        <button type="button" className="btn btn-outline btn-sm" onClick={onAction}>
          {actionLabel}
          <ArrowRight size={15} />
        </button>
      ) : null}
    </div>
  );
}

export function IconButton({
  label,
  children,
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; children: ReactNode }) {
  return (
    <button type="button" className={`icon-button ${className}`.trim()} aria-label={label} title={label} {...rest}>
      {children}
    </button>
  );
}

export function Divider() {
  return <hr className="divider" />;
}

export function SourceNote({ children }: { children: ReactNode }) {
  return <p className="source-note">{children}</p>;
}
