import { LOOPBACK_HOSTS } from "../core/hosted-checkout-client.ts";

/** True without a Host header too: the in-process `handle` has none, and `listen` refuses such a request itself. */
export function isLoopbackHost(host: string | undefined): boolean {
  return (
    host === undefined ||
    LOOPBACK_HOSTS.includes(host.trim().toLowerCase().replace(/:\d+$/, ""))
  );
}

/** Whether the Host header names this server: the public URL's host, or a loopback name with the port it listens on. */
export function isAllowedHost(
  host: string | undefined,
  publicUrl: string,
  port: number,
): boolean {
  const named = host?.trim().toLowerCase();
  if (!named) return false;
  return (
    named === new URL(publicUrl).host ||
    LOOPBACK_HOSTS.some((name) => named === `${name}:${port}`)
  );
}

/** Whether a browser may be sent there: this server's own origin, or `http` on this computer when allowed. */
export function isAllowedReturnUrl(
  candidate: string,
  publicUrl: string,
  allowLoopback: boolean,
): boolean {
  if (!URL.canParse(candidate)) return false;
  const url = new URL(candidate);
  if (url.origin === new URL(publicUrl).origin) return true;
  return (
    allowLoopback &&
    url.protocol === "http:" &&
    LOOPBACK_HOSTS.includes(url.hostname)
  );
}
