# Normalized commerce events

How a store notification becomes something an analytics pipeline, a SaaS
platform or a custom backend can consume without parsing Apple or Google
payloads.

## What IAPKit is, and is not

IAPKit is one open-source implementation of the server side of OpenIAP. It
validates receipts, keeps canonical subscription state, derives entitlement and
publishes normalized commerce events.

It is not a paywall builder, an experimentation platform, a CRM or an analytics
product. Those consume IAPKit; they are not built inside it. OpenIAP does not
require IAPKit, and IAPKit does not require any particular downstream vendor.

## Architecture

```text
Apple ASN v2 / Google RTDN / Amazon RTN
        │
        ▼
  Store adapter            purchases/{ios,android,horizon,amazon}.ts
        │                  webhooks/{apple,google,amazon}.ts
        ▼
  Validation / normalization   webhooks/shared.ts  →  webhookEvents
        │
        ▼
  Lifecycle engine          subscriptions/stateMachine.ts   (pure)
        │
        ▼
  Canonical subscription    subscriptions                    (+ entitlement gate)
        │
        ▼
  Normalized commerce event commerce/contract.ts → commerceEvents
        │
        ▼
  Outbound delivery         commerce/delivery.ts → developer HTTPS endpoint
```

## Five things that are not the same

| Concept        | Table            | Meaning                                              |
| -------------- | ---------------- | ---------------------------------------------------- |
| Transaction    | `purchases`      | One validated receipt/token verification             |
| Subscription   | `subscriptions`  | Canonical per-`purchaseToken` lifecycle record       |
| Entitlement    | _computed_       | Whether access should be granted right now           |
| Store event    | `webhookEvents`  | What a store said, in the store's own vocabulary     |
| Commerce event | `commerceEvents` | What happened, in IAPKit's vocabulary, for consumers |

Entitlement is derived, not stored: `stateMachine.ts` returns `active` alongside
each transition and `/v1/subscriptions/status` applies the same rule. A single
source avoids the classic drift between a cached flag and the record it came
from. `commerceEvents.entitlementActive` denormalizes that answer onto the
event, and the delivered body carries it as `subscription.active`, so a consumer
can act without joining back.

## Amazon subscription lifecycle (beta)

Canonical Amazon subscriptions and lifecycle events are in beta. RVS verification
and background rechecks update subscription state automatically; leaving the
optional RTN topic ARN blank disables notifications only. Live SNS delivery and
LAT renewal, cancellation, elapsed expiry and server entitlement revocation remain
unverified. Validate these transitions before relying on the beta for production
access. The [Amazon guide](https://kit.openiap.dev/docs/verification/amazon)
records setup and testing limits.

Amazon RTN uses the existing store lifecycle URL with an SNS-signed envelope.
The project pins its topic ARN and Android package; the receiver authenticates
both and refreshes RVS before writing purchase, canonical subscription and
commerce state in one transaction. Message identity is project/source scoped.
Each RVS request reserves ordering before contacting the store, so a delayed
older result cannot overwrite newer verified state. Unknown RTN types still
refresh RVS; they do not invent a transition.

A valid subscription remains active when auto-renew turns off. `renewalDate`
is a renewal hint, never an expiry deadline. Verified invalidation or non-null
`cancelDate` removes access. RTN expiration and renewal labels are emitted only
with a fresh RVS verdict; the signed notice alone grants nothing. An immediate
plan replacement also verifies the related receipt before transferring an
existing binding, with erasure and ownership checks preserved. Store and test
provenance remain Amazon, even though its native platform is Android. RVS
provides no authoritative price, so these events carry no revenue amount.

App Tester does not send RTN. Local cancellation is not proof of RVS expiry or
server revocation. LAT test receipts use the production endpoint and real
shared secret; verified RVS beta/test flags identify their Sandbox provenance.
Live lifecycle evidence is tracked separately in
[discussion #522](https://github.com/hyodotdev/openiap/discussions/522).

## Account access for Amazon and Horizon

Commerce Protocol `bindPurchase` connects a verified Amazon receipt or Horizon
store-user/SKU pair to one app account in `purchases.appUserId`. The backend
calling it must establish that the store account belongs to its signed-in user.
Bindings cannot move between app accounts through this operation. Only evidence
currently in state `ENTITLED` binds. Amazon consumables verify as
`READY_TO_CONSUME` and answer `bound: false`, because the application’s own
ledger fulfills them once; Horizon's `verify_entitlement` returns no product type. An app
account holds at most 20 bound Amazon, Horizon, Stripe and Paddle purchases per
project; Apple and Google one-time links are never rechecked and do not count. The 21st binding answers
`bound: false`, as §4.4 requires for every non-binding outcome, and IAPKit logs
the refusal; a new binding can never push an account past the read bound. Before
refusing, IAPKit releases the caller's own bound purchases the store no longer
honours, so refunded and revoked receipts cannot hold the cap for good. That
includes a subscription whose payment is overdue, which may recover later. A row
keeps its binding until the cap is actually contended, so the entitlements read
is unchanged until then; a released row needs a fresh `bindPurchase` before it
is read again.

A secret-key `/v1/subscriptions/bind-user` also links an Apple or Google
one-time purchase row that verify called valid, including a Google purchase
awaiting acknowledgment. Those links neither count toward the cap nor appear
in `entitlements`: IAPKit cannot recheck them with the store, so
`bindPurchase` stays subscription-only for Apple and Google.

The read fails closed rather than answering partially, so a store it cannot
reach fails the whole operation with `VERIFICATION_FAILED`. Disabling a store
the project already sells through has the same effect: the rows it granted stay
bound and valid, and omitting them would be a partial answer. Re-enabling the
store restores the read. Nothing else releases those rows — the recheck throws
before it can mark them invalid, so the bind cap never reclaims them, and only
`eraseUser` clears the binding.

`entitlements` rechecks these linked purchases with RVS or Meta Graph before
returning `productIds`. Rechecks draw on their own per-project bucket (300
tokens refilling at 5 per second, one token per bound purchase; a bucket holding
fewer tokens than the read costs answers `RATE_LIMITED` with a retry hint), so
access reads cannot starve receipt verification. Amazon rechecks also refresh
canonical subscription state; unchanged Horizon verdicts write nothing back.
The read rereads ownership after the network
calls; erasure or an upstream failure cannot turn the last saved verdict into
fresh access. Horizon adds no subscription rows or lifecycle dates. Amazon
subscriptions use the verified RVS fields and never infer expiry from a renewal
date. `subscriptionStatus` reports Apple, Google and Amazon subscription records;
use `entitlements` to authorize products.

Account erasure unlinks these purchases from the erased app user id and refuses
that id while its erasure job is retained (seven days), so the erased user’s own
verification or binding retries cannot relink it in that window. The evidence itself is
not tombstoned: a later `bindPurchase` from another app account, such as the
same person’s new account, creates a new association exactly like a first
binding. Apple and Google subscription records behave the same way
(`convex/subscriptions/internal.ts`): erasure unlinks the owner, and a later
bind or operator rebind associates the record again and clears the marker. When
a token rotation merges two records, a live binding on either side is a later
association than the erasure, so it survives and the marker does not carry. The
store-coverage run records the Amazon and Horizon rebind.
Consumable quantity and durable fulfillment remain the application’s ledger.

## Event vocabulary

The event types are the lifecycle transitions the state machine already
produces, renamed to a dotted form. There is deliberately no second taxonomy.

`subscription.started` · `subscription.renewed` ·
`subscription.recovered` · `subscription.entered_grace_period` ·
`subscription.entered_billing_retry` · `subscription.expired` ·
`subscription.canceled` · `subscription.uncanceled` ·
`subscription.revoked` · `subscription.refunded` ·
`subscription.product_changed` · `subscription.price_changed` ·
`subscription.deferred` · `subscription.paused` · `subscription.resumed`

Plus the entitlement delta, emitted only when the gate actually flips:
`entitlement.granted` · `entitlement.revoked`

For an Apple downgrade or scheduled crossgrade, top-level `productId` is the
next billing-period product while `subscription.productId` remains current until
renewal. An Apple `UPGRADE` applies the new product immediately.

When a lifecycle event applies a product switch, `previousProductId` names the
old product and `productId` names the new one. This includes an immediate Google
change and the Apple renewal where an earlier scheduled preference takes effect.
For a multi-item Google renewal, IAPKit matches the existing canonical product's
line item. When that item expires, IAPKit first selects the future line whose
`itemReplacement.productId` names the canonical product, then falls back to an
exactly-one future item. A multi-item product change or linked purchase uses the
same replacement metadata only for one active successor whose mode is neither
`DEFERRED` nor `KEEP_EXISTING`; otherwise it preserves the canonical product
instead of selecting an arbitrary item. A linked-token replacement still moves
the canonical row to the new token. An unlinked ambiguous multi-item purchase
is rejected before deduplication and retried until device receipt verification
establishes the canonical product; the retry then selects that product's line
item and applies the event once.
Google prepaid purchases and top-ups remain active with `willRenew: false` and
no `renewsAt`; a later top-up extends `expiresAt` without claiming auto-renewal.

Likewise, a scheduled price-change event carries the announced amount in
`price`; the canonical subscription and its revenue metrics keep the current
amount until a renewal applies the new price.

A no-op transition (a redelivery that changes nothing) emits nothing, so
consumers never count retries as activity.

One-time purchase notifications remain in `webhookEvents` for operations, but
this subscription vocabulary does not relabel them as subscription events.

### Versioning

`eventVersion` is `"1.0"`. Additive optional fields keep the major; a field that
changes meaning or disappears bumps it. Pin on the major.

## Idempotency

Emission runs inside the same Convex transaction as the lifecycle transition, so
it inherits the guarantees already proven there rather than adding a second
layer:

- `webhookEvents` dedupes on `(projectId, source, sourceNotificationId)`
- `webhookEvents.appliedAt` is a durable applied-marker, so a redelivery cannot
  reapply a transition
- each subscription retains the last store timestamp, ingestion tie-break and
  notification id, so stale events remain rejected after source-row pruning

If the transition commits, its events commit. If it rolls back, so do they.

Fan-out runs once in the emission transaction and creates one
`outboundDeliveries` row per `(eventId, destinationId)`.

### Ordering, per provider

Apple `originalTransactionId` is stable for the entitlement's lifetime, so
ordering within a subscription is well-defined. Google can reissue
`purchaseToken` across upgrade/downgrade; subscriptionsv2 enrichment supplies
the linked predecessor so IAPKit moves the canonical row to the new token and
retains a bounded successor chain. Late predecessor status events cannot create
a second logical subscription; refunds and revocations remain visible without
deactivating an active successor.

## Outbound delivery

Direction is store → IAPKit → developer backend. Server-to-server only; nothing
here is reachable from a shipped app and no client-pullable stream exists.

- `outboundDestinations` — project-owned HTTPS endpoints, optional event-type
  allow list, per-destination secret plus a rotation slot
- `outboundDeliveries` — one attempt chain per `(event, destination)`, and the
  dead-letter store: a row that exhausts its budget stays `failed` and can be
  replayed without re-deriving the event
- the cron claims one row immediately before each send, so destination changes
  and breaker trips fence later claims; an already in-flight request may still
  complete. Each lease also carries a token so a reclaimed row ignores a
  superseded result
- delivered history expires after 30 days; failed rows and their event payloads
  remain as dead letters until an operator replays or removes the destination
- each row keeps its last 20 attempts (time, outcome, status, latency, error
  class), never a response body. An admin re-send requeues the same row, so the
  body keeps its `eventId`; a project may re-send 30 rows a minute

### Registering a destination

Open the project's **Webhooks** tab to create, disable, rotate, or remove a
destination and to replay dead letters. All actions require organization admin:
a destination holds a signing secret and names an endpoint IAPKit will POST to,
so member access is not enough. Members can read delivery history, which shows
only each destination's host, not its description.

`create` returns the secret exactly once. No query ever returns it again —
`list` projects a fixed allow-list of fields that excludes both the secret and
its rotation slot. `rotateSecret` issues a new one and keeps the old valid for
24 hours so a receiver can roll without dropping in-flight deliveries. Another
rotation is rejected until that overlap ends. If a secret is compromised, an
admin can set `revokePrevious: true` during rotation to invalidate every prior
secret immediately instead of keeping the overlap.

### Signing

```text
openiap-signature: v1=<hex hmac-sha256 of "<timestamp>.<body>">
openiap-timestamp: <unix seconds>
openiap-event-id:  <commerceEvents id>
openiap-delivery-id: <outboundDeliveries id>
```

The timestamp is inside the signed material, so a captured body cannot be
replayed with a fresh header. Require one timestamp of digits only and
`Math.abs(nowSeconds - timestamp) <= 300` to reject stale and future
signatures. Then atomically record the signed body's `eventId` before side
effects; the event-id header is not signed and is never the idempotency
authority. During rotation the
signature header carries both values comma-separated; accept if either matches.

### Retries

Exponential backoff from 30s, capped at 6h, 14 attempts. `408`, `429` and `5xx`
retry; other `4xx` are permanent. Twenty consecutive failures park the
destination for manual review rather than hammering a dead endpoint forever.
A disabled destination queues nothing: an event emitted while it is disabled
gets no delivery row for it, so it is not sent after re-enabling and cannot be
re-sent.

### Safety

Destination URLs must be public HTTPS. Loopback, private, shared, reserved and
link-local ranges, `.internal`/`.local` names and embedded credentials are
rejected. Every A/AAAA answer is validated and the accepted address is pinned
through TLS so DNS rebinding cannot change the target. Redirects are not
followed, requests time out at 10s, and deployment-level egress policy remains
recommended as defense in depth.

Payloads carry no raw store envelope, receipt, credentials, source-webhook id or
subscription-row id. `sourceStoreEventId` is the store's own notification id
(ASN `notificationUUID` / RTDN `messageId`), which is what a developer can
cross-reference with the store. The public `eventId` and `projectId` remain in
the contract for receiver idempotency and routing. `transactionId` and
`originalTransactionId` appear only when the provider supplies those
identifiers; a Play purchase token is never mislabeled as a transaction id.

## Revenue data

`amountProvenance` records where a number came from — `store`, `catalog` or
`inferred` — and the three are never mixed silently. Store-authoritative prices
are preferred. Google prepaid subscriptions, whose lifecycle response omits a
price, use the matching Android catalog row and report `catalog`; other missing
amounts remain absent. Downstream revenue math should treat a missing amount as
unknown, not zero.

## Provider capabilities

`commerce/capabilities.ts` declares what is implemented, not what a store's API
theoretically allows. Consumers branch on it instead of assuming Apple-shaped
behavior everywhere.

|                            | Apple | Google | Meta/Horizon     | Amazon           |
| -------------------------- | ----- | ------ | ---------------- | ---------------- |
| Initial validation         | ✅    | ✅     | ✅               | ✅               |
| Server notifications       | ✅    | ✅     | ❌               | ✅               |
| Canonical subscription     | ✅    | ✅     | ❌               | ✅               |
| Renewal events             | ✅    | ✅     | ❌               | ✅               |
| Refund / revocation events | ✅    | ✅     | ❌               | ✅               |
| Expiration                 | ✅    | ✅     | ❌               | ✅               |
| Scheduled reconciliation   | ❌    | ❌     | ❌               | ✅               |
| Entitlements               | ✅    | ✅     | ⚠️ point-in-time | ⚠️ point-in-time |
| Store-authoritative amount | ✅    | ✅     | ❌               | ❌               |

IAPKit integrates only Meta's Graph `verify_entitlement` endpoint: a one-shot
check that the viewer owns the SKU. Meta does publish subscription and order
webhook fields and a subscriptions read API, but IAPKit uses neither, so it
receives no renewal or expiration signal and keeps no canonical subscription
record. Entitlement is answerable only at the moment it is asked.

Amazon RVS validates receipts and a five-minute worker processes rows that are
due on a 48-hour cadence. Backlog and retries can extend that interval. RVS
reports current receipt state. Verification and rechecks update canonical
subscriptions; signed RTN supplies lifecycle context after a fresh RVS check.
An immediate verified replacement moves the purchase binding from the canceled
receipt to its successor without increasing the account's bound-purchase count.
These capabilities describe implementation support; live lifecycle evidence
remains subject to the limits in discussion #522.

Apple and Google have no scheduled reconciliation pass. A notification lost past
the store's retry window is not self-healing. Receipt verification bootstraps a
token before its first store event, but never overwrites webhook-governed state
because a client can replay an older valid transaction.

An admin can re-sync one Apple or Google purchase or subscription from the
store API instead (`subscriptions/action.ts`). The server-side read is
authoritative, so it may update webhook-governed state. It is recorded as a
`StoreResync` source event, emits only `entitlement.granted` or
`entitlement.revoked` when the gate flips, and never moves an owner. Those
events carry no `sourceStoreEventId`, because no store notification caused them.
The gate flips against what the owner was last told: a store event or a re-sync
that reached the owner reports it, a verify reports nothing. A notification
older than the re-sync keeps the re-synced state and emits its lifecycle event
only when the event names that state (Commerce Protocol SPEC §9.1).

## Integrating without touching IAPKit core

Register a destination, then build the receiver the way the reference consumer
in [Commerce Protocol SPEC §9.5](https://github.com/hyodotdev/openiap/blob/main/specs/commerce-protocol/SPEC.md#95-example-consumer-flow)
does: verify the signature over the exact body bytes, record each `eventId`
once, and take access from `subscription.active` without granting past its
`expiresAt`. Nothing provider-specific is required, and no integration code
belongs in this package.

Call bind-user promptly after verification. If a store webhook arrives first,
IAPKit emits a correlated `entitlement.granted` after binding so the receiver
does not need a purchase token in the public payload.

This correlation uses a compact source snapshot retained with the subscription.
For subscriptions whose final source event was already pruned before that
snapshot existed, IAPKit cannot reconstruct the old event safely; bind promptly
or wait for the next store lifecycle event rather than inventing source fields.

A future `@openiap/integration-*` package would consume this contract from
outside; the contract does not depend on any downstream consumer.
