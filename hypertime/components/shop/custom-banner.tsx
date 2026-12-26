"use client";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/client";
import { BLUR } from "../avatar";
import { ImageUpload } from "../image-upload";
import { BannerButton } from "./banner-button";

/** The banner a player chooses the picture for, once they own it. A new picture goes up straight away. */
export function CustomBanner({ itemId, name, art, equipped }: { itemId: string; name: string; art: string | null; equipped: boolean }) {
  const router = useRouter();
  return (
    <div className="space-y-4">
      {art && (
        <div className="relative aspect-[3/1] overflow-hidden rounded-md bg-well">
          <Image src={art} alt="Your banner" fill sizes="(min-width: 768px) 600px, 100vw" placeholder="blur" blurDataURL={BLUR} className="object-cover" />
        </div>
      )}
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
        <ImageUpload
          kind="banner"
          required
          value={art}
          label="Upload your banner"
          onChange={async (url) => {
            try {
              await api("/api/shop/banner", { method: "PUT", json: { art: url } });
              toast.success("Your banner is on your profile");
              router.refresh();
            } catch (e) {
              toast.error(errorMessage(e));
            }
          }}
        />
        {art && <BannerButton itemId={itemId} name={name} equipped={equipped} />}
      </div>
      <p className="text-sm text-muted-foreground">Wide pictures work best, about 1600 by 600. The edges are cut off on some screens.</p>
    </div>
  );
}
