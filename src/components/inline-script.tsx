/**
 * Renders a script that runs while the HTML is parsed (hard navigations only). On the client the
 * type switches to text/plain, so React does not warn and the script never runs twice
 * (node_modules/next/dist/docs/01-app/02-guides/preventing-flash-before-hydration.md).
 * This and the markdown renderer are the only places allowed to use dangerouslySetInnerHTML.
 */
export function InlineScript({ html }: { html: string }) {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
