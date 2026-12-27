import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import Link from "@/components/link";
import { remarkInk, type MdNode as Node } from "@/lib/ink";
import { cn } from "@/lib/utils";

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

/** A picture uploaded to this forum. The size after the # is ours: it holds the space open while the picture loads. */
const PICTURE = /^(\/api\/files\/[a-f0-9-]{36}\.webp)(?:#([1-9]\d{0,3})x([1-9]\d{0,3}))?$/;

function Picture({ src, alt }: { src: string; alt: string }) {
  const [, file, w, h] = src.match(PICTURE)!;
  const [width, height] = [Number(w ?? 0), Number(h ?? 0)];
  const style = width && height ? { aspectRatio: `${width}/${height}`, width: `min(100%, ${width}px, ${((34 * width) / height).toFixed(1)}rem)` } : undefined;
  // Already resized when it was uploaded, so there is nothing for next/image to save.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={file} alt={alt} loading="lazy" decoding="async" style={style} />;
}

/** Player writing and Codex text. Raw HTML is dropped, and pictures from other sites become links so posts cannot track readers. */
export function Story({ children, compact, className }: { children: string; compact?: boolean; className?: string }) {
  return (
    <div className={cn("story", compact && "compact", className)}>
      <Markdown
        remarkPlugins={[remarkGfm, remarkMentions as never, remarkInk as never]}
        components={{
          // The page already has an h1, so headings inside a post start one level down.
          h1: ({ children, className }) => <h3 className={className}>{children}</h3>,
          h2: ({ children, className }) => <h3 className={className}>{children}</h3>,
          h3: ({ children, className }) => <h4 className={className}>{children}</h4>,
          img: ({ src, alt }) => (typeof src !== "string" ? null : PICTURE.test(src) ? <Picture src={src} alt={alt ?? ""} /> : <a href={src} rel="nofollow noopener noreferrer">{alt || "Image"}</a>),
          a: ({ href = "", children }) =>
            href.startsWith("/") ? <Link href={href}>{children}</Link> : <a href={href} rel="nofollow noopener noreferrer" target="_blank">{children}</a>,
        }}
      >
        {children}
      </Markdown>
    </div>
  );
}
