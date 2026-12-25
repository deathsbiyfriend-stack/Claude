"use client";
import { Toaster as Sonner } from "sonner";

export function Toaster({ dark }: { dark: boolean }) {
  return (
    <Sonner
      theme={dark ? "dark" : "light"}
      position="top-right"
      offset={{ top: "5rem", right: "1rem" }}
      mobileOffset={{ top: "4.5rem", left: "0.75rem", right: "0.75rem" }}
      closeButton
      toastOptions={{
        classNames: {
          toast: "!rounded-md !border !border-input !bg-popover !text-popover-foreground !font-sans !shadow-[0_8px_30px_rgb(5_10_32/0.45)]",
          title: "!text-[0.9375rem] !font-bold",
          description: "!text-sm !text-muted-foreground",
          actionButton: "!bg-primary !text-primary-foreground !font-semibold !h-8 !px-3 !rounded-sm",
          success: "[&_[data-icon]]:!text-good",
          error: "[&_[data-icon]]:!text-crimson-ink",
          closeButton: "!bg-popover !border-input !text-popover-foreground",
        },
      }}
    />
  );
}
