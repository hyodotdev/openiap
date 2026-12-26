import { Callout } from "./Callout";
import { CodeBlock } from "./CodeBlock";

/** Where Stripe, Paddle and Microsoft Store credentials go; `entry` is one store's JSON. */
export function DeploymentCredentials({ entry }: { entry: string }) {
  return (
    <>
      <p>
        Project settings have no fields for this store yet. Set{" "}
        <code>IAPKIT_DIRECT_STORES_CONFIG</code> in the secret environment of
        the Convex deployment, with one entry per project:
      </p>
      <CodeBlock title="IAPKIT_DIRECT_STORES_CONFIG" language="json">
        {`{
  "projects": [
    {
      "projectId": "<Convex projects id>",
${entry.replace(/^/gm, "      ")}
    }
  ]
}`}
      </CodeBlock>
      <Callout kind="note" title="Who can set it">
        <p>
          Only the operator of the deployment. On kit.openiap.dev that is the
          OpenIAP maintainers; to set it yourself, self-host IAPKit. A malformed
          entry reads as not configured; the deployment's log names the field to
          check, never its value.
        </p>
      </Callout>
    </>
  );
}
