import { Link } from 'react-router-dom';
import AnchorLink from '../../../../components/AnchorLink';
import CodeBlock from '../../../../components/CodeBlock';
import LanguageTabs from '../../../../components/LanguageTabs';
import SEO from '../../../../components/SEO';
import { useScrollToHash } from '../../../../hooks/useScrollToHash';

function CanMakePaymentsIOS() {
  useScrollToHash();

  return (
    <div className="doc-page">
      <SEO
        title="canMakePaymentsIOS"
        description="Check whether Screen Time or MDM blocks purchases on this device before showing purchase UI (iOS 15+, macOS 14+)."
        path="/docs/apis/ios/can-make-payments-ios"
        keywords="canMakePaymentsIOS, canMakePayments, Screen Time, MDM, parental controls, iap-not-available"
      />
      <h1>
        <span className="platform-badge platform-badge--ios">iOS</span>{' '}
        canMakePaymentsIOS
      </h1>
      <p>
        Check whether this device allows purchases, so the app can hide or
        disable its purchase buttons while Screen Time or MDM blocks them.
        Available in Client Protocol 1.8.0 / openiap-apple 4.5.0.
      </p>
      <p>
        Wraps <code>AppStore.canMakePayments</code>. It needs no connection and
        reads the current value on every call, so call it again each time the
        purchase screen appears: the setting can change while the app is in the
        background. See the{' '}
        <a
          href="https://developer.apple.com/documentation/storekit/appstore/canmakepayments"
          target="_blank"
          rel="noopener noreferrer"
        >
          Apple StoreKit reference
        </a>
        .
      </p>
      <p>
        On a restricted device{' '}
        <Link to="/docs/apis/init-connection">
          <code>initConnection</code>
        </Link>{' '}
        still connects, and product reads and restore keep working. Only{' '}
        <code>requestPurchase</code> rejects, with{' '}
        <code>iap-not-available</code>.
      </p>

      <h2>Signature</h2>
      <LanguageTabs>
        {{
          swift: (
            <CodeBlock language="swift">{`func canMakePaymentsIOS() async throws -> Bool`}</CodeBlock>
          ),
          kotlin: (
            <CodeBlock language="kotlin">{`suspend fun canMakePaymentsIOS(): Boolean`}</CodeBlock>
          ),
          typescript: (
            <CodeBlock language="typescript">{`canMakePaymentsIOS(): Promise<boolean>`}</CodeBlock>
          ),
          dart: (
            <CodeBlock language="dart">{`Future<bool> canMakePaymentsIOS();`}</CodeBlock>
          ),
          csharp: (
            <CodeBlock language="csharp">{`Task<bool> CanMakePaymentsIOSAsync();`}</CodeBlock>
          ),
          gdscript: (
            <CodeBlock language="gdscript">{`func can_make_payments_ios() -> bool`}</CodeBlock>
          ),
        }}
      </LanguageTabs>

      <AnchorLink id="returns" level="h2">
        Returns
      </AnchorLink>
      <p>
        <code>Promise&lt;boolean&gt;</code> — <code>false</code> while Screen
        Time or MDM blocks purchases, <code>true</code> otherwise.
      </p>

      <AnchorLink id="other-platforms" level="h2">
        Other platforms
      </AnchorLink>
      <p>
        Call it on Apple platforms only. On Android it checks nothing:{' '}
        <code>expo-iap</code> throws, and the other libraries return{' '}
        <code>false</code>. Android needs no equivalent, because{' '}
        <code>initConnection</code> already fails on a device without billing.
      </p>
      <p>
        <code>kmp-iap</code>&apos;s older <code>canMakePayments()</code> is
        deprecated in favour of this function and will be removed in kmp-iap
        5.0.0.
      </p>

      <h2>Example</h2>
      <LanguageTabs>
        {{
          swift: (
            <CodeBlock language="swift">{`let canPurchase = try await OpenIapModule.shared.canMakePaymentsIOS()
removeAdsButton.isEnabled = canPurchase`}</CodeBlock>
          ),
          kotlin: (
            <CodeBlock language="kotlin">{`// kmp-iap (iOS targets only; returns false on Android)
val canPurchase = kmpIAP.canMakePaymentsIOS()`}</CodeBlock>
          ),
          typescript: (
            <CodeBlock language="typescript">{`// expo-iap (also exported from react-native-iap)
import { canMakePaymentsIOS } from 'expo-iap';

// Read it again whenever the purchase screen comes into view.
const canPurchase =
  Platform.OS !== 'ios' || (await canMakePaymentsIOS());`}</CodeBlock>
          ),
          dart: (
            <CodeBlock language="dart">{`var canPurchase = true;
if (Platform.isIOS || Platform.isMacOS) {
  canPurchase = await FlutterInappPurchase.instance.canMakePaymentsIOS();
}`}</CodeBlock>
          ),
          csharp: (
            <CodeBlock language="csharp">{`using OpenIap;
using OpenIap.Maui;

// OpenIap.Maui (iOS targets only; returns false on Android)
var canPurchase = await OpenIapClient.Query.CanMakePaymentsIOSAsync();`}</CodeBlock>
          ),
          gdscript: (
            <CodeBlock language="gdscript">{`var can_purchase := true
if iap.get_platform() in ["iOS", "macOS"]:
    can_purchase = await iap.can_make_payments_ios()`}</CodeBlock>
          ),
        }}
      </LanguageTabs>
    </div>
  );
}

export default CanMakePaymentsIOS;
