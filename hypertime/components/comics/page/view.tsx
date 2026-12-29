"use client";
import Image from "next/image";
import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import Link from "@/components/link";
import { Story } from "@/components/story";
import { contrast } from "@/lib/accent";
import { layout, type ComicPage } from "@/lib/comics/compose";
import { PAPERS, SHAPES, type Interior } from "@/lib/comics/interior";
import { issueName, monthName, monthOf, PUBLISHER, ROLES } from "@/lib/comics/kinds";
import type { AdView, IssueReading, PinView } from "@/lib/comics/read";
import { cn } from "@/lib/utils";
import { ComicPanel } from "./panel";
import { face } from "./voices";

export type Leaf = ComicPage<AdView, PinView>;
type Vars = CSSProperties & Record<`--${string}`, string | number>;

const GUTTER = { white: "#ffffff", black: "#0a0a0d", paper: "var(--paper)", accent: "var(--accent)" };
/** The colours and fonts of one comic, for everything on its pages. */
export function houseStyle({ house, page }: Interior, shape = page.shape): Vars {
  const paper = PAPERS[page.paper].hex;
  // Ink that nobody could read on this paper is printed in black or white instead.
  const ink = contrast(house.ink, paper) >= 4.5 ? house.ink : contrast("#101018", paper) >= 4.5 ? "#101018" : "#ffffff";
  const on = (back: string) => (contrast("#ffffff", back) >= contrast("#101018", back) ? "#ffffff" : "#101018");
  return { "--accent": house.accent, "--second": house.second, "--ink": ink, "--sky": house.sky, "--paper": paper, "--gutter": GUTTER[page.gutterColor], "--on-accent": on(house.accent), "--on-second": on(house.second), "--text": SHAPES[shape].text, "--ratio": SHAPES[shape].ratio, "--radius": `${page.radius * 0.16}`, "--head": face(house.heading).fontFamily as string, "--head-fs": face(house.heading)["--fs"], "--body": face(house.body).fontFamily as string, "--body-fs": face(house.body)["--fs"] };
}

/** A long word in a big title is printed smaller, and not cut in two. */
const TITLES = ".cx-title, .cx-tease, .cx-ad h2, .cx-credits dd > span";
function fitWords(title: HTMLElement) {
  const { style } = title;
  style.fontSize = "";
  style.overflowWrap = "normal";
  style.maxWidth = "none";
  style.width = "100%";
  const room = title.offsetWidth;
  style.width = "min-content";
  for (let tries = 0; tries < 3 && title.offsetWidth > room; tries++) style.fontSize = `${(parseFloat(getComputedStyle(title).fontSize) * room * 0.99) / title.offsetWidth}px`;
  style.overflowWrap = style.maxWidth = style.width = "";
}
/** Sets the words of a panel a little smaller when they do not fit. The composer has made sure that this is seldom needed. */
export function useFit(on: boolean, key: unknown) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const titles = [...ref.current.querySelectorAll<HTMLElement>(TITLES)];
    const boxes = on ? [...ref.current.querySelectorAll<HTMLElement>("[data-fit]")] : [];
    const fit = () => {
      titles.forEach(fitWords);
      for (const box of boxes) {
        // A page with little on it is printed larger.
        let size = Number(box.dataset.fit) || 1;
        box.style.setProperty("--fit", String(size));
        while (size > (Number(box.dataset.least) || 0.5) && box.scrollHeight > box.clientHeight + 1) box.style.setProperty("--fit", String((size = Math.round((size - 0.05) * 100) / 100)));
      }
    };
    fit();
    // The words change size once their fonts are here, and a browser only fetches those when it needs them.
    document.fonts.addEventListener("loadingdone", fit);
    const seen = new ResizeObserver(fit);
    seen.observe(ref.current);
    return () => {
      document.fonts.removeEventListener("loadingdone", fit);
      seen.disconnect();
    };
  }, [on, key]);
  return ref;
}

/** One page of a comic. "loose" lets go of its shape, so that it can be read on a phone without a magnifying glass. */
export function ComicLeaf({ leaf, issue, loose, sizes = "(min-width: 900px) 620px, 100vw", ads, className, style }: { leaf: Leaf; issue: IssueReading; loose?: boolean; sizes?: string; /** Something to press in an ad, such as the button of the pull list. */ ads?: (ad: AdView) => ReactNode; className?: string; style?: CSSProperties }) {
  const { interior } = issue;
  const ref = useFit(!loose, leaf);
  const shape = leaf.kind === "panels" ? leaf.page.shape : (issue.shape ?? interior.page.shape);
  return (
    <div ref={ref} className={cn("cx-page", loose && "cx-loose", className)} data-kind={leaf.kind} data-paper={interior.page.paper} data-edge={interior.page.pageBorder} data-wide={SHAPES[shape].wide || undefined} style={{ ...houseStyle(interior, shape), ...style }}>
      <div className="cx-sheet">
        <Inside leaf={leaf} issue={issue} loose={loose} sizes={sizes} ads={ads} />
      </div>
    </div>
  );
}

function Inside({ leaf, issue, loose, sizes, ads }: { leaf: Leaf; issue: IssueReading; loose?: boolean; sizes: string; ads?: (ad: AdView) => ReactNode }) {
  const { interior } = issue;
  const name = issueName(issue.runTitle, issue.number);
  switch (leaf.kind) {
    case "cover":
      return (
        <div className="cx-cover">
          {issue.cover?.src ? <Image src={issue.cover.src} alt={`Cover of ${name}${issue.title ? `: ${issue.title}` : ""}`} fill sizes={sizes} placeholder={issue.cover.blur ? "blur" : "empty"} blurDataURL={issue.cover.blur ?? undefined} preload /> : <PlainCover title={issue.runTitle} number={issue.number} line={issue.title} />}
        </div>
      );
    case "splash":
      return <Splash issue={issue} sizes={sizes} />;
    case "recap":
      return (
        <div className="cx-prose cx-recap">
          <h2 className="cx-title">{interior.recap.heading || "Previously"}</h2>
          <div className="cx-scroll" data-fit="1.25">
            {issue.recap!.text.split(/\n{2,}/).map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
          {issue.previous?.cover?.src && (
            <span className="cx-before">
              <Image src={issue.previous.cover.src} alt={`Cover of #${issue.previous.number}`} fill sizes="240px" />
            </span>
          )}
        </div>
      );
    case "credits":
      return <Bullpen issue={issue} />;
    case "panels": {
      const { boxes, height, flows } = layout(leaf.page.shape, leaf.page.grid, interior.page.gutter);
      return (
        <div className={cn("cx-grid", flows && "cx-flows")} style={flows || loose ? undefined : ({ "--h": height } as Vars)}>
          {leaf.page.panels.map((p, i) => {
            const box = boxes[i % boxes.length];
            return <ComicPanel key={p.key} panel={p} interior={interior} place={issue.place?.art ?? null} loose={flows || loose} sizes={box.w > 60 ? sizes : "(min-width: 900px) 380px, 60vw"} style={flows || loose ? undefined : { left: `calc(var(--u) * ${box.x})`, top: `calc(var(--u) * ${box.y})`, width: `calc(var(--u) * ${box.w})`, height: `calc(var(--u) * ${box.h})` }} />;
          })}
          <span className="cx-folio">{leaf.number}</span>
        </div>
      );
    }
    case "ad":
      return <HouseAd ad={leaf.ad}>{ads?.(leaf.ad)}</HouseAd>;
    case "pinup":
      return (
        <figure className="cx-pin">
          <span className="cx-pin-art">
            <Image src={leaf.pin.picture.src} alt={leaf.pin.picture.alt || leaf.pin.caption || "Pin-up"} fill sizes={sizes} placeholder="blur" blurDataURL={leaf.pin.picture.blur} />
          </span>
          {(leaf.pin.caption || leaf.pin.credit) && (
            <figcaption>
              {leaf.pin.caption && <strong>{leaf.pin.caption}</strong>}
              {leaf.pin.credit && <span>Art: {leaf.pin.credit}</span>}
            </figcaption>
          )}
        </figure>
      );
    case "teaser":
      return (
        <div className="cx-prose cx-next">
          {(issue.next?.cover ?? issue.cover)?.src && (
            <span className="cx-next-back" aria-hidden>
              <Image src={(issue.next?.cover ?? issue.cover)!.src!} alt="" fill sizes="280px" />
            </span>
          )}
          <h2 className="cx-title">In the next issue</h2>
          <p className="cx-tease">{issue.teaser}</p>
          <p>{issue.next ? `${issueName(issue.runTitle, issue.next.number)}${issue.next.title ? `, ${issue.next.title}` : ""}` : "Coming as soon as it has been written"}</p>
        </div>
      );
    case "letters":
      return (
        <div className="cx-prose cx-letters">
          <h2 className="cx-title">Letters</h2>
          <div className="cx-scroll" data-fit="1.7" data-least="1" tabIndex={0} role="group" aria-label="Letters from readers">
            {issue.letters.map((l) => (
              <article key={l.id}>
                {l.subject && <h3>{l.subject}</h3>}
                <p className="whitespace-pre-line">{l.body}</p>
                <p className="cx-from">
                  {l.author.username}
                  {l.from && <span>{l.from}</span>}
                </p>
                {l.response && <p className="cx-reply whitespace-pre-line">{l.response}</p>}
              </article>
            ))}
          </div>
        </div>
      );
    case "soapbox": {
      const s = issue.soapbox!;
      return (
        <div className="cx-prose cx-soapbox">
          <h2 className="cx-title">{interior.soapbox.heading || "The Soapbox"}</h2>
          <div className="cx-scroll" data-fit="1.7" data-least="1" tabIndex={0} role="group" aria-label="A word from whoever makes this comic">
            {s.picture && (
              <span className="cx-soap-art">
                <Image src={s.picture.src} alt={s.picture.alt} fill sizes="240px" />
              </span>
            )}
            {s.title && <h3>{s.title}</h3>}
            <Story className="cx-story">{s.body}</Story>
            {s.signature && <p className="cx-signed">{s.signature}</p>}
          </div>
        </div>
      );
    }
  }
}

/** For a comic without a printed cover, or one whose picture a moderator has not seen yet. */
export function PlainCover({ title, number, line }: { title: string; number?: number | null; line?: string | null }) {
  return (
    <span className="cx-plain">
      <b>Σ</b>
      <strong>{title}</strong>
      {number != null && <em>#{number}</em>}
      {line && <small>{line}</small>}
      <i>{PUBLISHER}</i>
    </span>
  );
}

function Splash({ issue, sizes }: { issue: IssueReading; sizes: string }) {
  const s = issue.splash!;
  const art = <Image src={s.picture.src} alt={s.picture.alt || s.caption || "Splash page"} fill sizes={sizes} placeholder="blur" blurDataURL={s.picture.blur} style={{ objectPosition: `${s.focusX}% ${s.focusY}%` }} />;
  return (
    <div className="cx-splash" data-style={s.style}>
      <span className="cx-splash-art">{art}</span>
      <div className="cx-splash-words">
        {s.style === "SPLIT" && (
          <h2 className="cx-title">
            {issue.runTitle}
            <small>{issue.title ?? `Issue #${issue.number}`}</small>
          </h2>
        )}
        {s.caption && <p className="cx-shout">{s.caption}</p>}
      </div>
    </div>
  );
}

function Bullpen({ issue }: { issue: IssueReading }) {
  const { credits: c } = issue.interior;
  const when = issue.publishedAt ? monthName(monthOf(new Date(issue.publishedAt))) : "Not out yet";
  return (
    <div className="cx-prose cx-credits" data-style={c.style}>
      <h2 className="cx-title">{c.heading || "The Bullpen"}</h2>
      <dl data-fit="1.2">
        {issue.credits.map(({ role, names }) => (
          <div key={role}>
            <dt>{ROLES[role].line}</dt>
            <dd>
              {names.map((n, i) => (
                <span key={i}>
                  {n.name}
                  {i < names.length - 1 && <span className="sr-only">, </span>}
                </span>
              ))}
            </dd>
          </div>
        ))}
      </dl>
      <p className="cx-small">
        {issueName(issue.runTitle, issue.number)}
        {issue.title && `, “${issue.title}”`}. {when}. {issue.imprint ? `${issue.imprint} is an imprint of ${issue.publisher}. ` : `Published by ${issue.publisher}. `}Every word in it was written by the people who play here.
      </p>
    </div>
  );
}

/** Ads for things that are real: the next issue, the pull list, the letters page, and other people’s comics. */
export function HouseAd({ ad, children }: { ad: AdView; children?: ReactNode }) {
  const covers = ad.covers.filter((c) => c.cover?.src);
  return (
    <div className="cx-ad" data-ad={ad.kind}>
      {ad.waiting && <p className="cx-waiting">Only you can see this ad until a moderator has read it</p>}
      <h2>{ad.headline}</h2>
      {ad.kind === "letters" && <Envelope />}
      {ad.picture && (
        <span className="cx-ad-art">
          <Image src={ad.picture.src} alt={ad.picture.alt} fill sizes="420px" />
        </span>
      )}
      {covers.length > 0 && (
        <ul className="cx-fan" data-count={covers.length}>
          {covers.map((c) => (
            <li key={c.id}>
              {ad.kind === "others" || ad.kind === "event" ? (
                <Link href={`/comics/runs/${c.id}`}>
                  <Image src={c.cover!.src!} alt={c.title} fill sizes="240px" />
                </Link>
              ) : (
                <Image src={c.cover!.src!} alt={c.title} fill sizes="240px" />
              )}
            </li>
          ))}
        </ul>
      )}
      {ad.kind === "others" && <p className="cx-titles">{ad.covers.map((c) => c.title).join(" · ")}</p>}
      {ad.body && <p className="cx-ad-body">{ad.body}</p>}
      {children ?? (ad.href && (ad.kind === "letters" || ad.kind === "event") ? <Link href={ad.href} className="cx-ad-go">{ad.kind === "letters" ? "Write a letter" : "Start reading"}</Link> : null)}
    </div>
  );
}

const Envelope = () => (
  <svg className="cx-envelope" viewBox="0 0 220 140" aria-hidden>
    <g stroke="var(--ink)" strokeWidth="4" strokeLinejoin="round">
      <rect x="4" y="4" width="212" height="132" rx="3" fill="#fffdf5" />
      <path d="M4 6L110 84L216 6" fill="none" />
    </g>
    <g transform="rotate(6 184 30)">
      <rect x="164" y="10" width="40" height="46" fill="var(--accent)" stroke="#fffdf5" strokeWidth="3" strokeDasharray="4 3" />
      <path d="M194 24V20H174L185 32.5L174 45H194V41" fill="none" stroke="var(--on-accent)" strokeWidth="4.5" />
    </g>
    <g fill="none" stroke="var(--ink)" strokeWidth="2" opacity="0.55">
      <circle cx="150" cy="34" r="17" />
      <path d="M168 22c10-5 18 5 28 0M168 32c10-5 18 5 28 0M168 42c10-5 18 5 28 0" />
    </g>
  </svg>
);
