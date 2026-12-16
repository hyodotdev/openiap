// Browser error reporting and analytics start only on these hosts, so a copy
// built with OpenIAP's keys never reports into OpenIAP's projects. A
// self-hosted build adds its own with VITE_KIT_TELEMETRY_HOSTS.
const OPENIAP_HOSTS = ["kit.openiap.dev", "localhost", "127.0.0.1"];

/** Hostnames from a comma-separated list, such as "iap.example.com, example.com". */
function listedHosts(value: unknown): string[] {
  if (typeof value !== "string") return [];
  return value
    .split(",")
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean);
}

export function isTelemetryHost(
  hostname: string,
  env: Readonly<Record<string, unknown>>,
): boolean {
  const host = hostname.toLowerCase();
  return (
    OPENIAP_HOSTS.includes(host) ||
    listedHosts(env.VITE_KIT_TELEMETRY_HOSTS).includes(host)
  );
}
