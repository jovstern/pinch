import { useSyncExternalStore } from "react";

// What waits on Add recipe to be sent (design §14): the paste box's text and the photos chosen in
// their dialog. Kept here, outside React, so it's still there after My recipes and back: on a
// phone a photo taken from the picker isn't in the camera roll, so it couldn't be chosen again
// (the launch audit's flows-3). Not kept across a reload: files can't be. A thumbnail's blob: URL
// is its own (PhotoThumbnail), let go when it's no longer shown.
type Waiting = { pasted: string; photos: File[] };

let waiting: Waiting = { pasted: "", photos: [] };
const listeners = new Set<() => void>();

// The store React reads it from, as toasts.tsx's.
export function useWaiting() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => waiting,
  );
}

// Read once, where a change needn't redraw anything (the paste box's first value).
export function getWaiting() {
  return waiting;
}

export function setWaiting(change: Partial<Waiting>) {
  waiting = { ...waiting, ...change };
  listeners.forEach((listener) => {
    listener();
  });
}

// Nothing waits: a session that ended leaves nothing of the user's (signedOutHere).
export function forgetWaiting() {
  setWaiting({ pasted: "", photos: [] });
}
