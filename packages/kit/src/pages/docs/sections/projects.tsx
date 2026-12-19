import { Link } from "react-router-dom";

import { Callout } from "../components/Callout";
import { CodeBlock } from "../components/CodeBlock";
import { DocsPage } from "../components/DocsPage";
import { DocsScreenshot } from "../components/DocsScreenshot";

export default function ProjectsPage() {
  return (
    <DocsPage
      slug="projects"
      title="Projects & API keys"
      description="How organizations, projects, and API keys fit together."
    >
      <h2 className="mt-8 text-2xl font-semibold">Hierarchy</h2>
      <p>
        An <strong>organization</strong> groups team members and usage data.
        Inside it, every distinct app is a <strong>project</strong>: bundle id,
        package name, store credentials, and its own purchase log. Each project
        owns one or more <strong>API keys</strong>: publishable keys for apps
        and secret keys for administrative automation.
      </p>
      <pre className="my-4 overflow-x-auto rounded-lg border border-border bg-muted/30 px-4 py-3 text-xs leading-relaxed">
        <code>{`Organization (members, usage)
  └── Project (one mobile app)
        ├── Store credentials (Apple, Google, Horizon, Amazon)
        └── API keys
              ├── Publishable (mobile verification + client reads)
              └── Secret (MCP, CI, catalog writes + store sync)
`}</code>
      </pre>
      <p>
        Organization-level usage telemetry helps operators coordinate fair use
        across all apps. Projects remain the security and data boundary: each
        one has its own store credentials, keys, purchase history, and
        entitlement state.
      </p>
      <p>
        Every organization member can read a project&apos;s purchases and
        subscriptions. Raw store evidence — the request payload (JWS, purchase
        token or receipt), the store response, and subscription purchase tokens
        — reaches only admins and owners in the dashboard, because it can be
        replayed against verify and bind. Members see a purchase&apos;s keyed
        evidence fingerprint instead.
      </p>

      <h2 className="mt-10 text-2xl font-semibold">Team membership</h2>
      <p>Each organization member has one role:</p>
      <ul className="my-3 list-disc space-y-1 pl-6">
        <li>
          <strong>Owner</strong> and <strong>Admin</strong> manage members, API
          keys, store credentials, webhooks and connected apps, and see raw
          store evidence. Only an owner can remove an owner.
        </li>
        <li>
          <strong>Editor</strong> creates projects, edits project details,
          changes products, client payloads and product sync, and verifies
          purchases from the CLI.
        </li>
        <li>
          <strong>Viewer</strong> reads projects, products, purchases and
          subscriptions and changes nothing.
        </li>
      </ul>
      <p>
        Owners and admins choose the role when they invite someone and can
        change it later in Settings, except their own and an owner&apos;s.
        Moving an admin to Editor or Viewer disconnects the apps they approved.
      </p>
      <p>
        Owners and admins invite existing IAPKit accounts from organization
        Settings. The invited account chooses Accept or Decline in its
        dashboard, including during organization onboarding. An invitation
        grants no access and expires after seven days. Acceptance also checks
        that the inviter can still manage the organization; if their access
        changes, a current manager must send a new invitation. Managers can
        withdraw pending invitations from Settings. Members can leave from
        Settings; the last owner must keep another owner before leaving.
      </p>

      <h2 className="mt-10 text-2xl font-semibold">Creating a project</h2>
      <p>
        From the organization dashboard, open the <strong>Projects</strong> tab
        and click <strong>Create Project</strong>. Enter a{" "}
        <strong>Project Name</strong>, optionally edit the generated{" "}
        <strong>Project URL</strong> slug, and optionally pick a{" "}
        <strong>Platform or Language</strong>. The platform tag is informational
        — it drives which setup guides the dashboard highlights; it doesn't
        affect the verify API itself.
      </p>

      <h2 className="mt-10 text-2xl font-semibold">Store credentials</h2>
      <p>Each project's Settings tab has two store configuration cards:</p>
      <ul className="my-3 list-disc space-y-1 pl-6">
        <li>
          <Link
            to="/docs/verification/apple"
            className="text-primary underline"
          >
            iOS Configuration
          </Link>{" "}
          — Apple identifiers + .p8 key file.
        </li>
        <li>
          <Link
            to="/docs/verification/google"
            className="text-primary underline"
          >
            Android Configuration
          </Link>{" "}
          — Google Play service account JSON, optional{" "}
          <Link
            to="/docs/verification/horizon"
            className="text-primary underline"
          >
            Meta Horizon
          </Link>{" "}
          credentials, and{" "}
          <Link
            to="/docs/verification/amazon"
            className="text-primary underline"
          >
            Amazon RVS
          </Link>{" "}
          settings.
        </li>
      </ul>
      <p>
        Stripe, Paddle and Microsoft Store credentials (alpha) are not in
        Settings yet. The deployment holds them per project; see{" "}
        <Link to="/docs/verification/stripe" className="text-primary underline">
          Stripe
        </Link>
        ,{" "}
        <Link to="/docs/verification/paddle" className="text-primary underline">
          Paddle
        </Link>{" "}
        and{" "}
        <Link
          to="/docs/verification/microsoft"
          className="text-primary underline"
        >
          Microsoft Store
        </Link>
        .
      </p>
      <p>
        Credentials are scoped to the project, so a rotated .p8 or service
        account in one project doesn't affect another.
      </p>

      <h2 className="mt-10 text-2xl font-semibold">API keys</h2>
      <p>
        When a project is created, IAPKit issues a default publishable key named{" "}
        <em>Default Production Key</em>. Publishable keys start with{" "}
        <code>openiap-kit_pk_</code> and may be embedded in a mobile app for
        purchase verification and public product or client-payload reads.
        Account lookup and ownership binding require your authenticated backend
        and a secret admin key.
      </p>
      <p>
        Administrative automation uses a secret key beginning with{" "}
        <code>openiap-kit_sk_</code>. Create one from the{" "}
        <strong>API Keys</strong> tab before configuring MCP, CI, catalog
        writes, subscription analytics, or store sync. Never ship a secret key
        in an app.
      </p>
      <p>
        The full value is shown only when the project or key is created, or when
        a key is regenerated; after that the dashboard shows only a preview.
        Regeneration preserves the key type.
      </p>
      <p>
        The tab also shows when each key last handled a request. Revoke keys
        nothing uses, and treat use you do not expect as a sign the key leaked.
        Revoking or regenerating a key is final: a revoked key cannot be
        switched back on, so create a new one instead.
      </p>
      <p>
        Extra keys are not separate environments. Every key on the same project
        reads and writes the same purchase log, subscription state, user
        bindings, and entitlement results. If staging and production need
        isolated state, create separate projects and use the matching project
        keys consistently: publishable keys for app verification and store
        webhook ingress, secret keys on your authenticated backend for binding
        and account reads.
      </p>
      <div className="my-4 overflow-x-auto rounded-lg border border-border">
        <table className="min-w-184 w-full text-sm">
          <thead className="bg-muted/40">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Key type</th>
              <th className="px-3 py-2 text-left font-medium">
                Where it lives
              </th>
              <th className="px-3 py-2 text-left font-medium">Allowed use</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            <tr>
              <td className="px-3 py-2 font-mono text-xs">openiap-kit_pk_…</td>
              <td className="px-3 py-2">Mobile app or public client</td>
              <td className="px-3 py-2">
                Purchase verification and public product or client-payload reads
              </td>
            </tr>
            <tr>
              <td className="px-3 py-2 font-mono text-xs">openiap-kit_sk_…</td>
              <td className="px-3 py-2">Secret manager, CI, or MCP</td>
              <td className="px-3 py-2">
                Everything above plus account reads, ownership binding, catalog
                and payload writes, analytics, and store sync
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <DocsScreenshot
        src="/docs/screenshots/api-keys.webp"
        alt="IAPKit API Keys tab showing publishable and secret key types with masked previews"
        caption="The dashboard shows each key's type and a safe preview. The full value appears only at creation or regeneration."
      />

      <Callout kind="note" title="Existing keys migrate safely">
        <p>
          Keys created before this split are treated as publishable because
          older documentation allowed them inside apps. Existing mobile builds
          keep verifying purchases, while administrative callers must switch to
          a newly created secret key.
        </p>
      </Callout>

      <p>All keys are:</p>
      <ul className="my-3 list-disc space-y-1 pl-6">
        <li>
          Accepted as a bearer token for <code>/v1/purchase/verify</code>.
          Mobile apps should send a publishable key.
        </li>
        <li>
          Sent as a Bearer token for administrative endpoints. Mobile account
          helper paths are retired with 410; migrate to authenticated backend
          reads. Inbound store webhooks retain their publishable-key transport.
          Never place a secret key in a URL.
        </li>
        <li>
          Hashed before logging — structured logs carry a 16-hex keyed hash,
          never the plaintext.
        </li>
        <li>
          Regenerable if the one-time full value was missed or leaked. The old
          key stops working immediately after regeneration.
        </li>
        <li>
          Scoped to a single project — one key can't verify another project's
          receipts.
        </li>
      </ul>

      <Callout kind="warning" title="Rotation hygiene">
        <p>
          When rotating a key in production, add the new key first, cut traffic
          over, then revoke the old one — the rate-limit bucket is per key so a
          staggered cutover avoids forcing old and new callers through the same
          short-lived bucket.
        </p>
      </Callout>

      <h2 className="mt-10 text-2xl font-semibold">Example request</h2>
      <CodeBlock title="/v1/purchase/verify" language="bash">
        {`curl -X POST https://kit.openiap.dev/v1/purchase/verify \\
  -H "Authorization: Bearer openiap-kit_pk_<your-publishable-key>" \\
  -H "Content-Type: application/json" \\
  -d '{ "store": "google", "purchaseToken": "..." }'`}
      </CodeBlock>

      <p>
        See the{" "}
        <Link to="/docs/api" className="text-primary underline">
          API reference
        </Link>{" "}
        for the full contract, or jump to{" "}
        <Link to="/docs/operations" className="text-primary underline">
          Operations
        </Link>{" "}
        for rate limits and correlation headers.
      </p>
    </DocsPage>
  );
}
