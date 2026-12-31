import { Link } from "react-router-dom";

import { AlphaCallout } from "../components/AlphaCallout";
import { CodeBlock } from "../components/CodeBlock";
import { CodeTable } from "../components/CodeTable";
import { DeploymentCredentials } from "../components/DeploymentCredentials";
import { DocsPage } from "../components/DocsPage";
import { LinkHostedCheckout } from "../components/LinkHostedCheckout";

export default function VerificationStripePage() {
  return (
    <DocsPage
      slug="verification/stripe"
      title="Stripe setup"
      description="Verify purchases paid in Stripe's hosted checkout, from a web page or a desktop app."
    >
      <AlphaCallout />
      <p>
        Your app sends the Checkout Session id. IAPKit reads the session with
        your Stripe key and answers with the same response as for an app store,
        so a forged id finds nothing.
      </p>

      <h2 className="mt-10 text-2xl font-semibold">What you&apos;ll need</h2>
      <ul className="my-3 list-disc space-y-1 pl-6">
        <li>
          A <strong>restricted Stripe key</strong> with read access to Checkout
          Sessions, PaymentIntents, Charges, Subscriptions, Invoices and
          Disputes. Start with a test key.
        </li>
        <li>
          A server that creates the Checkout Session. The{" "}
          <a
            href="https://openiap.dev/docs/setup/platform/web"
            className="text-primary underline"
          >
            web setup guide
          </a>{" "}
          sets one up with <code>@hyodotdev/openiap-web</code>.
        </li>
      </ul>

      <h2 className="mt-10 text-2xl font-semibold">Add the key</h2>
      <DeploymentCredentials entry={`"stripe": { "apiKey": "rk_test_..." }`} />
      <p>
        A key finds only sessions of its own mode, so a test session read with a
        live key answers <code>STRIPE_PURCHASE_NOT_FOUND</code>. Live mode has
        not been run yet: this alpha ran against the Stripe sandbox only.
      </p>

      <h2 className="mt-10 text-2xl font-semibold">
        Name the product and the account
      </h2>
      <p>
        Write both to the session&apos;s metadata when your server creates it.
        Stripe does not know your product ids or your users, and only your
        server can write metadata.
      </p>
      <CodeBlock title="Your server" language="javascript">
        {`await stripe.checkout.sessions.create({
  mode: "subscription",
  line_items: [{ price: "price_...", quantity: 1 }],
  metadata: { productId: "premium_monthly", accountId: user.id },
  success_url: "https://example.com/done?session_id={CHECKOUT_SESSION_ID}",
});`}
      </CodeBlock>
      <p>
        On every plan change, write the new <code>productId</code> to the
        subscription&apos;s metadata, which wins over the session&apos;s. Stripe
        does not rewrite it, so keep plan switching off in the customer portal.
      </p>

      <h2 className="mt-10 text-2xl font-semibold">Verify</h2>
      <CodeBlock title="POST /v1/purchase/verify" language="bash">
        {`curl -X POST https://kit.openiap.dev/v1/purchase/verify \\
  -H "Authorization: Bearer openiap-kit_pk_<your-publishable-key>" \\
  -H "Content-Type: application/json" \\
  -d '{
    "store": "stripe",
    "checkoutSessionId": "cs_test_...",
    "expectedProductId": "premium_monthly",
    "includeTransactionDetails": true
  }'`}
      </CodeBlock>
      <p>Grant the product only when all of these hold:</p>
      <ul className="my-3 list-disc space-y-1 pl-6">
        <li>
          <code>isValid</code> is true and <code>productId</code> is the product
          you expect.
        </li>
        <li>
          <code>appAccountToken</code> is the signed-in account. Anyone who sees
          a session id, for example in a success URL, can verify it.
        </li>
        <li>
          You have not granted this <code>transactionId</code> before.
        </li>
      </ul>
      <CodeTable
        headings={["State", "Meaning"]}
        rows={[
          [
            "ENTITLED",
            "Paid, a free order, or a subscription that is active or in a trial. A partial refund or an open dispute leaves it here.",
          ],
          [
            "PENDING",
            "Checkout not finished, payment not settled, or a subscription past due or incomplete.",
          ],
          ["EXPIRED", "The subscription ended, is paused, or is unpaid."],
          [
            "CANCELED",
            "Fully refunded, a lost dispute, a canceled payment, or a Checkout Session that expired unpaid. For a subscription the newest payment for its plan in the current period counts, also after a downgrade billed at once; refunding an earlier one, such as the one before a renewal or a paid upgrade, changes nothing.",
          ],
          [
            "INAUTHENTIC",
            "Another product than expectedProductId, or none, or a session that only saves a payment method.",
          ],
          [
            "UNKNOWN",
            "Stripe's answer lacks the payment, its charge or the subscription, so IAPKit cannot vouch for it.",
          ],
        ]}
      />

      <LinkHostedCheckout
        store="stripe"
        evidence={`{ "checkoutSessionId": "cs_test_..." }`}
        linkWith="Send the Checkout Session that started the purchase."
      />

      <h2 className="mt-10 text-2xl font-semibold">Not covered yet</h2>
      <ul className="my-3 list-disc space-y-1 pl-6">
        <li>
          IAPKit receives no webhook for these purchases, so they get no
          subscription record, commerce event or revenue figure. Verify again,
          or read entitlements, when you need the current state.
        </li>
        <li>
          Reporting a Stripe payment to Apple or Google is a separate feature:{" "}
          <Link
            to="/docs/api#external-checkouts"
            className="text-primary underline"
          >
            External checkouts
          </Link>
          .
        </li>
      </ul>

      <h2 className="mt-10 text-2xl font-semibold">Error codes</h2>
      <CodeTable
        headings={["Code", "Cause"]}
        rows={[
          [
            "STRIPE_NOT_CONFIGURED",
            "The deployment has no key for this project.",
          ],
          [
            "STRIPE_PURCHASE_NOT_FOUND",
            "The key's Stripe account has no such Checkout Session in the key's mode.",
          ],
          [
            "STRIPE_VERIFICATION_ERROR",
            "Stripe did not answer, or refused the key. Retry when the response has Retry-After.",
          ],
        ]}
      />
    </DocsPage>
  );
}
