// The published client entry: the hosted-checkout client and its shapes. The server is the ./server entry; the example apps stay out of the package.
export {
  HostedCheckoutClient,
  Wake,
  isOpenableUrl,
  requireOpenableUrl,
  type HostedCheckoutClientOptions,
  type RenewalResult,
  type WaitOptions,
} from "./core/hosted-checkout-client.ts";
// The client half of the server entry's `devAccountHeader`: local development only.
export { devAccountHeaders } from "./core/example-flows.ts";
export { verifyPurchaseWithProvider } from "./core/iapkit-verification.ts";
export * from "./core/types.ts";
