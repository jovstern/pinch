import type { ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import { cn } from "../../lib/cn.ts";

// shadcn/ui's Button (D26), on Pinch's tokens: 44 px tall for touch, body-size text, and the
// global focus ring (globals.css). One look per kind of action, so every button and button-like
// link matches. An unavailable one (aria-disabled) doesn't answer hover or a press, and is faded.
// A pending one (aria-busy: Logging in…, Saving…) is unavailable too, but keeps its full colour,
// so its label stays readable (faded, it fell to 2.9:1), with the progress cursor.
// Where Pinch departs from shadcn: at least 44 px, not exactly, and no nowrap, so a long label
// (a running timer, text zoom, a 320 px screen) wraps instead of spilling out.
const buttonVariants = cva(
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-control px-4 font-semibold disabled:not-aria-busy:opacity-60 aria-disabled:not-aria-busy:cursor-not-allowed aria-disabled:not-aria-busy:opacity-60 aria-busy:cursor-progress",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground hover:not-aria-disabled:bg-primary/90 active:not-aria-disabled:bg-primary/80",
        // A fill, not a bordered box (plan §6: depth from surfaces, not lines).
        secondary:
          "bg-secondary text-secondary-foreground hover:not-aria-disabled:bg-border active:not-aria-disabled:bg-border/70",
        // The exception to that: an action that sits over or beside other controls (Write a
        // recipe, floating over the list), so "Pinch it" stays the one filled button (pass-02 §13).
        outline:
          "border border-input bg-background hover:not-aria-disabled:bg-secondary active:not-aria-disabled:bg-border",
        // No surface until hovered: a small tool beside a field (Paste).
        ghost: "hover:not-aria-disabled:bg-secondary active:not-aria-disabled:bg-border",
        // An icon alone, inside another control (the paste box's picture button): no surface even
        // when hovered, which would break the box; the icon itself turns the brand colour.
        icon: "text-muted-foreground hover:not-aria-disabled:text-primary active:not-aria-disabled:text-primary/80",
        // A quiet action, read as a link (the language switch, an (i)): no surface at all.
        link: "text-primary underline underline-offset-4 hover:not-aria-disabled:decoration-2",
        // Only for what can't be undone.
        destructive:
          "bg-destructive text-destructive-foreground hover:not-aria-disabled:bg-destructive/90 active:not-aria-disabled:bg-destructive/80",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

type ButtonProps = ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    // Render the child instead (a Link, a Radix trigger) with these styles (Radix Slot).
    asChild?: boolean;
  };

export function Button({ className, variant, asChild = false, ...props }: ButtonProps) {
  const Component = asChild ? Slot.Root : "button";
  return <Component className={cn(buttonVariants({ variant }), className)} {...props} />;
}
