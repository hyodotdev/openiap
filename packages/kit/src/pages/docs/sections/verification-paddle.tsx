import { AlphaCallout } from "../components/AlphaCallout";
import { Callout } from "../components/Callout";
import { CodeBlock } from "../components/CodeBlock";
import { CodeTable } from "../components/CodeTable";
import { DeploymentCredentials } from "../components/DeploymentCredentials";
import { DocsPage } from "../components/DocsPage";
import { LinkHostedCheckout } from "../components/LinkHostedCheckout";

export default function VerificationPaddlePage() {
  return (
    <DocsPage
      slug="verification/paddle"
      title="Paddle setup"
      description="Verify purchases paid in Paddle's checkout, from a web page or a desktop app."
    >
      <AlphaCallout />
      <p>
        Your app sends the transaction id. IAPKit reads the transaction, its
        subscription and its refunds with your Paddle key and answers with the
        same response as for an app store, so a forged id finds nothing.
      </p>

      <h2 className="mt-10 text-2xl font-semibold">What you&apos;ll need</h2>
      <ul className="my-3 list-disc space-y-1 pl-6">
        <li>
          A <strong>Paddle API key</strong> with read access to transactions,
          subscriptions and adjustments. Start with a sandbox key.
        </li>
        <li>
          A server that creates the transaction. The{" "}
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
      <DeploymentCredentials
        entry={`"paddle": { "environment": "sandbox", "apiKey": "pdl_sdbx_apikey_..." }`}
      />
      <p>
        Use <code>&quot;production&quot;</code> with a live key. Live mode has
        not been run yet: this alpha ran against the Paddle sandbox only.
      </p>

      <h2 className="mt-10 text-2xl font-semibold">Name the product</h2>
      <p>
        Set <code>productId</code> in the <strong>custom data</strong> of the
        catalog price:
      </p>
      <CodeBlock title="Price custom data" language="json">
        {`{ "productId": "premium_monthly" }`}
      </CodeBlock>
      <p>
        The transaction must hold exactly one item with quantity 1. Otherwise
        the response names no product.
      </p>
      <Callout kind="warning" title="Keep your own record of who started it">
        <p>
          Paddle.js lets the buyer edit a transaction&apos;s{" "}
          <code>custom_data</code>. Save which account started each transaction
          on your server, and grant from that record. The{" "}
          <code>appAccountToken</code> in the response comes from{" "}
          <code>custom_data.accountId</code>, so it can only rule a purchase
          out.
        </p>
      </Callout>

      <h2 className="mt-10 text-2xl font-semibold">Verify</h2>
      <CodeBlock title="POST /v1/purchase/verify" language="bash">
        {`curl -X POST https://kit.openiap.dev/v1/purchase/verify \\
  -H "Authorization: Bearer openiap-kit_pk_<your-publishable-key>" \\
  -H "Content-Type: application/json" \\
  -d '{
    "store": "paddle",
    "transactionId": "txn_...",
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
        <li>Your own record says the signed-in account started it.</li>
        <li>
          You have not granted this <code>transactionId</code> before.
        </li>
      </ul>
      <CodeTable
        headings={["State", "Meaning"]}
        rows={[
          [
            "ENTITLED",
            "Paid. A subscription is active or in a trial. A partial refund leaves it here.",
          ],
          [
            "PENDING",
            "Not paid yet, a paid plan until Paddle creates its subscription moments later, or a subscription past due.",
          ],
          ["EXPIRED", "The subscription is paused or ended."],
          [
            "CANCELED",
            "The transaction was canceled, refunds add up to the payment, or a chargeback stands. Paddle can reverse a chargeback, which restores the purchase. For a subscription the newest payment for its plan in the current period counts, also after a downgrade billed at once; refunding an earlier one, such as the one before a renewal or a paid upgrade, changes nothing.",
          ],
          [
            "INAUTHENTIC",
            "Another product than expectedProductId, or none, or a checkout transaction whose own custom_data.productId names another product. A renewal or plan change only copies that value, so it is not compared.",
          ],
        ]}
      />

      <LinkHostedCheckout
        store="paddle"
        evidence={`{ "transactionId": "txn_..." }`}
        linkWith="Send the transaction that started the purchase. A renewal's transaction id finds no purchase, so the bind answers bound: false; bind with the first transaction id."
      />

      <h2 className="mt-10 text-2xl font-semibold">Not covered yet</h2>
      <p>
        IAPKit receives no webhook for these purchases, so they get no
        subscription record, commerce event or revenue figure. Verify again, or
        read entitlements, when you need the current state.
      </p>

      <h2 className="mt-10 text-2xl font-semibold">Error codes</h2>
      <CodeTable
        headings={["Code", "Cause"]}
        rows={[
          [
            "PADDLE_NOT_CONFIGURED",
            "The deployment has no key for this project.",
          ],
          [
            "PADDLE_PURCHASE_NOT_FOUND",
            "The key's Paddle account has no such transaction. Check the sandbox or live account too.",
          ],
          [
            "PADDLE_VERIFICATION_ERROR",
            "Paddle did not answer, or refused the key. Retry when the response has Retry-After.",
          ],
        ]}
      />
    </DocsPage>
  );
}
