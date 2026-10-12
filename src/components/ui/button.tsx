import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

// The Checkpoint Zero button: a bevelled key that sinks a few pixels when pressed and
// catches a light sweep on hover.
const buttonVariants = cva(
  "group/button relative isolate inline-flex shrink-0 items-center justify-center gap-2 overflow-hidden rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap outline-none transition-all duration-200 select-none before:pointer-events-none before:absolute before:inset-y-[-20%] before:left-[-60%] before:z-0 before:w-1/2 before:-skew-x-12 before:bg-gradient-to-r before:from-transparent before:via-white/30 before:to-transparent before:opacity-0 before:transition-[transform,opacity] before:duration-500 hover:before:translate-x-[310%] hover:before:opacity-100 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-45 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/40 [&>*]:relative [&>*]:z-10 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "border-white/10 bg-primary font-semibold text-primary-foreground shadow-[inset_0_1px_0_0_rgba(255,255,255,0.34),inset_0_-3px_0_0_rgba(0,0,0,0.24),0_14px_30px_-22px_color-mix(in_oklch,var(--primary)_92%,transparent),0_2px_4px_0_rgba(0,0,0,0.16)] hover:translate-y-px hover:bg-[color-mix(in_oklch,var(--primary)_92%,white)] hover:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.34),inset_0_-2px_0_0_rgba(0,0,0,0.24),0_10px_24px_-22px_color-mix(in_oklch,var(--primary)_78%,transparent),0_1px_2px_0_rgba(0,0,0,0.13)] active:translate-y-[3px] active:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.24)]",
        outline:
          "border-input bg-input/30 text-foreground shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08),inset_0_-2px_0_0_rgba(0,0,0,0.2)] before:via-foreground/10 hover:translate-y-px hover:bg-input/60 hover:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08),inset_0_-1px_0_0_rgba(0,0,0,0.2)] active:translate-y-[2px] active:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] aria-expanded:bg-input/60",
        secondary:
          "border-white/5 bg-secondary text-secondary-foreground shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08),inset_0_-2px_0_0_rgba(0,0,0,0.2)] before:via-foreground/10 hover:translate-y-px hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_6%)] active:translate-y-[2px] aria-expanded:bg-secondary",
        ghost:
          "before:hidden hover:bg-muted/60 hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground",
        destructive:
          "border-white/10 bg-destructive font-semibold text-background shadow-[inset_0_1px_0_0_rgba(255,255,255,0.22),inset_0_-3px_0_0_rgba(0,0,0,0.2),0_2px_4px_0_rgba(0,0,0,0.12)] hover:translate-y-px hover:bg-destructive/90 active:translate-y-[3px] focus-visible:border-destructive/40 focus-visible:ring-destructive/40",
        link: "overflow-visible border-0 text-primary underline-offset-4 before:hidden hover:underline",
      },
      size: {
        default:
          "h-9 gap-2 px-3.5 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        xs: "h-6 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-xs [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1.5 rounded-lg px-3 text-[13px] [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-11 gap-2 px-4 text-[15px]",
        icon: "size-9",
        "icon-xs":
          "size-6 rounded-[min(var(--radius-md),10px)] [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8 rounded-lg",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      data-sound=""
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
