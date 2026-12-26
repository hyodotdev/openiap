import { errorText } from "../../../core/example-flows.ts";
import { button, h, header, setBusy } from "../dom.ts";
import type { App } from "../purchase-parts.ts";

/** Reads the app's own Store license; only the Store build opens this screen. */
export function appOwnership({ shop }: App): HTMLElement[] {
  const result = h("p", { id: "app-ownership-result", class: "mono" });
  const check = button(
    "Check app ownership",
    { class: "primary block", id: "check-ownership" },
    () => {
      if (!shop.appLicense) return;
      setBusy(check, true);
      check.textContent = "Checking app ownership…";
      result.textContent = "";
      shop
        .appLicense()
        .then(({ status, storeId, reason }) => {
          result.textContent = [
            `Status: ${status}`,
            `Store ID: ${storeId}`,
            `Reason: ${reason ?? "none"}`,
          ].join("\n");
        })
        .catch((error: unknown) => {
          result.textContent = errorText(error);
        })
        .finally(() => {
          setBusy(check, false);
          check.textContent = "Check app ownership";
        });
    },
  );
  return [
    header("App Ownership", "Check the app came from its store."),
    h(
      "div",
      { class: "content" },
      h(
        "div",
        { class: "card" },
        h(
          "p",
          {},
          "The Microsoft Store reports this app's own license; a trial counts as licensed. Unknown is inconclusive; send evidence to your backend for verification.",
        ),
        check,
        result,
      ),
    ),
  ];
}
