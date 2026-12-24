import { useRef } from "react";

const EVERY_MS = 4_000;
const GIVE_UP_MS = 5 * 60_000;

/** Asks every 4 seconds while something is pending, and stops after 5 minutes. */
export function usePolling() {
  const since = useRef<number | null>(null);
  return {
    interval(pending: boolean): number | false {
      if (!pending) {
        since.current = null;
        return false;
      }
      since.current ??= Date.now();
      return Date.now() - since.current < GIVE_UP_MS ? EVERY_MS : false;
    },
    get gaveUp() {
      return since.current !== null && Date.now() - since.current >= GIVE_UP_MS;
    },
    restart() {
      since.current = null;
    },
  };
}
