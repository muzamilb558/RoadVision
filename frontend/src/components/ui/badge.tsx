import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
  {
    variants: {
      variant: {
        default: "border-primary/45 bg-primary/22 text-primary-text",
        sage: "border-sage/35 bg-sage/14 text-sage-text",
        secondary: "border-border bg-secondary text-secondary-foreground",
        success: "border-success/30 bg-success/14 text-success-text",
        warning: "border-warning/35 bg-warning/14 text-warning-text",
        danger: "border-destructive/35 bg-destructive/14 text-destructive-text",
        info: "border-info/30 bg-info/14 text-info-text",
        muted: "border-border bg-muted/80 text-muted-foreground",
      },
    },
    defaultVariants: {
      variant: "secondary",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
