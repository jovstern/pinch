import {
  DAILY_IMPORT_CAP,
  dailyLimitMessage,
  globalLimitMessage,
  GlobalLimitSchema,
  ImportListSchema,
  ImportSchema,
  type ImportList,
} from "@pinch/shared";
import { queryOptions, type QueryClient } from "@tanstack/react-query";
import i18next from "i18next";
import { ApiError, deleteResource, getJson, sendJson } from "../../lib/api.ts";
import { dismissImportToasts, toastCancelled } from "../../lib/toasts.tsx";

// What a 429 from sending or retrying an import says (none for any other error): the user's day's
// cap (D22), or everyone's (D30), which the API names by its code. In English, for its toast, as
// every toast (D46).
export function limitMessage(error: Error | null) {
  if (!(error instanceof ApiError && error.status === 429)) return undefined;
  return GlobalLimitSchema.safeParse(error.body).success ? globalLimitMessage : dailyLimitMessage;
}

// The same on the page, in its language (design §16.7): under the paste box, the screenshots and
// a failed card's Retry.
export function limitNote(error: Error | null) {
  const message = limitMessage(error);
  if (message === undefined) return undefined;
  return message === globalLimitMessage
    ? i18next.t("imports.globalLimit")
    : i18next.t("imports.dailyLimit", { cap: DAILY_IMPORT_CAP });
}

// My imports, newest first: few, as done ones are deleted (design §4.1). One request for all of
// them, asked again every 2 s while the worker has any of them in hand, so each one's status
// moves on screen; then it stops.
export const importListQuery = queryOptions({
  queryKey: ["imports", "list"],
  queryFn: () => getJson("/api/imports", ImportListSchema),
  refetchInterval: (query) => pollInterval(query.state.data),
  // Fresh for 2 s, so the queue that queueKnown has just fetched isn't asked for again when /
  // first renders (a second request on every load). The poll and every change's
  // invalidateQueries refetch whatever this says.
  staleTime: 2000,
});

// Before the first render of / (main.tsx): settles once the queue is in, or has failed (no
// connection, a non-OK answer such as 401 or 500), or after `ms`, whichever comes first. Never
// rejects and never waits longer, so the page is never left blank: past it, the page renders as
// usual and the queue shows when it comes.
export function queueKnown(queryClient: QueryClient, ms = 1000) {
  return Promise.race([
    queryClient.query(importListQuery).then(
      () => undefined,
      () => undefined,
    ),
    new Promise<void>((resolve) => setTimeout(resolve, ms)),
  ]);
}

export function pollInterval(list: ImportList | undefined) {
  const working = list?.items.some(
    (job) => job.status === "pending" || job.status === "processing",
  );
  return working ? 2000 : false;
}

// One import, for its review page. Asked again every 2 s while the worker has it in hand, as the
// queue is: a Review opened while the draft cooks (a reload, Back) opens it once it's ready
// (launch audit edges-10). Not after a failed ask (gone, signed out, offline): coming back to the
// tab asks again, and the poll goes on if it's still cooking.
export function importQuery(id: string) {
  return queryOptions({
    queryKey: ["imports", "detail", id],
    queryFn: () => getJson(`/api/imports/${id}`, ImportSchema),
    refetchInterval: (query) => {
      const { data, status } = query.state;
      const cooking = data?.status === "pending" || data?.status === "processing";
      return cooking && status === "success" ? 2000 : false;
    },
  });
}

// Back in the queue for three more tries (design §4.2): from a failed card or its toast. No
// body: the address says which import.
export function retryImport(id: string) {
  return sendJson("POST", `/api/imports/${id}/retry`, undefined, ImportSchema);
}

// Undo of a discard or a dismiss (D27): the import is back in the queue as it was, and the queue's
// own toast says so (useImportToasts).
export async function restoreImport(queryClient: QueryClient, id: string) {
  await sendJson("POST", `/api/imports/${id}/restore`, undefined, ImportSchema);
  await queryClient.invalidateQueries({ queryKey: importListQuery.queryKey });
}

// Undo of Pinch it: deleted, whatever the worker has got to; its draft never shows (§4.3). Its
// ready toast closes, if it got that far. Already gone (a 404: discarded or dismissed meanwhile, in
// another tab) is as good as cancelled.
export async function cancelImport(queryClient: QueryClient, id: string) {
  try {
    await deleteResource(`/api/imports/${id}`);
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 404)) throw error;
  }
  dismissImportToasts(id);
  await queryClient.invalidateQueries({ queryKey: importListQuery.queryKey });
  toastCancelled();
}
