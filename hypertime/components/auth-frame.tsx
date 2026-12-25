import Image from "next/image";
import type { ReactNode } from "react";

export function AuthFrame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="relative isolate h-full min-h-[calc(100dvh-4rem)] overflow-hidden bg-well">
      <div className="page flex min-h-[inherit] items-center py-12">
        <div className="w-full max-w-md">
          <h1 className="display mb-8 text-6xl">{title}</h1>
          {children}
        </div>
      </div>
      <div className="absolute inset-y-0 right-0 hidden w-[52%] lg:block" aria-hidden>
        <div className="absolute inset-0 bg-gold [clip-path:polygon(0_0,100%_0,100%_100%,34%_100%)]" />
        <div className="absolute inset-0 left-3.5 bg-crimson [clip-path:polygon(0_0,100%_0,100%_100%,34%_100%)]" />
        <div className="absolute inset-0 left-7 bg-[#f6e6d8] [clip-path:polygon(0_0,100%_0,100%_100%,34%_100%)]">
          <Image src="/art/league.webp" alt="" fill preload quality={88} sizes="52vw" className="object-cover object-[50%_42%]" />
        </div>
      </div>
    </div>
  );
}
