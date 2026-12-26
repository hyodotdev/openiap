import { AlphaCallout } from "../components/AlphaCallout";
import { Callout } from "../components/Callout";
import { CodeBlock } from "../components/CodeBlock";
import { CodeTable } from "../components/CodeTable";
import { DeploymentCredentials } from "../components/DeploymentCredentials";
import { DocsPage } from "../components/DocsPage";

export default function VerificationMicrosoftPage() {
  return (
    <DocsPage
      slug="verification/microsoft"
      title="Microsoft Store setup"
      description="Verify add-ons a Windows app sells through the Microsoft Store."
    >
      <AlphaCallout />
      <p>
        The Microsoft Store gives an app no receipt. Instead, the app makes a{" "}
        <strong>Store ID key</strong> for the signed-in Store user, and IAPKit
        reads that user&apos;s add-ons with it.
      </p>

      <h2 className="mt-10 text-2xl font-semibold">What you&apos;ll need</h2>
      <ol className="my-3 list-decimal space-y-2 pl-6">
        <li>
          An app in Partner Center with its add-ons published. For each one,
          note the <strong>product id</strong> and the 12-character{" "}
          <strong>Store ID</strong>.
        </li>
        <li>
          An app registration in <strong>Microsoft Entra ID</strong> with a
          client secret.
        </li>
        <li>
          That registration&apos;s client id added to the app in Partner Center,
          under <strong>Product collections and purchases</strong>.
        </li>
      </ol>

      <h2 className="mt-10 text-2xl font-semibold">Add the credentials</h2>
      <DeploymentCredentials
        entry={`"microsoft": {
  "tenantId": "<Entra tenant id>",
  "clientId": "<Entra application id>",
  "clientSecret": "<client secret>"
}`}
      />

      <h2 className="mt-10 text-2xl font-semibold">Make the keys</h2>
      <p>
        The app asks IAPKit for service tickets with its publishable key. A
        secret key is refused here.
      </p>
      <CodeBlock title="POST /v1/microsoft/service-tickets" language="bash">
        {`curl -X POST https://kit.openiap.dev/v1/microsoft/service-tickets \\
  -H "Authorization: Bearer openiap-kit_pk_<your-publishable-key>"`}
      </CodeBlock>
      <p>It then makes the keys on the device:</p>
      <CodeTable
        headings={["Ticket", "Windows call that makes the key"]}
        rows={[
          [
            "collectionsTicket",
            <>
              <code>StoreContext.GetCustomerCollectionsIdAsync</code> returns{" "}
              <code>collectionsKey</code>. Pass your account id as{" "}
              <code>publisherUserId</code>.
            </>,
          ],
          [
            "purchaseTicket",
            <>
              <code>StoreContext.GetCustomerPurchaseIdAsync</code> returns{" "}
              <code>purchaseKey</code>. Only a subscription needs it.
            </>,
          ],
        ]}
      />
      <p>
        The <code>openiap-win</code> crate makes both calls; see the{" "}
        <a
          href="https://openiap.dev/docs/features/validation#microsoft-store"
          className="text-primary underline"
        >
          OpenIAP validation guide
        </a>
        .
      </p>

      <h2 className="mt-10 text-2xl font-semibold">Verify</h2>
      <CodeBlock title="POST /v1/purchase/verify" language="bash">
        {`curl -X POST https://kit.openiap.dev/v1/purchase/verify \\
  -H "Authorization: Bearer openiap-kit_pk_<your-publishable-key>" \\
  -H "Content-Type: application/json" \\
  -d '{
    "store": "microsoft",
    "productId": "premium_monthly",
    "storeProductId": "9ABCDEFGHJKL",
    "collectionsKey": "eyJ...",
    "purchaseKey": "eyJ...",
    "includeTransactionDetails": true
  }'`}
      </CodeBlock>
      <p>Grant the product only when all of these hold:</p>
      <ul className="my-3 list-disc space-y-1 pl-6">
        <li>
          <code>isValid</code> is true and <code>productId</code> is the product
          you expect. A subscription carries no <code>productId</code>: the
          Store names it only by Store ID, so grant the product that{" "}
          <code>storeProductId</code> belongs to.
        </li>
        <li>
          <code>appAccountToken</code> is the signed-in account. It is the{" "}
          <code>publisherUserId</code> the key was made with.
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
            "The user owns the durable or the subscription is active.",
          ],
          [
            "READY_TO_CONSUME",
            "A developer-managed consumable the app has not yet reported as fulfilled.",
          ],
          [
            "PENDING",
            "The Store still retries the subscription's payment after its grace period ended, or after the paid period when the Store names no grace period. Until then the state stays ENTITLED.",
          ],
          ["EXPIRED", "The subscription or the add-on's period ended."],
          [
            "CANCELED",
            "The Store revoked it, for example after a refund, or the subscription was cancelled.",
          ],
          [
            "INAUTHENTIC",
            "storeProductId is another add-on than productId. IAPKit cannot compare the two for a subscription.",
          ],
        ]}
      />

      <Callout kind="warning" title="Treat a Store ID key as a secret">
        <p>
          Microsoft documents a key as valid for 30 days, and it answers for
          whoever holds it. IAPKit does not save it with the purchase; a queued
          verification job keeps it encrypted until the job finishes.
        </p>
      </Callout>

      <h2 className="mt-10 text-2xl font-semibold">Not covered yet</h2>
      <ul className="my-3 list-disc space-y-1 pl-6">
        <li>
          Linking a purchase to a user. IAPKit keeps no key, so it cannot read
          the add-on again later: <code>bindPurchase</code> answers{" "}
          <code>UNSUPPORTED_STORE</code>, and the purchase never appears in an
          entitlements read. Save the access in your own backend and have the
          app verify again.
        </li>
        <li>Subscription records, commerce events and revenue figures.</li>
        <li>Store-managed consumables, which IAPKit answers as not found.</li>
        <li>
          A sandbox. The Store has none, so <code>environment</code> is always{" "}
          <code>Production</code>; test with a free add-on.
        </li>
      </ul>

      <h2 className="mt-10 text-2xl font-semibold">Error codes</h2>
      <CodeTable
        headings={["Code", "Cause"]}
        rows={[
          [
            "MICROSOFT_STORE_NOT_CONFIGURED",
            "The deployment has no Entra credentials for this project.",
          ],
          [
            "MICROSOFT_STORE_PURCHASE_NOT_FOUND",
            "The Store lists no such add-on for this user.",
          ],
          [
            "MICROSOFT_STORE_KEY_REJECTED",
            "The key expired or was made with another app's ticket. Make a new one with a fresh ticket.",
          ],
          [
            "MICROSOFT_STORE_VERIFICATION_ERROR",
            "Entra or the Store did not answer, or refused the credentials. Retry when the response has Retry-After.",
          ],
        ]}
      />
    </DocsPage>
  );
}
