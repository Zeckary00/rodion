/**
 * The logo, as the owner drew it (public/fisclogo6.svg), with no background. It is dark: on a
 * dark background, wrap it in a light tile. Decorative: the name is always written beside it.
 */
export function Logo({ className = 'h-5 w-auto' }: { className?: string }) {
  return <img src="/fisclogo6.svg" alt="" className={`shrink-0 ${className}`} />
}
