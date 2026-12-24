import { env } from "../config/env";

/**
 * Turns an error into one line that is safe to keep in the host's logs.
 * ethers errors carry the full node address, which contains the API key.
 */
export function describeError(err: unknown): string {
  if (!(err instanceof Error)) return redact(String(err));
  const { code, shortMessage } = err as Error & { code?: string; shortMessage?: string };
  const text = shortMessage ? `${code ?? err.name}: ${shortMessage}` : (err.stack ?? err.message);
  return redact(text);
}

function redact(text: string): string {
  return text.split(env.SEPOLIA_RPC_URL).join("[node address]").replace(/https?:\/\/[^\s"')]+/g, "[address]");
}
