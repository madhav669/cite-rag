import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost';
  children: ReactNode;
}

/**
 * Design-Guard governed Button primitive using semantic tokens.
 */
export function Button({
  variant = 'secondary',
  type = 'button',
  className = '',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`dg-btn dg-btn-${variant} ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  );
}

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  'aria-label': string;
}

/**
 * Design-Guard governed accessible Input primitive.
 */
export function Input({ className = '', ...rest }: InputProps) {
  return <input className={`dg-input ${className}`.trim()} {...rest} />;
}

export interface BadgeProps {
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'accent';
  children: ReactNode;
}

export function Badge({ tone = 'neutral', children }: BadgeProps) {
  return <span className={`dg-badge dg-badge-${tone}`}>{children}</span>;
}

export interface CardProps {
  children: ReactNode;
  className?: string;
}

export function Card({ children, className = '' }: CardProps) {
  return <section className={`dg-card ${className}`.trim()}>{children}</section>;
}
