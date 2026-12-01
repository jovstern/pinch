import type { ComponentProps } from "react";
import { X } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/cn.ts";
import { Button } from "./Button.tsx";

// shadcn/ui's Dialog (D26), on Pinch's tokens: a Radix Dialog (focus kept inside, Escape, focus
// back to its trigger) in the middle of the screen at every width, the shell AlertDialog's
// questions have, with a ✕ as the Sheet's. For a small task of its own over the page (Add
// recipe's photos), where a Sheet's bottom panel would be a whole screen on a phone.
export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogTitle = DialogPrimitive.Title;
export const DialogDescription = DialogPrimitive.Description;

// busy: a task under way that the dialog waits for (its root's onOpenChange keeps it open); the
// ✕ is faded, so it's clear why it does nothing.
export function DialogContent({
  className,
  children,
  busy = false,
  ...props
}: ComponentProps<typeof DialogPrimitive.Content> & { busy?: boolean }) {
  const { t } = useTranslation();
  return (
    <DialogPrimitive.Portal>
      {/* A file dropped on the dimmed page isn't opened by the browser in place of the app. */}
      <DialogPrimitive.Overlay
        className="fixed inset-0 z-50 bg-scrim/50"
        onDragOver={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = "none";
        }}
        onDrop={(event) => {
          event.preventDefault();
        }}
      />
      <DialogPrimitive.Content
        className={cn(
          "fixed inset-x-0 top-1/2 z-50 mx-auto max-h-[85dvh] w-[min(90vw,28rem)] -translate-y-1/2 overflow-y-auto rounded-card border border-border bg-surface-raised p-6 shadow-sheet",
          className,
        )}
        {...props}
      >
        {children}
        <DialogPrimitive.Close asChild>
          <Button
            type="button"
            variant="ghost"
            aria-label={t("ui.close")}
            aria-disabled={busy}
            className="absolute end-2 top-2 px-3"
          >
            <X aria-hidden="true" className="size-5" />
          </Button>
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}
