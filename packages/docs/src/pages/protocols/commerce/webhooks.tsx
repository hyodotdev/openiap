import CommerceImplementationComparison from '../../../components/CommerceImplementationComparison';
import AnchorLink from '../../../components/AnchorLink';
import Callout from '../../../components/Callout';
import CodeBlock from '../../../components/CodeBlock';
import DataTable from '../../../components/DataTable';
import type { DataTableColumn } from '../../../components/DataTable';
import ExternalRedirect from '../../../components/ExternalRedirect';
import SEO from '../../../components/SEO';
import { useScrollToHash } from '../../../hooks/useScrollToHash';
import commerceEventSchema from '@hyodotdev/openiap-commerce-protocol/generated/schemas/commerce-event.schema.json';
import { Link, useLocation } from 'react-router-dom';
import { COMMERCE_PROTOCOL_LINKS } from '../../../lib/config';

const KNOWN_COMMERCE_EVENT_TYPES =
  commerceEventSchema.properties.eventType.examples;

const SPEC_URL = `${COMMERCE_PROTOCOL_LINKS.spec}#94-webhook-contract`;
const ENTITLEMENT_SPEC_URL = `${COMMERCE_PROTOCOL_LINKS.spec}#23-entitlement`;
const DESTINATION_SPEC_URL = `${COMMERCE_PROTOCOL_LINKS.spec}#945-destination-safety`;
const GRAPHQL_CONTRACT_URL =
  'https://github.com/hyodotdev/openiap/tree/main/specs/commerce-protocol/schema';
const SIGNATURE_VECTORS_URL =
  'https://github.com/hyodotdev/openiap/blob/main/specs/commerce-protocol/vectors/signatures.json';
const LEGACY_IAPKIT_HASHES = new Set([
  '#outbound',
  '#setup',
  '#processing',
  '#app-refresh',
]);

interface HeaderRow {
  header: string;
  value: string;
  authority: string;
}

const HEADER_ROWS: HeaderRow[] = [
  {
    header: 'openiap-signature',
    value: 'v1=<hex>, optionally repeated during rotation',
    authority: 'Verified against the exact body bytes',
  },
  {
    header: 'openiap-timestamp',
    value: 'Unix seconds at signing',
    authority: 'Part of the signed input',
  },
  {
    header: 'openiap-event-id',
    value: 'The eventId value',
    authority: 'Convenience only; trust the signed body',
  },
  {
    header: 'openiap-delivery-id',
    value: 'One delivery-attempt chain',
    authority: 'Operational correlation only',
  },
];

const HEADER_COLUMNS: DataTableColumn<HeaderRow>[] = [
  { header: 'Header', cell: (row) => <code>{row.header}</code> },
  { header: 'Value', cell: (row) => row.value },
  { header: 'Role', cell: (row) => row.authority },
];

interface ResponseRow {
  response: string;
  behavior: string;
}

const RESPONSE_ROWS: ResponseRow[] = [
  { response: '2xx', behavior: 'Delivered' },
  { response: '408, 429, 5xx', behavior: 'Retry' },
  { response: '3xx', behavior: 'Permanent failure; do not follow' },
  { response: 'Other 4xx', behavior: 'Permanent failure; do not retry' },
  { response: 'Timeout or connection error', behavior: 'Retry' },
];

const RESPONSE_COLUMNS: DataTableColumn<ResponseRow>[] = [
  { header: 'Consumer response', cell: (row) => <code>{row.response}</code> },
  { header: 'Emitter behavior', cell: (row) => row.behavior },
];

function Webhooks() {
  useScrollToHash();

  const { hash } = useLocation();
  if (LEGACY_IAPKIT_HASHES.has(hash)) {
    return <ExternalRedirect to="https://kit.openiap.dev/docs/webhooks" />;
  }

  return (
    <div className="doc-page">
      <SEO
        title="Commerce Protocol Webhook Contract"
        description="The vendor-neutral OpenIAP Commerce Protocol contract for signed, retrying server-to-server event delivery."
        path="/protocols/commerce/webhooks"
        keywords="OpenIAP Commerce Protocol webhook, signed commerce events, HMAC webhook, idempotent webhook consumer"
      />
      <h1>Events &amp; webhooks</h1>
      <p>
        An <strong>event</strong> describes something that changed, such as
        Alice canceling renewal. A <strong>webhook</strong> is the HTTP message
        that carries that event from the provider to your backend.
      </p>
      <p>
        Use events to keep your backend or data service informed while the app
        is closed. Cancellation turns renewal off; it does not remove Alice’s
        remaining paid time. Read current entitlements when you need an
        authoritative access decision.
      </p>
      <CommerceImplementationComparison topic="events" />
      <pre>
        <code>Store → conforming backend → consumer HTTPS endpoint</code>
      </pre>
      <p>
        To receive events in your product, start with the{' '}
        <a
          href={`${COMMERCE_PROTOCOL_LINKS.example}/blob/main/docs/receiver.md`}
        >
          working receiver and setup guide
        </a>
        . Run <code>npm run demo:consumer</code> in the example project to see
        accepted, repeated, and tampered deliveries before connecting a
        provider.
      </p>
      <Callout kind="important">
        Register your backend’s HTTPS address with the provider. Its signed
        messages go to that backend, not directly to the mobile app. Your
        backend owns login, access enforcement, and any device notifications.
      </Callout>

      <section>
        <AnchorLink id="request" level="h2">
          Request
        </AnchorLink>
        <p>
          The emitter sends <code>POST</code> to a public HTTPS URL supplied
          directly by the consumer. The content type is{' '}
          <code>application/json</code>, and the body is one Commerce Protocol
          event document. The body is not compressed:{' '}
          <code>Content-Encoding</code> is absent or <code>identity</code>,
          because compression would make the exact signed bytes ambiguous.
        </p>
        <DataTable
          columns={HEADER_COLUMNS}
          rows={HEADER_ROWS}
          rowKey={(row) => row.header}
        />
        <p>
          Headers help route and inspect a delivery, but the signed body is the
          authority. Read <code>eventId</code> from the parsed body rather than
          trusting the convenience header. A request carries exactly one{' '}
          <code>openiap-timestamp</code>, written as a base-10 integer with no
          sign.
        </p>
      </section>

      <section>
        <AnchorLink id="event-vocabulary" level="h2">
          Event vocabulary
        </AnchorLink>
        <p>Known event types named by Protocol 1.0 are:</p>
        <pre>
          <code>{KNOWN_COMMERCE_EVENT_TYPES.join(', ')}</code>
        </pre>
        <p>
          The schema value space is open: a later MINOR version may add another
          type. Read the event schema for the normative fields and apply only
          event types your consumer understands.
        </p>
      </section>

      <section>
        <AnchorLink id="signature" level="h2">
          Verify the signature before parsing
        </AnchorLink>
        <pre>
          <code>{`signature = "v1=" + lowercase_hex(
  HMAC_SHA256(secret, timestamp + "." + exactBodyBytes)
)`}</code>
        </pre>
        <ol>
          <li>
            Read the raw request bytes. Re-serializing JSON changes the signed
            input.
          </li>
          <li>
            Use the shared secret&apos;s exact UTF-8 bytes as the HMAC key,
            including any prefix your provider puts on it. Never strip a prefix
            or hex-decode the rest.
          </li>
          <li>
            Accept only when <code>|now - timestamp| &lt;= 300</code> seconds;
            otherwise reject it.
          </li>
          <li>
            Split <code>openiap-signature</code> on commas and accept any valid{' '}
            <code>v1=</code> value. Rotation may supply two signatures.
          </li>
          <li>Compare signatures in constant time.</li>
          <li>
            Parse the verified body (<code>400</code> if that fails) and take{' '}
            <code>eventId</code> from it, not from the header. Answer{' '}
            <code>200</code> without storing an <code>eventVersion</code> whose
            major you do not support, <code>400</code> when the event fails the
            published schema (every event carries{' '}
            <code>{commerceEventSchema.required.join(', ')}</code>), and{' '}
            <code>200</code> for event types you do not know. Then persist and
            deduplicate its <code>eventId</code> within the configured
            emitter/project scope before answering <code>2xx</code>. An ID from
            one emitter must not suppress another emitter&apos;s event.
          </li>
        </ol>
        <Callout kind="warning">
          Never log the signing secret, raw receipts, credentials, or personal
          data. Treat every optional provider extension as untrusted input.
        </Callout>
        <AnchorLink id="receiver" level="h3">
          Check the signature in TypeScript
        </AnchorLink>
        <p>
          This helper runs the signature checks above for any web-standard{' '}
          <code>Request</code> (Bun, Deno, Hono, Next.js route handlers).
        </p>
        <CodeBlock language="typescript">{`import { Buffer } from 'node:buffer';
import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * The raw body when a signature matches any currently valid secret (two during
 * rotation), otherwise null (answer 401).
 */
export async function verifySignature(request: Request, secrets: string[]) {
  const rawBody = Buffer.from(await request.arrayBuffer()); // never re-serialize
  // One header of digits only; a repeated header arrives comma-joined and fails.
  const timestamp = request.headers.get('openiap-timestamp') ?? '';
  if (!/^\\d+$/.test(timestamp) || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) {
    return null;
  }
  const expected = secrets.map((secret) =>
    Buffer.from(
      'v1=' + createHmac('sha256', secret).update(\`\${timestamp}.\`).update(rawBody).digest('hex'),
    ),
  );
  const signatures = (request.headers.get('openiap-signature') ?? '')
    .split(',')
    .map((value) => Buffer.from(value.trim()));
  const valid = signatures.some((value) =>
    expected.some((key) => value.length === key.length && timingSafeEqual(value, key)),
  );
  return valid ? rawBody.toString('utf8') : null;
}`}</CodeBlock>
        <p>
          The helper covers steps 1 to 5. A signed body is not yet a valid
          event, so your handler then runs step 6, as in the{' '}
          <a href={COMMERCE_PROTOCOL_LINKS.spec}>specification</a>&apos;s
          consumer walkthrough (§9.5).
        </p>
      </section>

      <section>
        <AnchorLink id="delivery" level="h2">
          Delivery is duplicate-capable and unordered
        </AnchorLink>
        <p>
          An emitter retries transient failures with exponential backoff and
          eventually stops and dead-letters an unaccepted delivery. A consumer
          may receive zero, one, or several copies. Acknowledge after durable
          ingestion and before slow downstream work. Keep those downstream
          effects idempotent on the stable <code>eventId</code>.
        </p>
        <DataTable
          className="webhook-response-table"
          columns={RESPONSE_COLUMNS}
          rows={RESPONSE_ROWS}
          rowKey={(row) => row.response}
        />
        <p>
          Retries and independent queues can reorder events. Consumers use{' '}
          <code>occurredAt</code> to prevent an older snapshot from overwriting
          newer state, while still processing independent idempotent effects.
        </p>
        <p>
          A subscription's <code>active</code> value is a snapshot at{' '}
          <code>processedAt</code>. Never grant access at or after its{' '}
          <code>expiresAt</code>; refresh current access when needed.{' '}
          <a href={ENTITLEMENT_SPEC_URL} target="_blank" rel="noreferrer">
            SPEC.md §2.3
          </a>{' '}
          defines the entitlement rule. See also{' '}
          <Link to="/protocols/commerce/getting-started#ongoing-access">
            ongoing access
          </Link>
          .
        </p>
      </section>

      <section>
        <AnchorLink id="destination-safety" level="h2">
          Destination safety
        </AnchorLink>
        <p>
          Emitters accept public HTTPS destinations only. They reject embedded
          credentials and every address that is not globally routable unicast;{' '}
          <a href={DESTINATION_SPEC_URL} target="_blank" rel="noreferrer">
            SPEC.md §9.4.5
          </a>{' '}
          lists the blocked ranges, including IPv4-mapped IPv6 spellings. They
          validate every resolved address, do not follow redirects, and connect
          only to a validated public address, by pinning it or verifying the
          connected peer before sending bytes.
        </p>
      </section>

      <section>
        <AnchorLink id="resources" level="h2">
          Normative resources
        </AnchorLink>
        <ul>
          <li>
            <a href={SPEC_URL} target="_blank" rel="noreferrer">
              Webhook contract
            </a>{' '}
            — request, signature, response, delivery, and destination rules
          </li>
          <li>
            <a href={GRAPHQL_CONTRACT_URL} target="_blank" rel="noreferrer">
              GraphQL contract
            </a>{' '}
            — the human-readable wire structure and validation directives
          </li>
          <li>
            <a href={SIGNATURE_VECTORS_URL} target="_blank" rel="noreferrer">
              Signature vectors
            </a>{' '}
            — reproducible valid and rejected cases
          </li>
        </ul>
      </section>
    </div>
  );
}

export default Webhooks;
