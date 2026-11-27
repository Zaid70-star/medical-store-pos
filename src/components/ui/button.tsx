import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer',
  {
    variants: {
      variant: {
        default:
          'bg-[#059669] text-white shadow-sm hover:bg-[#047857] border border-transparent',
        secondary:
          'bg-white text-slate-700 border border-slate-200 shadow-xs hover:bg-slate-50 hover:text-slate-900',
        yellow:
          'bg-teal-50 text-teal-800 border border-teal-200 hover:bg-teal-100',
        dark:
          'bg-slate-900 text-white shadow-sm hover:bg-slate-800 border border-transparent',
        emerald:
          'bg-emerald-600 text-white shadow-sm hover:bg-emerald-700 border border-transparent',
        destructive:
          'bg-red-600 text-white shadow-sm hover:bg-red-700 border border-transparent',
        ghost:
          'border border-transparent bg-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900',
        outline:
          'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 hover:text-slate-900',
      },
      size: {
        default: 'min-h-[40px] px-4 py-2 text-sm rounded-lg',
        sm: 'min-h-[36px] px-3 py-1.5 text-xs rounded-lg',
        lg: 'min-h-[46px] px-5 py-2.5 text-[15px] rounded-xl',
        icon: 'h-10 w-10 rounded-lg',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';
