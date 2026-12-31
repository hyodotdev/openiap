import { errorText, type ExampleFlow } from "../../../core/example-flows.ts";
import { button, h, header } from "../dom.ts";
import type { App } from "../purchase-parts.ts";

/** Why this channel does not run a flow, with the Store's own page where that does the same. */
export function unsupported(
  { shop }: App,
  flow: ExampleFlow,
  reason: string,
): HTMLElement[] {
  const redeemCode = flow.id === "offer-code" ? shop.redeemCode : undefined;
  const redeemStatus = h("p", { class: "muted" });
  return [
    header(flow.title, flow.subtitle),
    h(
      "div",
      { class: "content" },
      h(
        "div",
        { class: "card", "data-unsupported": flow.id },
        h("strong", {}, `Not supported on ${shop.descriptor.channel}`),
        h("p", { class: "muted" }, reason),
        redeemCode &&
          button(
            "Open Store redemption",
            { class: "primary block", id: "open-redemption" },
            () =>
              void redeemCode().then(
                () => (redeemStatus.textContent = "Opened."),
                (error: unknown) =>
                  (redeemStatus.textContent = errorText(error)),
              ),
          ),
        redeemCode && redeemStatus,
      ),
    ),
  ];
}
