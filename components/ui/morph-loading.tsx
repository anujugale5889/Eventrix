import { cn } from '@/lib/utils'

type MorphLoadingProps = {
  variant?: 'morph'
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

export function UniqueLoading({
  variant = 'morph',
  size = 'md',
  className,
}: MorphLoadingProps) {
  return (
    <div
      role="status"
      aria-label="Loading"
      className={cn('morph-loading', `morph-loading-${variant}`, `morph-loading-${size}`, className)}
    >
      <span className="morph-loading-shape morph-loading-shape-0" />
      <span className="morph-loading-shape morph-loading-shape-1" />
      <span className="morph-loading-shape morph-loading-shape-2" />
      <span className="morph-loading-shape morph-loading-shape-3" />
    </div>
  )
}
