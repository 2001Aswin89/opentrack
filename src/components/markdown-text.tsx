"use client";

import { CheckSquareIcon, SquareIcon } from "@phosphor-icons/react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

import { t } from "@/lib/i18n";

/**
 * Task descriptions written in Markdown (LLD-frontend 4.5 and 13; TEST-PLAN S13-01, S13-02):
 * headings, emphasis, lists, task lists, tables, quotes, code and links. Raw HTML is shown as
 * text, never rendered (react-markdown's default without rehype-raw; a test guards it). Unsafe
 * link schemes (`javascript:`) are dropped by react-markdown; links open in a new tab without
 * access to this page; images are shown as links, so reading a description never loads anything
 * from elsewhere. React builds the elements, so no raw HTML is ever inserted into the page.
 */

const LINK = { target: "_blank", rel: "noopener noreferrer nofollow" } as const;
const LINK_CLASS =
  "text-accent underline underline-offset-2 transition-feedback hover:text-accent-strong";

// Headings start at h3: the drawer's own headings are h2 (the task) and h3 (its sections).
const components: Components = {
  h1: ({ children }) => <h3 className="text-lg font-semibold text-fg">{children}</h3>,
  h2: ({ children }) => <h4 className="text-md font-semibold text-fg">{children}</h4>,
  h3: ({ children }) => <h5 className="text-sm font-semibold text-fg">{children}</h5>,
  h4: ({ children }) => <h6 className="text-sm font-semibold text-fg">{children}</h6>,
  h5: ({ children }) => <h6 className="text-sm font-semibold text-fg">{children}</h6>,
  h6: ({ children }) => <h6 className="text-sm font-semibold text-fg">{children}</h6>,
  a: ({ href, children }) => (
    <a href={href} {...LINK} className={LINK_CLASS}>
      {children}
    </a>
  ),
  img: ({ src, alt }) =>
    typeof src === "string" && src ? (
      <a href={src} {...LINK} className={LINK_CLASS}>
        {alt || src}
      </a>
    ) : null,
  ul: ({ children, className }) => (
    <ul
      className={
        className?.includes("contains-task-list") ? "flex flex-col gap-1" : "list-disc ps-5"
      }
    >
      {children}
    </ul>
  ),
  ol: ({ children }) => <ol className="list-decimal ps-5">{children}</ol>,
  li: ({ children }) => <li className="[&>p]:inline">{children}</li>,
  input: ({ type, checked }) =>
    type === "checkbox" ? (
      <span className="me-1.5 inline-flex align-text-bottom text-fg-secondary">
        {checked ? (
          <CheckSquareIcon aria-hidden className="size-4 text-accent" />
        ) : (
          <SquareIcon aria-hidden className="size-4" />
        )}
        <span className="sr-only">{t(checked ? "markdown.done" : "markdown.notDone")}</span>
      </span>
    ) : null,
  blockquote: ({ children }) => (
    <blockquote className="border-s-2 border-border-strong ps-3 text-fg-secondary">
      {children}
    </blockquote>
  ),
  code: ({ children, className }) =>
    className ? (
      <code className={className}>{children}</code>
    ) : (
      <code className="rounded-chip bg-surface-muted px-1 py-0.5 font-mono text-xs">
        {children}
      </code>
    ),
  pre: ({ children }) => (
    <pre className="overflow-x-auto rounded-card bg-surface-muted p-3 font-mono text-xs [&>code]:bg-transparent">
      {children}
    </pre>
  ),
  table: ({ children }) => (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">{children}</table>
    </div>
  ),
  th: ({ children }) => (
    <th className="border border-border px-2 py-1 text-start font-medium">{children}</th>
  ),
  td: ({ children }) => <td className="border border-border px-2 py-1">{children}</td>,
  hr: () => <hr className="border-border" />,
};

export function MarkdownText({ text }: { text: string }) {
  return (
    <div className="flex flex-col gap-2 text-md break-words text-fg">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {text}
      </ReactMarkdown>
    </div>
  );
}

export default MarkdownText;
