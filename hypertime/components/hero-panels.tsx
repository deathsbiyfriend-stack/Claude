"use client";
import Image from "next/image";
import { useState } from "react";
import { ATTRIBUTE_LIST } from "@/lib/attributes";
import { cn } from "@/lib/utils";
import { panelClip } from "./stat-panels";

/** The six attributes as an accordion of hero panels. Hover, focus or tap opens one. */
export function HeroPanels() {
  const [active, setActive] = useState(0);
  return (
    <ul className="flex flex-col gap-1 sm:h-[26rem] sm:flex-row sm:gap-0">
      {ATTRIBUTE_LIST.map(({ key, label, does, art }, i) => {
        const open = active === i;
        return (
          <li
            key={key}
            className="relative h-20 min-w-0 transition-[flex-grow,height] duration-500 ease-out max-sm:data-[open=true]:h-44 sm:h-full sm:flex-1 sm:data-[open=true]:flex-[2.6] [&+&]:sm:-ml-2.5"
            data-open={open}
          >
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setActive(i)}
              onMouseEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              className="group absolute inset-0 overflow-hidden text-left text-white outline-none sm:[clip-path:var(--clip)]"
              style={{ "--clip": panelClip(i, 6) } as React.CSSProperties}
            >
              <Image src={art} alt="" fill sizes="(min-width: 640px) 440px, 100vw" className={cn("object-cover transition-[filter] duration-500 max-sm:object-[50%_20%] sm:object-[50%_15%]", !open && "brightness-[.62]")} />
              <span className="absolute inset-0 bg-linear-to-t from-[#050a20]/95 via-[#050a20]/35 to-transparent to-65% group-focus-visible:ring-4 group-focus-visible:ring-white group-focus-visible:ring-inset" />
              <span className="absolute inset-x-0 bottom-0 p-3 sm:p-5 sm:pl-7">
                <span className={cn("display block origin-bottom-left text-3xl whitespace-nowrap transition-transform duration-500 sm:text-4xl", !open && "sm:-translate-y-1 sm:rotate-[-90deg] sm:translate-x-7")}>{label}</span>
                <span className={cn("block w-64 text-base leading-snug transition-opacity duration-300 sm:w-72", open ? "mt-1.5 opacity-100 delay-150" : "sr-only opacity-0")}>{does}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
