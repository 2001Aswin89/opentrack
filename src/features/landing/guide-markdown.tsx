import { posix } from "node:path";

import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

/**
 * An install guide from docker/guides/, rendered on the site at build time (S43-03), so the site
 * and the repository show the same text. Server-only: no client code, readable without JavaScript.
 * The guide's headings move down one level under the page's own heading; links to other files of
 * the repository open them on GitHub; raw HTML is shown as text (react-markdown's default).
 */

// Long addresses written out in a guide wrap anywhere, so they never widen a phone's page.
const LINK = "text-accent underline underline-offset-2 wrap-anywhere hover:text-accent-strong";

/** A link in the guide at `guidePath`: same-page anchors stay, repository files go to GitHub. */
export function guideHref(
  href: string,
  guidePath: string,
  repositoryFile: (path: string) => string,
): string {
  if (/^(?:[a-z]+:|#)/i.test(href)) return href;
  const [path = "", anchor] = href.split("#");
  const file = posix.normalize(posix.join(posix.dirname(guidePath), path));
  return `${repositoryFile(file)}${anchor ? `#${anchor}` : ""}`;
}

function components(guidePath: string, repositoryFile: (path: string) => string): Components {
  return {
    h1: ({ children }) => (
      <h2 className="text-3xl font-semibold tracking-tight text-balance text-fg">{children}</h2>
    ),
    h2: ({ children }) => <h3 className="mt-6 text-xl font-semibold text-fg">{children}</h3>,
    h3: ({ children }) => <h4 className="mt-4 text-lg font-semibold text-fg">{children}</h4>,
    p: ({ children }) => <p className="text-md text-fg-secondary">{children}</p>,
    ul: ({ children }) => (
      <ul className="flex list-disc flex-col gap-2 pl-5 text-md text-fg-secondary">{children}</ul>
    ),
    ol: ({ children }) => (
      <ol className="flex list-decimal flex-col gap-2 pl-5 text-md text-fg-secondary">
        {children}
      </ol>
    ),
    li: ({ children }) => <li className="flex flex-col gap-3 pl-1 [&>p]:inline">{children}</li>,
    strong: ({ children }) => <strong className="font-semibold text-fg">{children}</strong>,
    a: ({ href, children }) => (
      <a href={guideHref(href ?? "", guidePath, repositoryFile)} className={LINK}>
        {children}
      </a>
    ),
    blockquote: ({ children }) => (
      <aside className="flex flex-col gap-2 rounded-card border border-border bg-accent-subtle px-5 py-4 [&_p]:text-fg">
        {children}
      </aside>
    ),
    // Focusable, so a command wider than the screen can be scrolled from the keyboard too.
    pre: ({ children }) => (
      <pre
        tabIndex={0}
        translate="no"
        className="overflow-x-auto rounded-card border border-border bg-surface-muted px-4 py-3 font-mono text-sm text-fg [&_code]:border-0 [&_code]:bg-transparent [&_code]:p-0"
      >
        {children}
      </pre>
    ),
    code: ({ children }) => (
      <code
        translate="no"
        className="rounded-control border border-border bg-surface-muted px-1 font-mono text-sm text-fg"
      >
        {children}
      </code>
    ),
  };
}

export function GuideMarkdown({
  source,
  guidePath,
  repositoryFile,
}: {
  source: string;
  /** The guide's path in the repository, for resolving its relative links. */
  guidePath: string;
  repositoryFile: (path: string) => string;
}) {
  return (
    <div className="flex flex-col gap-4">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components(guidePath, repositoryFile)}>
        {source}
      </ReactMarkdown>
    </div>
  );
}
