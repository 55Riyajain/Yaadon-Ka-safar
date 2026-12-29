import { Link } from 'react-router-dom';

const VARIANTS = {
  primary: 'bg-sienna text-warm-white hover:bg-sienna-hover border border-transparent',
  secondary: 'bg-chestnut text-warm-white hover:bg-chestnut-hover border border-transparent',
  outline: 'bg-warm-white text-espresso border border-sand-strong hover:bg-parchment',
  subtle: 'bg-parchment text-umber border border-sand-border hover:bg-linen hover:text-espresso',
  danger: 'bg-warm-white text-[#B91C1C] border border-sand-border hover:bg-[#FEF2F2] hover:border-[#FECACA]',
};

const SIZES = {
  sm: 'px-3 py-1.5 text-xs rounded-md gap-1.5',
  md: 'px-4 py-2 text-sm rounded-lg gap-2',
  lg: 'px-5 py-2.5 text-sm rounded-lg gap-2',
};

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  to,
  type = 'button',
  className = '',
  disabled = false,
  onClick,
  ariaLabel,
}) {
  const baseClass = `inline-flex items-center justify-center font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${VARIANTS[variant] || VARIANTS.primary} ${SIZES[size] || SIZES.md} ${className}`;

  if (to) {
    return (
      <Link to={to} aria-label={ariaLabel} className={baseClass}>
        {children}
      </Link>
    );
  }

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      aria-label={ariaLabel}
      className={baseClass}
    >
      {children}
    </button>
  );
}

export default Button;
