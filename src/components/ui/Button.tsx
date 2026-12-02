import type {ButtonHTMLAttributes, ReactNode} from 'react';

type ButtonVariant = 'primary' | 'navy' | 'secondary' | 'ghost';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  children: ReactNode;
}

export function Button({
  variant = 'secondary',
  className = '',
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  const variantClasses: Record<ButtonVariant, string> = {
    primary:
      'bg-blue-600 text-white hover:bg-blue-700 border border-blue-600 shadow-xs disabled:bg-blue-300 disabled:border-blue-300 disabled:text-white/90',
    navy:
      'bg-[#0F1E36] text-white hover:bg-[#193054] border border-[#0F1E36] shadow-xs disabled:bg-slate-300 disabled:border-slate-300',
    secondary:
      'bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900 hover:border-slate-400 border border-slate-300 shadow-xs disabled:opacity-50',
    ghost:
      'bg-transparent text-slate-600 hover:text-[#0F1E36] hover:bg-slate-100 border border-transparent disabled:opacity-50',
  };

  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 min-h-[38px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 cursor-pointer disabled:cursor-not-allowed ${variantClasses[variant]} ${className}`.trim()}
      {...props}
    >
      {children}
    </button>
  );
}
