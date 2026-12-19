import { createHmac, timingSafeEqual } from "node:crypto";

export interface WebhookSignature {
  sign(secret: string, body: string, timestamp: number | string): string;
  isValid(
    header: string | undefined,
    body: string,
    secret: string,
    nowSeconds: number,
    toleranceSeconds?: number,
  ): boolean;
}

/** A `<time>=<unix><separator><digest>=<hex hmac of "unix<join>body">` header, the shape Stripe and Paddle share. */
export function hmacSignature(scheme: {
  time: string;
  digest: string;
  separator: string;
  join: string;
}): WebhookSignature {
  const hmac = (
    secret: string,
    body: string,
    timestamp: number | string,
  ): Buffer =>
    createHmac("sha256", secret)
      .update(`${timestamp}${scheme.join}${body}`)
      .digest();
  return {
    sign: (secret, body, timestamp) =>
      `${scheme.time}=${timestamp}${scheme.separator}${scheme.digest}=${hmac(secret, body, timestamp).toString("hex")}`,
    // Five minutes survives a development machine's clock; a rotated secret sends more than one digest.
    isValid(header, body, secret, nowSeconds, toleranceSeconds = 300) {
      if (!header) return false;
      const parts = header
        .split(scheme.separator)
        .map((part) => part.split("=", 2));
      const sent = parts.find(([key]) => key === scheme.time)?.[1];
      const timestamp = Number(sent);
      if (!sent || !Number.isFinite(timestamp)) return false;
      if (Math.abs(nowSeconds - timestamp) > toleranceSeconds) return false;
      const expected = hmac(secret, body, sent);
      return parts
        .filter(([key]) => key === scheme.digest)
        .some(([, value]) => {
          const candidate = Buffer.from(value ?? "", "hex");
          return (
            candidate.length === expected.length &&
            timingSafeEqual(candidate, expected)
          );
        });
    },
  };
}

/** Stripe's `t=<unix>,v1=<hex hmac of "t.body">` scheme. */
export const stripeSignature = hmacSignature({
  time: "t",
  digest: "v1",
  separator: ",",
  join: ".",
});
