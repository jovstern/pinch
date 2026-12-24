import { Link } from "react-router";
import { pageLanguage } from "../../i18n.ts";
import { LanguageSwitch } from "../auth/LanguageSwitch.tsx";
import { Wordmark } from "../auth/Wordmark.tsx";
import { privacyText } from "./privacyText.ts";
import { PageHeading } from "../../components/PageHeading.tsx";

// Privacy (design §14, D55), at /privacy: what Pinch keeps, who else sees it, and how to delete
// it, for anyone, signed in or out (outside SessionGate, App.tsx). Framed as Log in is, without a
// header: the wordmark, which leads back to Pinch (Add recipe, or Log in when signed out), over
// the text, wider than Log in's card so a line stays readable, then the language switch.
export function PrivacyPage() {
  const text = privacyText[pageLanguage()];
  return (
    <main className="flex min-h-svh flex-col items-center px-4 py-10">
      <title>{`${text.title} · Pinch`}</title>
      <Link to="/" className="rounded-control">
        <Wordmark />
      </Link>
      <article className="mt-8 w-full max-w-2xl rounded-card border border-border bg-card p-6 sm:p-8">
        <PageHeading className="text-3xl font-bold tracking-tight text-balance">
          {text.title}
        </PageHeading>
        <p className="mt-4 text-pretty">{text.intro}</p>
        {text.sections.map((section) => (
          <section key={section.heading} className="mt-8">
            <h2 className="text-xl font-bold">{section.heading}</h2>
            {section.text && <p className="mt-3 text-pretty">{section.text}</p>}
            {section.items && (
              <ul className="mt-3 grid list-disc gap-2 ps-5 marker:text-text-muted">
                {section.items.map((item) => (
                  <li key={item} className="text-pretty">
                    {item}
                  </li>
                ))}
              </ul>
            )}
            {section.after && <p className="mt-3 text-pretty">{section.after}</p>}
          </section>
        ))}
      </article>
      <div className="mt-4">
        <LanguageSwitch />
      </div>
    </main>
  );
}
