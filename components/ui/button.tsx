import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

export const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center rounded-md font-semibold whitespace-nowrap transition-all outline-none select-none focus-visible:ring-2 focus-visible:ring-[#736046] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary:
          'bg-[#1f231d] text-white hover:bg-black border border-[#1f231d] shadow-sm [&_svg]:text-white',
        secondary:
          'bg-white text-[#1f231d] border border-[#dcd7cb] hover:bg-[#f7f5f0] hover:border-[#1f231d] shadow-sm [&_svg]:text-[#1f231d]',
        success:
          'bg-[#15803d] text-white hover:bg-[#166534] border border-[#166534] shadow-sm [&_svg]:text-white',
        danger:
          'bg-[#b91c1c] text-white hover:bg-[#991b1b] border border-[#991b1b] shadow-sm [&_svg]:text-white',
        warning:
          'bg-[#fef3c7] text-[#78350f] border border-[#f59e0b] hover:bg-[#fde68a] font-bold [&_svg]:text-[#78350f]',
        ghost:
          'bg-transparent text-[#1f231d] hover:bg-[#eeeae0] border border-transparent [&_svg]:text-[#1f231d]',
        outline:
          'border border-[#dcd7cb] bg-transparent text-[#1f231d] hover:bg-[#faf9f6] [&_svg]:text-[#1f231d]',
        link: 'text-[#1f231d] underline-offset-4 hover:underline p-0 h-auto',
      },
      size: {
        default: 'h-9 px-3.5 text-xs gap-2',
        sm: 'h-8 px-2.5 text-xs gap-1.5',
        lg: 'h-11 px-5 text-sm gap-2.5',
        icon: 'size-9 p-0 flex items-center justify-center',
        'icon-sm': 'size-8 p-0 flex items-center justify-center',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'default',
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      />
    )
  }
)
Button.displayName = 'Button'
