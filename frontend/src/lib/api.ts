import axios from "axios";

// Separate addresses (website on Vercel, server on Render): set
// VITE_API_BASE_URL to the server's API, e.g. "https://api.example.org/api/v1".
// One address, or local development: leave it empty.
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "/api/v1";

export const api = axios.create({ baseURL: API_BASE_URL });

export interface Envelope<T> {
  statusCode: number;
  success: boolean;
  message: string;
  data: T;
}

/** What went wrong, in a form a page can show. status null means: no answer at all. */
export interface Failure {
  status: number | null;
  message: string;
  data: unknown;
}

export function toFailure(err: unknown): Failure {
  if (axios.isAxiosError(err)) {
    if (!err.response) {
      return { status: null, message: "No connection to the server. Check your internet and try again.", data: null };
    }
    const body = err.response.data as Partial<Envelope<unknown>> | undefined;
    return {
      status: err.response.status,
      message: body?.message || "The server gave an unexpected answer. Please try again.",
      data: body?.data ?? null,
    };
  }
  return { status: null, message: "Something went wrong. Please try again.", data: null };
}

/** Full address of a video or picture. The server sends its own paths without the domain. */
export function mediaUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return API_BASE_URL.replace(/\/api\/v1\/?$/, "") + path;
}
