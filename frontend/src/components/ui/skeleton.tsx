import { ShimmerSkeleton } from "@/components/motion/MotionPrimitives";
import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return <ShimmerSkeleton className={className} />;
}

export function Separator({ className }: { className?: string }) {
  return <div role="separator" className={cn("h-px w-full bg-border", className)} />;
}
