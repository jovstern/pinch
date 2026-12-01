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

export function DialogContent({
  className,
  children,
  ...props
}: ComponentProps<typeof DialogPrimitive.Content>) {
  const { t } = useTranslation();
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-scrim/50" />
      <DialogPrimitive.Content
        className={cn(
          "fixed inset-x-0 top-1/2 z-50 mx-auto max-h-[85dvh] w-[min(90vw,28rem)] -translate-y-1/2 overflow-y-auto rounded-card border border-border bg-surface-raised p-6 shadow-sheet",
          className,
        )}
        {...props}
      >
        {children}
        <DialogPrimitive.Close asChild>
          <Button variant="ghost" aria-label={t("ui.close")} className="absolute end-2 top-2 px-3">
            <X aria-hidden="true" className="size-5" />
          </Button>
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}
