/**
 * PinLoft: Markdown.
 *
 * Renders a reply's Markdown with GitHub extensions (tables, task lists, strikethrough). Raw HTML
 * in a reply is shown as text, never run, and unsafe link protocols are removed. Links open in a
 * new tab, and code blocks get a header with the language and a copy button.
 */

import { memo, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { CopyButton } from "./CopyButton.tsx";

// --- Code blocks ---
function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (node && typeof node === "object" && "props" in node)
    return textOf((node.props as { children?: ReactNode }).children);
  return "";
}

const components: Components = {
  a: ({ node: _node, children, ...props }) => (
    <a {...props} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  ),
  pre({ children }) {
    const code = textOf(children).replace(/\n$/, "");
    const className =
      (children && typeof children === "object" && "props" in children
        ? (children.props as { className?: string }).className
        : undefined) ?? "";
    const language = /language-([\w-]+)/.exec(className)?.[1] ?? "code";
    return (
      <div className="overflow-hidden rounded-xl border border-line bg-[var(--code-bg)] text-[var(--code-ink)]">
        <div className="flex items-center justify-between border-b border-white/10 py-0.5 pr-1 pl-4">
          <span className="font-mono text-xs text-white/60">{language}</span>
          <CopyButton
            text={code}
            label={`Copy ${language} code`}
            className="text-white/70 hover:bg-white/10 hover:text-white"
          />
        </div>
        <pre className="overflow-x-auto p-4 font-mono text-[0.85rem] leading-relaxed">
          {children}
        </pre>
      </div>
    );
  },
};

/**
 * A reply rendered from Markdown. Memoized so a long conversation does not re-render every reply
 * while a new one streams. Loaded on its own (see LazyMarkdown), since the first screen needs none.
 */
const Markdown = memo(function Markdown({ text }: { text: string }) {
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
      {text}
    </ReactMarkdown>
  );
});

export default Markdown;
