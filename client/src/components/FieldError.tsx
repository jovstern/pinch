import { createContext, use } from "react";
import { serverMessage } from "../lib/serverMessage.tsx";

// A form that says how many errors it has in one status line (the editor, by its Save: design
// §14) puts its fields in this, so a failed Save isn't an alert from every field at once, the
// first one read again as focus lands on it (launch audit a11y-6). Each error is still read
// with its box (aria-describedby).
export const ErrorsCounted = createContext(false);

// A field's error, announced when it appears. TanStack Form keeps a list; the first is shown,
// as it's the one to fix first. The id lets the input point to it (aria-describedby). Every one
// is a shared schema's English message, from the form's own check or the API's 400, said in the
// page's language (design §16.7).
export function FieldError({ errors, id }: { errors: unknown[]; id?: string }) {
  const counted = use(ErrorsCounted);
  const error = errors.find((message) => typeof message === "string");
  if (error === undefined) return null;
  return (
    <p id={id} role={counted ? undefined : "alert"} className="mt-1 text-sm text-danger">
      {serverMessage(error)}
    </p>
  );
}
