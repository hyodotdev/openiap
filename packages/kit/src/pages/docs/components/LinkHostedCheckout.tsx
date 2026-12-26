import { Link } from "react-router-dom";

import { CodeBlock } from "./CodeBlock";

/** Binding a Stripe or Paddle purchase to an app user and reading access back. */
export function LinkHostedCheckout({
  store,
  evidence,
  linkWith,
}: {
  store: "stripe" | "paddle";
  evidence: string;
  linkWith: string;
}) {
  return (
    <>
      <h2 id="link" className="mt-10 text-2xl font-semibold">
        Link it to a user
      </h2>
      <p>
        After a verification, your backend can link the purchase to your own
        user id through the{" "}
        <Link to="/docs/commerce-protocol" className="text-primary underline">
          Commerce Protocol endpoint
        </Link>
        , with a secret key:
      </p>
      <CodeBlock title="bindPurchase, then entitlements" language="bash">
        {`curl -X POST https://kit.openiap.dev/commerce/v1/purchases/bind \\
  -H "Authorization: Bearer openiap-kit_sk_<your-secret-key>" \\
  -H "Content-Type: application/json" \\
  -d '{ "userId": "user_123", "store": "${store}", "${store}": ${evidence} }'

curl "https://kit.openiap.dev/commerce/v1/entitlements?userId=user_123" \\
  -H "Authorization: Bearer openiap-kit_sk_<your-secret-key>"`}
      </CodeBlock>
      <ul className="my-3 list-disc space-y-1 pl-6">
        <li>
          Every entitlements read asks the store again about each linked
          purchase, so a refund or an ended subscription removes the product on
          the next read. If the store cannot answer, the read fails with{" "}
          <code>VERIFICATION_FAILED</code>.
        </li>
        <li>
          Check who the purchase belongs to before you link it. A link never
          moves to another user.
        </li>
        <li>{linkWith}</li>
        <li>
          Link only products that give lasting access. The store does not say
          that a one-time purchase is a consumable, so a linked one stays in{" "}
          <code>productIds</code> after it is used.
        </li>
      </ul>
    </>
  );
}
