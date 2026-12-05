import { cn } from "@/lib/cn";

/**
 * A real capture of the demo (scripts/capture-screenshots.mts) in the page's theme: the light
 * capture in light, the dark one in dark. Both are lazy, so the browser fetches only the one it
 * shows. Width and height reserve the space, so nothing shifts while it loads.
 */
export function Screenshot({
  src,
  alt,
  width,
  height,
  className,
}: {
  /** Paths of the two captures, already under the site's base path. */
  src: { light: string; dark: string };
  alt: string;
  width: number;
  height: number;
  className?: string;
}) {
  // Plain <img>: the static site has no image optimiser, and the captures are already WebP.
  const image = (path: string, visibility: string) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={path}
      alt={alt}
      width={width}
      height={height}
      loading="lazy"
      decoding="async"
      className={cn("block h-auto w-full", visibility)}
    />
  );
  return (
    <div
      className={cn(
        "overflow-hidden rounded-dialog border border-border bg-surface shadow-3",
        className,
      )}
    >
      {image(src.light, "dark:hidden")}
      {image(src.dark, "hidden dark:block")}
    </div>
  );
}
