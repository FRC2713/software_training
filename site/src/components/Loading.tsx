import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

// Holds the space of a part of the page whose code is still downloading.
export function Loading({ className }: { className?: string }) {
  return (
    <div role="status">
      <span className="sr-only">Loading</span>
      <Skeleton className={cn('motion-reduce:animate-none', className)} />
    </div>
  )
}
