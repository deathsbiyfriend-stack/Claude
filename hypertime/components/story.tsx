import Link from "next/link";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";

type Node = { type: string; value?: string; url?: string; children?: Node[] };
const MENTION = /(^|[^\w@/])@([A-Za-z0-9_-]{3,24})/g;

/** Turns @username into a link to that player's profile. Leaves code and existing links alone. */
function remarkMentions() {
  const walk = (node: Node) => {
    if (!node.children || node.type === "link") return;
    node.children = node.children.flatMap((child): Node[] => {
      if (child.type !== "text" || !child.value) {
        walk(child);
        return [child];
      }
      const parts: Node[] = [];
      let last = 0;
      for (const match of child.value.matchAll(MENTION)) {
        const at = match.index + match[1].length;
        parts.push({ type: "text", value: child.value.slice(last, at) }, { type: "link", url: `/u/${match[2]}`, children: [{ type: "text", value: `@${match[2]}` }] });
        last = at + match[2].length + 1;
      }
      return last === 0 ? [child] : [...parts, { type: "text", value: child.value.slice(last) }];
    });
  };
  return walk;
}

/** Player writing and Codex text. Raw HTML is dropped, and images become links so posts cannot track readers. */
export function Story({ children, compact, className }: { children: string; compact?: boolean; className?: string }) {
  return (
    <div className={cn("story", compact && "compact", className)}>
      <Markdown
        remarkPlugins={[remarkGfm, remarkMentions as never]}
        components={{
          // The page already has an h1, so headings inside a post start one level down.
          h1: ({ children }) => <h3>{children}</h3>,
          h2: ({ children }) => <h3>{children}</h3>,
          h3: ({ children }) => <h4>{children}</h4>,
          img: ({ src, alt }) => (typeof src === "string" ? <a href={src} rel="nofollow noopener noreferrer">{alt || "Image"}</a> : null),
          a: ({ href = "", children }) =>
            href.startsWith("/") ? <Link href={href}>{children}</Link> : <a href={href} rel="nofollow noopener noreferrer" target="_blank">{children}</a>,
        }}
      >
        {children}
      </Markdown>
    </div>
  );
}
