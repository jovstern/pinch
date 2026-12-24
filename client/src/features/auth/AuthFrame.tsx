import type { ReactNode } from "react";
import { PageHeading } from "../../components/PageHeading.tsx";

// Log in, Sign up and "We couldn't reach Pinch"'s frame (design §14): the logo over a card, in the
// middle of the screen. Not the app's header: its tabs, counts and Write a recipe are a signed-in
// user's, and each would only lead back here. The footer links to the other page.
// Log in and Sign up put two quiet links below the footer, under the card: Privacy (PrivacyLink)
// and the language switch (LanguageSwitch), in their chunk. The logo is the page's: Log in and
// Sign up draw the wordmark inline (Wordmark, in their lazy chunk), SessionError, in the entry, as
// a file.
export function AuthFrame({
  title,
  tabTitle = `${title} · Pinch`,
  logo,
  children,
  footer,
  links,
}: {
  title: string;
  tabTitle?: string;
  logo: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  links?: ReactNode;
}) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center px-4 py-10">
      <title>{tabTitle}</title>
      {logo}
      <div className="mt-8 w-full max-w-sm rounded-card border border-border bg-card p-6 sm:p-8">
        <PageHeading className="text-3xl font-bold tracking-tight text-balance">
          {title}
        </PageHeading>
        {children}
      </div>
      {footer && <p className="mt-6 text-center text-text-muted">{footer}</p>}
      {links && <div className="mt-4 flex flex-wrap justify-center gap-x-2">{links}</div>}
    </main>
  );
}
