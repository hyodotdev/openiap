import { Link } from 'react-router-dom';
import AnchorLink from '../../../components/AnchorLink';
import CodeBlock from '../../../components/CodeBlock';
import LanguageTabs from '../../../components/LanguageTabs';
import SEO from '../../../components/SEO';
import StoreConnectionCallout from '../../../components/StoreConnectionCallout';
import { useScrollToHash } from '../../../hooks/useScrollToHash';
import {
  WEB_RESTORE_PURCHASES,
  WINDOWS_RESTORE_PURCHASES,
} from '../../../lib/webWindowsExamples';
import { ExperimentalApiNote } from '../../../components/ExperimentalPlatformNotes';

function RestorePurchases() {
  useScrollToHash();

  return (
    <div className="doc-page">
      <SEO
        title="restorePurchases"
        description="Restore completed transactions. Use this to implement a Restore Purchases button for users who reinstall the app."
        path="/docs/apis/restore-purchases"
        keywords="restorePurchases, restore, transaction history"
      />
      <h1>restorePurchases</h1>
      <p>
        Restore completed transactions. Use this to implement a "Restore
        Purchases" button for users who reinstall the app.
      </p>
      <p>
        <strong>iOS:</strong> Triggers <code>AppStore.sync()</code> to refresh
        StoreKit's transaction state; restored purchases are then read via{' '}
        <Link to="/docs/apis/get-available-purchases">
          <code>getAvailablePurchases</code>
        </Link>{' '}
        (or directly via <code>Transaction.currentEntitlements</code>). Asks the
        user to authenticate. On iOS and macOS, Godot also emits one{' '}
        <code>purchase_updated</code> per active owned purchase once the restore
        succeeds.{' '}
        <a
          href="https://developer.apple.com/documentation/storekit/appstore/sync()"
          target="_blank"
          rel="noopener noreferrer"
        >
          Apple docs
        </a>
        . <strong>Android:</strong> Reads owned purchases from the store (Play:{' '}
        <code>queryPurchasesAsync</code>; Amazon:{' '}
        <code>PurchasingService.getPurchaseUpdates</code>) with no system-level
        UI prompt. React Native, Expo, Flutter, MAUI, Godot, and KMP call the
        provider&apos;s restore. Play and Amazon restores deliver nothing by
        themselves, while Horizon&apos;s restore delivers each owned purchase to
        the purchase listeners (React Native, Expo, Flutter, MAUI, and KMP), as
        does react-native-iap&apos;s restore on Vega OS. Godot emits no{' '}
        <code>purchase_updated</code> signal; read owned purchases with{' '}
        <code>get_available_purchases_result</code>.{' '}
        <a
          href="https://developer.android.com/google/play/billing/integrate"
          target="_blank"
          rel="noopener noreferrer"
        >
          Google docs
        </a>
        .
      </p>
      <p>
        With a <Link to="/docs/features/validation#iapkit">purchase flow</Link>,
        restore through the flow instead: <code>recoverPurchases</code> with{' '}
        <code>includeFinished</code> confirms every owned purchase from the
        store&apos;s history without this call, so iOS asks for no sign-in. The
        React Native and Expo hooks&apos; <code>restorePurchases</code> does
        this when <code>purchaseFlow</code> is set, and rejects when a
        confirmation fails. If a purchase is still missing, call{' '}
        <Link to="/docs/apis/ios/sync-ios">
          <code>syncIOS</code>
        </Link>{' '}
        first.
      </p>
      <p>
        When upgrading from an older major, see the{' '}
        <Link to="/docs/updates/migration#provider-contract-restore">
          restore upgrade notes
        </Link>
        .
      </p>

      <StoreConnectionCallout />

      <ExperimentalApiNote />

      <h2>Signature</h2>
      <LanguageTabs>
        {{
          typescript: (
            <CodeBlock language="typescript">{`restorePurchases(): Promise<void>`}</CodeBlock>
          ),
          swift: (
            <CodeBlock language="swift">{`func restorePurchases() async throws`}</CodeBlock>
          ),
          kotlin: (
            <CodeBlock language="kotlin">{`suspend fun restorePurchases()`}</CodeBlock>
          ),
          kmp: (
            <CodeBlock language="kotlin">{`suspend fun restorePurchases()`}</CodeBlock>
          ),
          dart: (
            <CodeBlock language="dart">{`Future<void> restorePurchases();`}</CodeBlock>
          ),
          csharp: (
            <CodeBlock language="csharp">{`Task<string> RestorePurchasesAsync();`}</CodeBlock>
          ),
          gdscript: (
            <CodeBlock language="gdscript">{`func restore_purchases() -> Variant # GodotIapWrapper.RestoreResult`}</CodeBlock>
          ),
          web: (
            <CodeBlock language="typescript">{`restorePurchases(): Promise<void>`}</CodeBlock>
          ),
          rust: (
            <CodeBlock language="rust">{`// The Store has no restore call; read the licenses again
fn store_ownership(&self) -> Result<Vec<StoreOwnership>, PurchaseError>`}</CodeBlock>
          ),
        }}
      </LanguageTabs>

      <AnchorLink id="returns" level="h2">
        Returns
      </AnchorLink>
      <p>
        <code>Promise&lt;void&gt;</code> — Resolves once the platform finishes
        the restore. The restored purchases are emitted via{' '}
        <code>purchaseUpdatedListener</code> / surface as{' '}
        <code>getAvailablePurchases</code> results, depending on platform. In
        MAUI/C#, <code>RestorePurchasesAsync</code> returns{' '}
        <code>Task&lt;string&gt;</code>; the string carries no data, and a
        failure throws <code>OpenIapException</code>. Godot returns a{' '}
        <code>GodotIapWrapper.RestoreResult</code> extending{' '}
        <code>Types.VoidResult</code>; check <code>success</code> because a
        failed store query must not be treated as a successful restore. A failed
        Godot restore exposes <code>code</code> and <code>error</code> in the
        result and emits one <code>purchase_error</code> with the same code and
        message. Cancelling the App Store sign-in sheet preserves{' '}
        <code>user-cancelled</code> in both.
      </p>

      <h2>Example</h2>
      <LanguageTabs>
        {{
          typescript: (
            <CodeBlock language="typescript">{`import { useEffect } from 'react';
import { Button } from 'react-native';

// expo-iap
import {
  restorePurchases,
  getAvailablePurchases,
  finishTransaction,
  useIAP,
} from 'expo-iap';
// Same API in react-native-iap:
// import {
//   restorePurchases,
//   getAvailablePurchases,
//   finishTransaction,
//   useIAP,
// } from 'react-native-iap';

const handleRestore = () => {
  void (async () => {
    await restorePurchases();
    const purchases = await getAvailablePurchases();

    for (const purchase of purchases) {
      // Always verify before granting — restored purchases can include
      // refunded or revoked transactions that must not re-grant entitlement.
      // yourBackend is your authenticated verification client.
      if (!(await yourBackend.verifyPurchase(purchase))) continue;

      await grantProduct(purchase.productId);
      await finishTransaction({ purchase, isConsumable: false });
    }
  })().catch((error) => {
    console.warn('Purchase restore failed:', error);
  });
};

// --- Or via the useIAP() hook (also exported from react-native-iap) ---
// useIAP's restorePurchases() and getAvailablePurchases() both return
// Promise<void> and update the reactive availablePurchases array — react
// to it inside an effect.

function RestoreButton() {
  const {
    connected,
    availablePurchases,
    restorePurchases,
    finishTransaction,
  } = useIAP();

  const handleRestore = () => {
    void restorePurchases().catch((error) => {
      console.warn('Purchase restore failed:', error);
    });
  };

  useEffect(() => {
    void (async () => {
      for (const purchase of availablePurchases) {
        if (!(await yourBackend.verifyPurchase(purchase))) continue;
        await grantProduct(purchase.productId);
        await finishTransaction({ purchase, isConsumable: false });
      }
    })().catch((error) => {
      console.warn('Restored purchase processing failed:', error);
    });
  }, [availablePurchases, finishTransaction]);

  return (
    <Button
      title="Restore Purchases"
      disabled={!connected}
      onPress={handleRestore}
    />
  );
}`}</CodeBlock>
          ),
          swift: (
            <CodeBlock language="swift">{`try await OpenIapModule.shared.restorePurchases()`}</CodeBlock>
          ),
          kotlin: (
            <CodeBlock language="kotlin">{`openIapStore.restorePurchases()`}</CodeBlock>
          ),
          kmp: (
            <CodeBlock language="kotlin">{`kmpIAP.restorePurchases()`}</CodeBlock>
          ),
          dart: (
            <CodeBlock language="dart">{`await FlutterInappPurchase.instance.restorePurchases();`}</CodeBlock>
          ),
          csharp: (
            <CodeBlock language="csharp">{`using OpenIap;
using OpenIap.Maui;

await OpenIapClient.Mutation.RestorePurchasesAsync();`}</CodeBlock>
          ),
          gdscript: (
            <CodeBlock language="gdscript">{`var result = await iap.restore_purchases()
if not result.success:
    if result.code != "user-cancelled":
        push_error(result.error)
    return`}</CodeBlock>
          ),
          web: (
            <CodeBlock language="typescript" children={WEB_RESTORE_PURCHASES} />
          ),
          rust: (
            <CodeBlock language="rust" children={WINDOWS_RESTORE_PURCHASES} />
          ),
        }}
      </LanguageTabs>
    </div>
  );
}

export default RestorePurchases;
