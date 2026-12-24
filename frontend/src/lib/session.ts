import { useSyncExternalStore } from "react";
import { QueryClient } from "@tanstack/react-query";
import { api } from "./api";

/**
 * The founder's login, one per certificate, kept only for this browser tab.
 *
 * "expired" is its own state: the page stays open with everything that was
 * typed or recorded, and only asks for the password again.
 */
export type SessionState = "none" | "active" | "expired";

const keyFor = (id: string) => `founder_token_${id}`;
const expired = new Set<string>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());

export function getToken(id: string): string | null {
  return sessionStorage.getItem(keyFor(id));
}

export function startSession(id: string, token: string) {
  sessionStorage.setItem(keyFor(id), token);
  expired.delete(id);
  changed();
}

/** Forgets the login and everything personal that was loaded with it. */
export function endSession(id: string, queries: QueryClient) {
  sessionStorage.removeItem(keyFor(id));
  expired.delete(id);
  queries.removeQueries({ queryKey: ["founder", id] });
  changed();
}

function expireSession(id: string) {
  sessionStorage.removeItem(keyFor(id));
  expired.add(id);
  changed();
}

export function sessionState(id: string): SessionState {
  if (getToken(id)) return "active";
  return expired.has(id) ? "expired" : "none";
}

export function useSession(id: string): SessionState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => sessionState(id)
  );
}

const certificateOf = (url: string | undefined) => url?.match(/^\/certificates\/(0x[0-9a-f]{64})(\/|$)/i)?.[1];

// A token goes only to requests about its own certificate.
api.interceptors.request.use((config) => {
  const id = certificateOf(config.url);
  const token = id && getToken(id);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(undefined, (err) => {
  const id = certificateOf(err?.config?.url);
  // Only if the refused token is still the current one: a slow old request
  // must not end a login that was renewed meanwhile.
  if (id && err?.response?.status === 401) {
    const used = String(err.config.headers?.Authorization ?? "").replace("Bearer ", "");
    if (!getToken(id) || used === getToken(id)) expireSession(id);
  }
  return Promise.reject(err);
});
