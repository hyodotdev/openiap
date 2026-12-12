// The published client entry: the hosted-checkout client and its shapes. The server is the ./server entry; the example apps stay out of the package.
export {
  HostedCheckoutClient,
  Wake,
  type HostedCheckoutClientOptions,
  type RenewalResult,
  type WaitOptions,
} from "./core/hosted-checkout-client.ts";
export { verifyPurchaseWithProvider } from "./core/iapkit-verification.ts";
export * from "./core/types.ts";
