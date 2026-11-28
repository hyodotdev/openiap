import * as crypto from "node:crypto";

const API_KEY_PSEUDONYM_KEY = crypto.randomBytes(32);

export function hashApiKey(apiKey: string): string {
  // A process-local HMAC keeps logs and bucket keys useful for correlation
  // without allowing leaked output to serve as an offline API-key oracle.
  return crypto
    .createHmac("sha256", API_KEY_PSEUDONYM_KEY)
    .update(apiKey)
    .digest("hex")
    .slice(0, 16);
}
