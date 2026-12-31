import { Callout } from "./Callout";

/** The status note every Stripe, Paddle and Microsoft Store section opens with. */
export function AlphaCallout() {
  return (
    <Callout kind="warning" title="Alpha">
      <p>
        Stripe, Paddle and Microsoft Store support may change or be removed
        between releases. It has run against the Stripe and Paddle sandboxes and
        free Microsoft Store add-ons, not yet against a live payment.
      </p>
    </Callout>
  );
}
