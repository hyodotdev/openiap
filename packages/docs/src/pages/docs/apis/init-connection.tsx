import { Link } from 'react-router-dom';
import AnchorLink from '../../../components/AnchorLink';
import CodeBlock from '../../../components/CodeBlock';
import LanguageTabs from '../../../components/LanguageTabs';
import SEO from '../../../components/SEO';
import { useScrollToHash } from '../../../hooks/useScrollToHash';
import { WEB_CONNECT, WINDOWS_CONNECT } from '../../../lib/webWindowsExamples';
import { ExperimentalApiNote } from '../../../components/ExperimentalPlatformNotes';

function InitConnection() {
  useScrollToHash();

  return (
    <div className="doc-page">
      <SEO
        title="initConnection"
        description="Initialize the OpenIAP connection before store operations and wait for a successful result."
        path="/docs/apis/init-connection"
        keywords="initConnection, OpenIAP init, billing client, store connection"
      />
      <h1>initConnection</h1>
      <p>
        Initialize the store connection and wait for a successful result before
        starting store operations.
      </p>
      <p>
        <strong>iOS:</strong> Receives promoted IAPs through{' '}
        <code>PurchaseIntent.intents</code> on iOS 16.4+ (and{' '}
        <code>SKPaymentQueue</code> only on iOS 15–16.3) and starts a{' '}
        <code>Transaction.updates</code> listener that drives the purchase event
        stream. Safe to call repeatedly. It also connects when Screen Time or
        MDM blocks purchases (
        <Link to="/docs/apis/ios/can-make-payments-ios">
          <code>canMakePaymentsIOS</code>
        </Link>{' '}
        returns <code>false</code>): reads and restore keep working, and{' '}
        <code>requestPurchase</code> rejects with <code>iap-not-available</code>
        .{' '}
        <a
          href="https://developer.apple.com/documentation/storekit/transaction/updates"
          target="_blank"
          rel="noopener noreferrer"
        >
          Apple docs
        </a>
        . React Native and Expo can connect on demand on iOS, but an explicit
        call keeps listener setup and cross-platform gating predictable.{' '}
        <strong>Android:</strong> Starts <code>BillingClient</code> and waits
        for <code>onBillingSetupFinished</code>. On Google Play and Meta
        Horizon, a failed setup rejects with the error for the store&apos;s
        response code, such as <code>billing-unavailable</code> on a device
        without a Google account (<code>DEVELOPER_ERROR</code> still fails as
        before); godot-iap returns <code>false</code> and reports the code
        through <code>purchase_error</code>. React Native and Expo do not open
        it implicitly; wait for <code>true</code> or the hook&apos;s{' '}
        <code>connected</code> flag before another Play Billing call. Meta
        Horizon additionally requires a current foreground <code>Activity</code>
        ; initialization fails with <code>MissingCurrentActivity</code> instead
        of falling back to an application context.{' '}
        <a
          href="https://developer.android.com/reference/com/android/billingclient/api/BillingClient#startConnection(com.android.billingclient.api.BillingClientStateListener)"
          target="_blank"
          rel="noopener noreferrer"
        >
          Google docs
        </a>
        .
      </p>

      <ExperimentalApiNote />

      <h2>Signature</h2>
      <LanguageTabs>
        {{
          typescript: (
            <CodeBlock language="typescript">{`initConnection(config?: InitConnectionConfig): Promise<boolean>`}</CodeBlock>
          ),
          swift: (
            <CodeBlock language="swift">{`func initConnection() async throws -> Bool`}</CodeBlock>
          ),
          kotlin: (
            <CodeBlock language="kotlin">{`suspend fun initConnection(config: InitConnectionConfig? = null): Boolean`}</CodeBlock>
          ),
          kmp: (
            <CodeBlock language="kotlin">{`suspend fun initConnection(config: InitConnectionConfig? = null): Boolean`}</CodeBlock>
          ),
          dart: (
            <CodeBlock language="dart">{`Future<bool> initConnection({
  BillingChoiceScreenTypeAndroid? billingChoiceScreenTypeAndroid,
  BillingProgramAndroid? enableBillingProgramAndroid,
});`}</CodeBlock>
          ),
          csharp: (
            <CodeBlock language="csharp">{`Task<bool> InitConnectionAsync(InitConnectionConfig? config = null);`}</CodeBlock>
          ),
          gdscript: (
            <CodeBlock language="gdscript">{`func init_connection(config: Types.InitConnectionConfig = null) -> bool`}</CodeBlock>
          ),
          web: (
            <CodeBlock language="typescript">{`HostedCheckoutClient.connect(
  options: Omit<HostedCheckoutClientOptions, 'storeId' | 'sandboxRenewal'>,
): Promise<{ client: HostedCheckoutClient; products: CheckoutProduct[] }>`}</CodeBlock>
          ),
          rust: (
            <CodeBlock language="rust">{`MicrosoftStore::new(window: HWND) -> Result<MicrosoftStore, PurchaseError>`}</CodeBlock>
          ),
        }}
      </LanguageTabs>

      <AnchorLink id="parameters" level="h2">
        Parameters
      </AnchorLink>
      <p>
        Pass an optional{' '}
        <Link to="/docs/types/alternative-billing-types#init-connection-config">
          <code>InitConnectionConfig</code>
        </Link>{' '}
        — Android billing program flags. iOS ignores Android-specific fields.
      </p>
      <ul className="api-params">
        <li>
          <code>enableBillingProgramAndroid</code>{' '}
          <em>
            (optional,{' '}
            <Link to="/docs/types/billing-programs#billing-program-android">
              <code>BillingProgramAndroid</code>
            </Link>
            )
          </em>{' '}
          — <strong>Android.</strong> Enable a Play Billing program at
          connection time. <code>EXTERNAL_CONTENT_LINK</code> and{' '}
          <code>EXTERNAL_OFFER</code> require Billing 8.2.1+;{' '}
          <code>EXTERNAL_PAYMENTS</code> requires Billing 8.3.0+ (Japan only);{' '}
          <code>BILLING_CHOICE</code> is available in OpenIAP 2.1.0 /{' '}
          <code>openiap-google</code> 2.3.0 and requires Billing 9.1.0+.{' '}
          <code>ALTERNATIVE_BILLING_ONLY</code> uses a dedicated Play
          connection. Combining it with another program returns{' '}
          <code>developer-error</code> before the active client is replaced.
        </li>
        <li>
          <code>billingChoiceScreenTypeAndroid</code>{' '}
          <em>
            (optional,{' '}
            <Link to="/docs/types/billing-programs#billing-choice-screen-type-android">
              <code>BillingChoiceScreenTypeAndroid</code>
            </Link>
            )
          </em>{' '}
          — <strong>OpenIAP 2.1.0 / openiap-google 2.3.0.</strong> Requires Play
          Billing 9.1.0+ and must match the Billing Choice renderer configured
          in Play Console. Defaults to <code>GOOGLE_RENDERED</code>; set{' '}
          <code>DEVELOPER_RENDERED</code> when your app owns the choice screen.
        </li>
      </ul>
      <p>On Google Play, calling it again changes the live connection:</p>
      <ul>
        <li>
          A config with a different program or renderer rebuilds the client; a
          matching config or no config keeps it.
        </li>
        <li>
          During a purchase the rebuild is refused with{' '}
          <code>developer-error</code> and the live client stays. A rebuild that
          fails leaves the store disconnected.
        </li>
        <li>
          The program the app chose last survives a service drop or a failed
          connect, so a later call without a config reconnects with it. Only{' '}
          <code>endConnection</code> forgets it.
        </li>
        <li>
          A config without a program returns to the standard client; programs
          queued with <code>enableBillingProgramAndroid</code> stay. Flutter
          cannot pass an empty config, so it passes{' '}
          <code>BillingProgramAndroid.Unspecified</code>.
        </li>
      </ul>
      <p>
        Meta Horizon has no billing programs: a connected client returns{' '}
        <code>true</code> and ignores the config.
      </p>

      <AnchorLink id="returns" level="h2">
        Returns
      </AnchorLink>
      <p>
        <code>Promise&lt;boolean&gt;</code> — <code>true</code> once the
        platform billing client is connected.
      </p>

      <AnchorLink id="throws" level="h2">
        Throws
      </AnchorLink>
      <p>
        When the platform billing client fails to initialize. On Google Play and
        Meta Horizon a failed setup throws the error for the store&apos;s
        response code, such as <code>billing-unavailable</code>. Other Android
        failures, such as <code>DEVELOPER_ERROR</code> or no setup answer within
        15 seconds, resolve <code>false</code> in the native module, which
        react-native-iap, expo-iap and crosstive-iap reject as{' '}
        <code>init-connection</code>; godot-iap returns <code>false</code> and
        reports the code through <code>purchase_error</code>. react-native-iap
        on iOS resolves <code>false</code> after sending the error to the
        purchase error listener, so check the result too. On iOS, kmp-iap throws{' '}
        <code>ServiceTimeout</code> when the App Store connection does not
        answer within 15 seconds.
      </p>

      <h2>Example</h2>
      <LanguageTabs>
        {{
          typescript: (
            <CodeBlock language="typescript">{`import { Text } from 'react-native';

// expo-iap
import { initConnection } from 'expo-iap';
// Same API in react-native-iap:
// import { initConnection } from 'react-native-iap';

// Choose exactly one connection call for the session.

// Standard connection
const connected = await initConnection();

// Android external offer (replace the standard call above):
// const connected = await initConnection({
//   enableBillingProgramAndroid: 'external-offer',
// });

// Android developer-rendered Billing Choice (replace the standard call above):
// const connected = await initConnection({
//   enableBillingProgramAndroid: 'billing-choice',
//   billingChoiceScreenTypeAndroid: 'developer-rendered',
// });

if (!connected) throw new Error('Store connection failed');

// --- Or via the useIAP() hook (also exported from react-native-iap) ---
// Both hooks auto-connect on mount. Expo closes the shared connection when the
// last mounted hook unmounts; React Native removes the screen's listeners but
// keeps the native connection open across screens. Pass connection options to
// the hook and read its reactive "connected" flag.
import { useIAP } from 'expo-iap';

function PurchaseScreen() {
  const { connected } = useIAP({
    enableBillingProgramAndroid: 'external-offer',
  });

  return <Text>Store ready: {String(connected)}</Text>;
}`}</CodeBlock>
          ),
          swift: (
            <CodeBlock language="swift">{`import OpenIAP

let connected = try await OpenIapModule.shared.initConnection()
precondition(connected, "Store connection failed")`}</CodeBlock>
          ),
          kotlin: (
            <CodeBlock language="kotlin">{`// Choose one call. Remove the config for a standard connection.
val connected = openIapStore.initConnection(
    InitConnectionConfig(
        enableBillingProgramAndroid = BillingProgramAndroid.BillingChoice,
        billingChoiceScreenTypeAndroid = BillingChoiceScreenTypeAndroid.DeveloperRendered
    )
)
check(connected) { "Store connection failed" }`}</CodeBlock>
          ),
          kmp: (
            <CodeBlock language="kotlin">{`import io.github.hyochan.kmpiap.KmpIAP

val kmpIAP = KmpIAP()

// Choose one call. Remove the config for a standard connection.
val connected = kmpIAP.initConnection(
    InitConnectionConfig(
        enableBillingProgramAndroid = BillingProgramAndroid.BillingChoice,
        billingChoiceScreenTypeAndroid = BillingChoiceScreenTypeAndroid.DeveloperRendered
    )
)
check(connected) { "Store connection failed" }`}</CodeBlock>
          ),
          dart: (
            <CodeBlock language="dart">{`final connected = await FlutterInappPurchase.instance.initConnection(
  enableBillingProgramAndroid: BillingProgramAndroid.BillingChoice,
  billingChoiceScreenTypeAndroid:
      BillingChoiceScreenTypeAndroid.DeveloperRendered,
);
if (!connected) throw StateError('Store connection failed');`}</CodeBlock>
          ),
          csharp: (
            <CodeBlock language="csharp">{`using OpenIap;
using OpenIap.Maui;

// Choose one call. Remove the config for a standard connection.
var connected = await OpenIapClient.Mutation.InitConnectionAsync(
    new InitConnectionConfig
    {
        EnableBillingProgramAndroid = BillingProgramAndroid.BillingChoice,
        BillingChoiceScreenTypeAndroid = BillingChoiceScreenTypeAndroid.DeveloperRendered,
    });
if (!connected) throw new InvalidOperationException("Store connection failed");`}</CodeBlock>
          ),
          gdscript: (
            <CodeBlock language="gdscript">{`# Choose one call. Omit the config for a standard connection.
var config = Types.InitConnectionConfig.new()
config.enable_billing_program_android = Types.BillingProgramAndroid.BILLING_CHOICE
config.billing_choice_screen_type_android = Types.BillingChoiceScreenTypeAndroid.DEVELOPER_RENDERED
var success = await iap.init_connection(config)
if not success:
    push_error("Store connection failed")`}</CodeBlock>
          ),
          web: <CodeBlock language="typescript" children={WEB_CONNECT} />,
          rust: <CodeBlock language="rust" children={WINDOWS_CONNECT} />,
        }}
      </LanguageTabs>

      <p className="type-link">
        See{' '}
        <Link to="/docs/types/alternative-billing-types">
          InitConnectionConfig
        </Link>{' '}
        for the full list of supported config fields (
        <Link to="/docs/types/billing-programs#billing-program-android">
          <code>enableBillingProgramAndroid</code>
        </Link>
        , and{' '}
        <Link to="/docs/types/billing-programs#billing-choice-screen-type-android">
          <code>billingChoiceScreenTypeAndroid</code>
        </Link>
        ).
      </p>
    </div>
  );
}

export default InitConnection;
