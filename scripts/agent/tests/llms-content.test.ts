import { describe, expect, test } from "bun:test";
import * as fs from "fs";
import * as path from "path";
import { CONTEXT_OUTPUTS } from "../context-files.js";

const projectRoot = path.resolve(import.meta.dir, "../../..");
const quickReference = fs.readFileSync(
  path.join(projectRoot, CONTEXT_OUTPUTS.llmsQuick),
  "utf-8",
);
const fullReference = fs.readFileSync(
  path.join(projectRoot, CONTEXT_OUTPUTS.llmsFull),
  "utf-8",
);
const kitQuickReference = fs.readFileSync(
  path.join(projectRoot, "packages/kit/public/llms.txt"),
  "utf-8",
);
const compiledContext = fs.readFileSync(
  path.join(projectRoot, CONTEXT_OUTPUTS.context),
  "utf-8",
);

describe("generated LLM references", () => {
  test("connects SDK selection to current implementation inputs and evidence", () => {
    for (const reference of [quickReference, fullReference]) {
      expect(reference).toContain("https://openiap.dev/languages");
      expect(reference).toContain("https://openiap.dev/docs/setup/framework");
      expect(reference).toContain(
        "https://openiap.dev/commerce-example/build-brief.md",
      );
      expect(reference).toContain(
        "https://openiap.dev/commerce-example/integration-brief.md",
      );
      expect(reference).toContain(
        "https://github.com/hyodotdev/openiap/tree/main/packages/kit",
      );
      expect(reference).toContain(
        "Separate fixture checks, real store sandbox tests, and profile conformance",
      );
      expect(reference).not.toContain(
        "openiap-commerce-protocol-example/blob/main/BUILD.md",
      );
      expect(reference).not.toContain(
        "openiap-commerce-protocol-example/blob/main/INTEGRATE.md",
      );
    }
  });

  test("keeps IAPKit product notes out of the OpenIAP AI reference", () => {
    expect(kitQuickReference).toContain("includeClientPayload=true");
    expect(kitQuickReference).toContain("includeClientPayload: true");
    expect(fullReference).not.toContain(kitQuickReference.trim());
    expect(fullReference).not.toContain("# IAPKit Internal Webhook Mapping");
    expect(fullReference).not.toContain("## Dashboard order lookup");
    expect(fullReference).toContain(
      "# OpenIAP Commerce Protocol Specification 1.0",
    );
    expect(fullReference).toContain("https://kit.openiap.dev/llms.txt");
  });

  test("documents the Commerce Protocol without a central dependency", () => {
    for (const generatedReference of [quickReference, fullReference]) {
      expect(generatedReference).toContain("OpenIAP Commerce Protocol");
      expect(generatedReference).toContain(
        "https://openiap.dev/protocols/commerce",
      );
      expect(generatedReference).toContain(
        "https://openiap.dev/protocols/commerce/webhooks",
      );
      expect(generatedReference).toContain(
        "https://github.com/hyodotdev/openiap/tree/main/specs/commerce-protocol/schema",
      );
    }
    expect(quickReference).toContain("requires no OpenIAP account");
    expect(compiledContext).toContain("# OPENIAP COMMERCE PROTOCOL");
    expect(compiledContext).toContain(
      "# OpenIAP Commerce Protocol Specification 1.0",
    );
  });

  test("uses the current product request and error-code shapes", () => {
    expect(quickReference).toContain(
      "skus: ['com.app.premium', 'com.app.pro']",
    );
    expect(quickReference).not.toContain("products: [");
    expect(quickReference).toContain("ErrorCode.UserCancelled");
    expect(quickReference).toContain("| user-cancelled |");
    expect(quickReference).toContain("| purchase-in-progress |");
    expect(quickReference).toContain("code: ErrorCode;");
    expect(quickReference).toContain(
      "subResponseCodeAndroid?: SubResponseCodeAndroid | null;",
    );
    expect(quickReference).toContain(
      "type PurchaseState = 'pending' | 'purchased' | 'unknown';",
    );
    expect(quickReference).not.toContain("'restored'");
    expect(quickReference).toContain(
      "const purchase = await openRedeemOfferCode();",
    );
    expect(quickReference).not.toContain(
      "openRedeemOfferCodeAndroid() - Deprecated; use openRedeemOfferCode() (removal in client protocol 1.0.0)",
    );
    expect(quickReference).not.toContain(
      "presentCodeRedemptionSheetIOS() - Deprecated; use openRedeemOfferCode() (removal in client protocol 1.0.0)",
    );
    expect(quickReference).not.toContain(
      "openRedeemOfferCodeAndroid() - Open Play offer-code redemption page",
    );
    expect(fullReference).toContain("cross-platform `openRedeemOfferCode`");
  });

  test("uses canonical platform keys and excludes legacy API references", () => {
    expect(fullReference).toContain(
      "request: { apple: { sku: 'premium' }, google: { skus: ['premium'] } }",
    );
    for (const generatedReference of [fullReference, compiledContext]) {
      expect(generatedReference).not.toContain(
        "request: { ios: { sku: 'premium' }, android: { skus: ['premium'] } }",
      );
      expect(generatedReference).not.toContain(
        "# react-native-iap API Reference (Legacy)",
      );
      expect(generatedReference).not.toContain("# expo-iap API Reference");
      expect(generatedReference).not.toContain("E_USER_CANCELLED");
      expect(generatedReference).not.toContain("fetchProducts(['");
      expect(generatedReference).not.toContain("requestPurchase({ sku:");
    }
    expect(fullReference).toContain("type: ProductQueryType.InApp");
    expect(fullReference).toContain("iap.purchaseUpdatedListener.listen");
    expect(fullReference).toContain(
      ".finishTransaction(purchase: purchase, isConsumable: false)",
    );
    expect(fullReference).toContain(
      "await GodotIapPlugin.fetch_products(request)",
    );
    expect(fullReference).toContain("val products = iap.fetchProducts {");
  });

  test("finishes the non-consumable premium samples only after verify and grant", () => {
    const minimalUsage = fullReference
      .split("## Minimal Usage by Framework")[1]
      ?.split("\n---\n")[0];
    expect(minimalUsage).toBeDefined();
    const consumableFlags = [
      ...(minimalUsage ?? "").matchAll(/isConsumable(?::| =) (\w+)/g),
    ].map((match) => match[1]);
    expect(consumableFlags).toEqual(["false", "false", "false", "false"]);
    for (const step of [
      /verifyOnServer\(purchase\)[\s\S]*grantPremium\(purchase\)[\s\S]*finishTransaction\(\{ purchase, isConsumable: false \}\)/,
      /await verifyOnServer\(purchase\)[\s\S]*await grantPremium\(purchase\)[\s\S]*finishTransaction\(purchase: purchase, isConsumable: false\)/,
      /verifyOnServer\(purchase\)[\s\S]*grantPremium\(purchase\)[\s\S]*finishTransaction\(purchase = purchase, isConsumable = false\)/,
      /VerifyOnServerAsync\(purchase\)[\s\S]*GrantPremiumAsync\(purchase\)[\s\S]*isConsumable: false/,
      /verify_on_server\(purchase\)[\s\S]*grant_premium\(purchase\)[\s\S]*finish_transaction_dict\(purchase, false\)/,
    ]) {
      expect(minimalUsage).toMatch(step);
    }

    const quickListener = quickReference
      .split("## Events (React Native/Expo)")[1]
      ?.split("## Core Types")[0];
    expect(quickListener).toMatch(
      /if \(!\(await verifyOnServer\(purchase\)\)\) return;\s*await grantPremium\(purchase\);\s*await finishTransaction\(\{ purchase, isConsumable: false \}\)/,
    );
    expect(quickListener?.match(/finishTransaction\(/g)).toHaveLength(1);
  });

  test("names current APIs and the full purchase identity", () => {
    expect(quickReference).not.toContain("getStorefrontIOS");
    expect(quickReference).toContain("getPromotedProductIOS");
    expect(quickReference).toContain(
      "const evidence = await verifyAppOwnership(",
    );
    const purchaseCommon = quickReference.match(
      /interface PurchaseCommon \{([\s\S]*?)\n\}/,
    )?.[1];
    expect(purchaseCommon).toContain("store: IapStore;");
    expect(purchaseCommon).toContain("storeId: string;");
    for (const reference of [quickReference, fullReference]) {
      expect(reference).toContain("`react-native-iap` 17.0.0");
      expect(reference).toContain(
        "https://openiap.dev/docs/updates/migration#client-protocol-1-removals",
      );
    }
  });

  test("states the fixture-evidence limit once", () => {
    for (const reference of [quickReference, fullReference]) {
      expect(
        reference.match(/Every recorded run in this reference uses fixture/g),
      ).toHaveLength(1);
      expect(reference).not.toContain("simulated store");
      expect(reference).not.toContain("fixture store responses");
    }
  });

  test("keeps hook store calls in lifecycle and user-event boundaries", () => {
    const reactNativeExpo = fullReference
      .split("### React Native / Expo")[2]
      ?.split("### Flutter")[0];

    const effectBody = reactNativeExpo?.match(
      /useEffect\(\(\) => \{([\s\S]*?)\n  \}, \[connected, fetchProducts\]\);/,
    )?.[1];
    const onPressBody = reactNativeExpo?.match(
      /onPress=\{\(\) => \{\n([\s\S]*?)\n      \}\}/,
    )?.[1];

    expect(effectBody).toContain("void fetchProducts");
    expect(reactNativeExpo?.match(/\bfetchProducts\s*\(/g)).toHaveLength(1);
    expect(reactNativeExpo).toContain("disabled={!connected}");
    expect(onPressBody).toContain("void requestPurchase({");
    expect(onPressBody).toContain("}).catch((error) => {");
    expect(onPressBody).toContain("Purchase dispatch failed:");
  });

  test("documents every Android production source set", () => {
    expect(compiledContext).toContain(
      "main/java/dev/hyo/openiap/       # Shared contracts and store facade",
    );
    expect(compiledContext).toContain(
      "play/java/dev/hyo/openiap/       # Google Play Billing implementation",
    );
    expect(compiledContext).toContain(
      "horizon/java/dev/hyo/openiap/    # Meta Horizon implementation",
    );
    expect(compiledContext).toContain(
      "amazon/java/dev/hyo/openiap/     # Amazon Appstore implementation",
    );
    expect(compiledContext).not.toContain("Amazon Appstore / Vega OS");
    expect(compiledContext).not.toContain("Amazon Appstore, and Vega OS");
    expect(compiledContext).not.toContain("Models.kt");
  });

  test("documents the generated fetch-products contract", () => {
    expect(compiledContext).toContain(
      "public func fetchProducts(_ params: ProductRequest) async throws -> FetchProductsResult",
    );
    expect(compiledContext).toContain(
      "suspend fun fetchProducts(params: ProductRequest): FetchProductsResult",
    );
    expect(compiledContext).not.toContain(
      "fetchProducts(_ productIds: [String]) async throws -> [ProductIOS]",
    );
    expect(compiledContext).not.toContain(
      "fetchProducts(productIds: List<String>): List<ProductAndroid>",
    );
  });
});
