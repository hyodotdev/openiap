import {
  PurchaseError,
  type AdapterCapabilities,
  type AdapterDescriptor,
  type BillingRoute,
  type CheckoutProduct,
  type SubscriptionPeriod,
} from "./types.ts";

export function errorText(error: unknown): string {
  return error instanceof PurchaseError
    ? `${error.code}: ${error.message}`
    : String(error);
}

export function isCode(
  error: unknown,
  code: PurchaseError["code"],
): error is PurchaseError {
  return error instanceof PurchaseError && error.code === code;
}

/** The three kinds the example screens tell apart. */
export type ProductKind = "consumable" | "non-consumable" | "subscription";

export function kindOf(product: CheckoutProduct): ProductKind {
  if (product.type === "subs") return "subscription";
  return product.isConsumableWeb ? "consumable" : "non-consumable";
}

/** "month", or "3 months"; "period" when the unit is unknown. */
export function periodLabel({ unit, value }: SubscriptionPeriod): string {
  const name = unit === "unknown" ? "period" : unit;
  return value === 1 ? name : `${value} ${name}s`;
}

/** The plan's billing period; undefined for a one-time product. */
export function periodOf(product: CheckoutProduct): string | undefined {
  return product.type === "subs"
    ? periodLabel(product.subscriptionPeriodWeb)
    : undefined;
}

/** What the development sign-in accepts as an account id. */
export function isAccountId(value: string): boolean {
  return /^[\w.-]{1,64}$/.test(value);
}

/** The sample server's development sign-in: it trusts this header. A real app sends its own session instead. */
export function devAccountHeaders(
  accountId: string,
): () => Record<string, string> {
  return () => ({ "x-openiap-account": accountId });
}

/** How each billing route reads on the example screens. */
export const BILLING_ROUTE_LABEL: Record<BillingRoute, string> = {
  store: "the app store that distributes the app",
  direct: "the app's own checkout (no app store on this channel)",
};

export interface ExampleFlow {
  id: string;
  icon: string;
  title: string;
  subtitle: string;
  accentColor: string;
  /** The capability this flow needs; flows without one always run. */
  requires?:
    | "subscription"
    | "offerCode"
    | "alternativeBilling"
    | "appOwnership";
}

/** The home menu every OpenIAP example app shows (see libraries/expo-iap/example/app/index.tsx). */
export const EXAMPLE_FLOWS: readonly ExampleFlow[] = [
  {
    id: "all-products",
    icon: "📱",
    title: "All Products",
    subtitle: "Browse products, prices and offers",
    accentColor: "#EF4444",
  },
  {
    id: "purchase-flow",
    icon: "🛒",
    title: "Purchase",
    subtitle: "Buy a product and follow its confirmation",
    accentColor: "#2563EB",
  },
  {
    id: "subscription-flow",
    icon: "🔄",
    title: "Subscription Flow",
    subtitle: "Subscribe and follow its confirmation",
    accentColor: "#16A34A",
    requires: "subscription",
  },
  {
    id: "available-purchases",
    icon: "📦",
    title: "Available Purchases",
    subtitle: "View past purchases",
    accentColor: "#7C3AED",
  },
  {
    id: "offer-code",
    icon: "🎁",
    title: "Offer Code Redemption",
    subtitle: "Redeem promo codes",
    accentColor: "#4B5563",
    requires: "offerCode",
  },
  {
    id: "alternative-billing",
    icon: "🌐",
    title: "Alternative Billing",
    subtitle: "External payment links",
    accentColor: "#EA580C",
    requires: "alternativeBilling",
  },
  {
    id: "app-ownership",
    icon: "🔐",
    title: "App Ownership",
    subtitle: "Check the app came from its store",
    accentColor: "#0891B2",
    requires: "appOwnership",
  },
];

/** Why a flow does not run, by billing route. The only `store` route today is the Microsoft Store, so its reasons name it; `direct` is the app's own hosted checkout. */
const UNSUPPORTED_REASON: Record<
  BillingRoute,
  Record<NonNullable<ExampleFlow["requires"]>, string>
> = {
  store: {
    subscription: "This adapter does not sell subscriptions.",
    offerCode:
      "The Microsoft Store has no offer-code sheet for an app; offer codes are redeemed in the Store, which then grants the add-on.",
    alternativeBilling:
      "The Microsoft Store sheet takes the payment and the Store bills it; it offers an app no alternative billing.",
    appOwnership: "This adapter cannot read the app's own store license.",
  },
  direct: {
    subscription: "This adapter does not sell subscriptions.",
    offerCode:
      "Hosted checkout has no app-store offer-code sheet; a payment provider's coupon would be a server-side checkout option.",
    alternativeBilling:
      "Hosted checkout already is the payment path on this channel; there is no app-store billing to replace.",
    appOwnership:
      "A web page or an app you distribute yourself has no app-store license to verify.",
  },
};

/** Null when the flow runs on this adapter, otherwise why it does not. */
export function unsupportedReason(
  flow: ExampleFlow,
  descriptor: AdapterDescriptor,
): string | null {
  if (!flow.requires) return null;
  const support: AdapterCapabilities[typeof flow.requires] =
    descriptor.capabilities[flow.requires];
  return support === "supported"
    ? null
    : UNSUPPORTED_REASON[descriptor.billingRoute][flow.requires];
}
