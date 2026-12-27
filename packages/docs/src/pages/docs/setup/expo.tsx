import { Link } from 'react-router-dom';
import Callout from '../../../components/Callout';
import CodeBlock from '../../../components/CodeBlock';
import SEO from '../../../components/SEO';
import {
  ANDROID_SDK,
  EXPO_PACKAGE,
  GOOGLE_PLAY_BILLING,
} from '../../../lib/versioning';

function ExpoSetup() {
  return (
    <div className="doc-page">
      <SEO
        title="Expo Setup"
        description="Install and configure expo-iap for in-app purchases in Expo apps."
        path="/docs/setup/expo"
        keywords="expo-iap, Expo IAP, in-app purchase, Expo managed workflow"
      />
      <h1>Expo Setup</h1>
      <p>
        <code>expo-iap</code> provides in-app purchase support for Expo apps —
        both the managed workflow and bare apps that prefer the Expo Modules
        stack. For bare React Native we recommend{' '}
        <Link to="/docs/setup/react-native">react-native-iap</Link> (same API);
        see <a href="#rn-cli">React Native CLI Projects</a> for using expo-iap
        in bare apps.
      </p>

      <Callout kind="important" title="Before you start">
        Complete the store configuration before integrating with your framework:{' '}
        <Link to="/docs/ios-setup">iOS Setup</Link> |{' '}
        <Link to="/docs/android-setup">Android Setup</Link>
      </Callout>

      <p>
        For an independent store on Apple or Android, follow the{' '}
        <a href="/docs/guides/store-providers">community provider guide</a>.
        Link its native package and select its factory in your app; purchase
        APIs keep the platform's existing shape and preserve the provider's
        store id.
      </p>

      <section>
        <h2 id="prerequisites" className="anchor-heading">
          Prerequisites
          <a href="#prerequisites" className="anchor-link">
            #
          </a>
        </h2>
        <table>
          <thead>
            <tr>
              <th>Requirement</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <strong>Expo SDK</strong>
              </td>
              <td>53+; SDK 58 / React Native 0.88 is the validated baseline</td>
            </tr>
            <tr>
              <td>
                <strong>iOS</strong>
              </td>
              <td>
                Follow the Expo SDK baseline (SDK 56–58: iOS 16.4+; SDK 53–55:
                iOS 15.1+)
              </td>
            </tr>
            <tr>
              <td>
                <strong>Android</strong>
              </td>
              <td>
                Android 7 / API 24+ for supported Expo SDKs (native module
                minimum: API 23)
              </td>
            </tr>
            <tr>
              <td>
                <strong>Node.js</strong>
              </td>
              <td>
                Follow the Expo SDK baseline (SDK 58: Node.js 22.13+ or 24.3+;
                SDK 57: Node.js 22.13.x; SDK 54–56: Node.js 20.19.x; SDK 53:
                Node.js 20.18.x)
              </td>
            </tr>
          </tbody>
        </table>

        <Callout kind="important" title="Development build required">
          In-app purchases require native modules that are{' '}
          <strong>not available in Expo Go</strong>. You must use a{' '}
          <a
            href="https://docs.expo.dev/development/create-development-builds/"
            target="_blank"
            rel="noopener noreferrer"
          >
            custom development client
          </a>
          . Testing also requires a <strong>physical device</strong> —
          simulators and emulators have limited IAP support.
        </Callout>
      </section>

      <section>
        <h2 id="installation" className="anchor-heading">
          Installation
          <a href="#installation" className="anchor-link">
            #
          </a>
        </h2>
        <CodeBlock language="bash">{`npx expo install expo-iap`}</CodeBlock>

        <h3 id="android-kotlin" className="anchor-heading">
          Android Kotlin Version
          <a href="#android-kotlin" className="anchor-link">
            #
          </a>
        </h3>
        <p>
          expo-iap uses OpenIAP Android artifacts backed by Google Play Billing
          Library v{GOOGLE_PLAY_BILLING.version}. Keep the Kotlin version that
          matches your Expo SDK instead of copying the newer compiler used to
          publish the standalone OpenIAP Android library.
        </p>
        <ul>
          <li>
            <strong>Expo SDK 58:</strong> the default toolchain (Kotlin 2.2.0,
            React Native 0.88) is sufficient. Kotlin 2.1.20 also builds; the
            validated example pins it.
          </li>
          <li>
            <strong>Expo SDK 57:</strong> use Kotlin 2.1.20, which matches Expo
            and React Native 0.86. The default toolchain is sufficient; if you
            set <code>kotlinVersion</code> explicitly, use the value below.
          </li>
          <li>
            <strong>Earlier supported Expo SDKs:</strong> keep their documented
            Kotlin version. Do not force the standalone Kotlin 2.4.x compiler
            into the Expo build, because Expo Gradle plugins compiled with an
            older Kotlin line cannot load that metadata.
          </li>
          <li>
            <strong>Expo SDK 53:</strong> its Kotlin 2.0 compiler cannot read
            the OpenIAP artifacts, and <code>kotlinVersion</code> does not
            change that compiler. In <code>android/build.gradle</code>, set{' '}
            <code>
              classpath(&apos;org.jetbrains.kotlin:kotlin-gradle-plugin:2.1.20&apos;)
            </code>
            . Prebuild writes that file again, so apply the line from a config
            plugin.
          </li>
        </ul>
        <CodeBlock language="json">
          {`{
  "expo": {
    "plugins": [
      "expo-iap",
      [
        "expo-build-properties",
        {
          "android": {
            "kotlinVersion": "2.1.20"
          }
        }
      ]
    ]
  }
}`}
        </CodeBlock>

        <Callout kind="warning" title="Legacy Expo SDKs">
          Expo SDK 52 uses Kotlin 1.9.x and cannot consume the current OpenIAP
          Android artifacts. Upgrade to the validated Expo SDK 58 toolchain;
          downgrading Google Play Billing alone is not a supported workaround.
          See <a href="#legacy-expo-sdks">Legacy Expo SDKs</a> below.
        </Callout>

        <h3 id="prebuild" className="anchor-heading">
          Prebuild &amp; Development Build
          <a href="#prebuild" className="anchor-link">
            #
          </a>
        </h3>
        <p>
          After installing, generate native projects and create a development
          build:
        </p>
        <CodeBlock language="bash">
          {`# Generate native iOS and Android directories
npx expo prebuild --clean

# Option A: Build with EAS
npm install -g eas-cli  # if not installed
eas build --platform ios --profile development
eas build --platform android --profile development

# Option B: Run locally
npx expo run:ios --device
npx expo run:android`}
        </CodeBlock>

        <h3 id="ios-config" className="anchor-heading">
          iOS Configuration
          <a href="#ios-config" className="anchor-link">
            #
          </a>
        </h3>
        <p>
          Match your Expo SDK deployment target. The validated SDK 58 setup
          requires iOS 16.4+:
        </p>
        <CodeBlock language="typescript">
          {`// app.json
{
  "expo": {
    "plugins": [
      ["expo-build-properties", { "ios": { "deploymentTarget": "16.4" } }]
    ]
  }
}

// or app.config.ts
export default {
  expo: {
    plugins: [
      ['expo-build-properties', { ios: { deploymentTarget: '16.4' } }],
    ],
  },
};`}
        </CodeBlock>
        <p>
          Enable In-App Purchase capability in Xcode: Target &gt;{' '}
          <strong>Signing &amp; Capabilities</strong> &gt;{' '}
          <strong>+ Capability</strong> &gt; <strong>In-App Purchase</strong>{' '}
          (after running <code>npx expo prebuild</code>).
        </p>
        <p>
          Prebuild adds OpenIAP to the project as a Swift package at the exact
          version this release pins, so the first Xcode build fetches it from
          GitHub; CI machines and EAS builds need GitHub access or a Swift
          package cache. Keep <code>pod &apos;openiap&apos;</code> out of the
          Podfile, which would add OpenIAP twice; the plugin warns when it finds
          one. Prebuild may print React Native&apos;s static-linking warning for
          Swift packages. It is safe to ignore: OpenIAP links fine with static
          linking.
        </p>
        <Callout kind="important" title="Building with Xcode 27?">
          The generated iOS project must use the UIScene lifecycle. Follow the{' '}
          <Link to="/docs/ios-setup#xcode-27-scene-lifecycle">
            Xcode 27 UIScene checklist
          </Link>{' '}
          to migrate: your <code>Info.plist</code> needs a scene configuration,
          and <code>AppDelegate.swift</code> must no longer create{' '}
          <code>UIWindow(frame: UIScreen.main.bounds)</code>. Newer Expo
          templates (based on <code>ExpoAppSceneDelegate</code>) generate this
          correctly.
        </Callout>

        <h3 id="android-config" className="anchor-heading">
          Android Configuration
          <a href="#android-config" className="anchor-link">
            #
          </a>
        </h3>
        <ul>
          <li>
            Requires <strong>minSdkVersion {ANDROID_SDK.minSdk}+</strong> and{' '}
            <strong>compileSdkVersion {ANDROID_SDK.appCompileSdk}+</strong>
          </li>
          <li>
            Expo SDK 54 and later needs no additional configuration; SDK 53
            needs a <a href="#android-kotlin">newer Kotlin compiler</a>
          </li>
        </ul>

        <h3 id="rn-cli" className="anchor-heading">
          React Native CLI Projects
          <a href="#rn-cli" className="anchor-link">
            #
          </a>
        </h3>
        <p>
          If using React Native CLI (not Expo), install{' '}
          <code>expo-modules-core</code> first:
        </p>
        <CodeBlock language="bash">
          {`npx install-expo-modules@latest
cd ios && pod install`}
        </CodeBlock>
      </section>

      <section>
        <h2 id="config-plugin" className="anchor-heading">
          Config Plugin Options
          <a href="#config-plugin" className="anchor-link">
            #
          </a>
        </h2>
        <p>
          The expo-iap config plugin does two things: it wires your IAPKit
          publishable key into the app for hosted{' '}
          <a
            href="https://kit.openiap.dev/docs"
            target="_blank"
            rel="noreferrer"
          >
            purchase verification
          </a>
          , and it configures the optional store targets —{' '}
          <Link to="/docs/setup/store/onside">Onside</Link> (an iOS alternative
          marketplace), <Link to="/docs/setup/store/horizon">Horizon OS</Link>{' '}
          (Meta Quest), and <Link to="/docs/setup/store/amazon">Amazon</Link>{' '}
          (Fire OS devices and the Vega OS runtime). Android store selection
          happens when Gradle runs — a store flavor, a connected Quest or Fire
          device on a local debug build, or an <code>openiapStore</code> pin —
          so keep the store credentials in the config and pin a build that must
          target one store in its EAS profile. A Fire OS app can also declare
          itself with <code>modules.amazon.fireOS</code>.
        </p>
        <CodeBlock language="json">
          {`{
  "expo": {
    "plugins": [
      [
        "expo-iap",
        {
          "iapkitApiKey": "openiap-kit_pk_<your-publishable-key>",
          "modules": {
            "onside": true
          },
          "android": {
            "horizon": {
              "appId": "YOUR_HORIZON_APP_ID"
            },
            "amazon": {
              "appstoreKey": "./AppstoreAuthenticationKey.pem"
            }
          }
        }
      ]
    ]
  }
}`}
        </CodeBlock>
        <p>
          Use this page for the Expo plugin shape. Store-specific values —
          required developer-console fields, supported targets, and artifact
          rules — live in each store&apos;s setup page linked above.
        </p>
        <p>
          Platform-specific values live under <code>android</code> or{' '}
          <code>ios</code>; <code>modules</code> holds opt-ins, and{' '}
          <code>modules.onside</code> links the Onside SDK, which needs iOS
          16.0+. Vega OS needs no option: the plugin generates the Vega target
          when the project has a root <code>manifest.toml</code> and no Fire OS
          declaration, and <code>modules.amazon.vegaOS</code> forces it on or
          off. The Android store needs no option either: a local debug build
          follows the connected Quest or Fire device. An EAS cloud build has no
          device to follow and a release build never looks at one, so pin them
          with <code>ORG_GRADLE_PROJECT_openiapStore</code> in the EAS
          profile&apos;s <code>env</code> (see{' '}
          <Link to="/docs/setup/store#selection">
            How the Store Is Selected
          </Link>
          ). The separate <code>android.amazon.vegaOS</code> block is only
          needed when your Vega OS build requires different values (package id,
          title, component id) than your regular Android config — see{' '}
          <Link to="/docs/setup/store/amazon">Amazon Store Setup</Link>.
        </p>
      </section>

      <section>
        <h2 id="usage" className="anchor-heading">
          Usage
          <a href="#usage" className="anchor-link">
            #
          </a>
        </h2>

        <p>
          Under the hood, the typical flow is set up{' '}
          <Link to="/docs/events/purchase-updated-listener">
            <code>purchaseUpdatedListener</code>
          </Link>{' '}
          and{' '}
          <Link to="/docs/events/purchase-error-listener">
            <code>purchaseErrorListener</code>
          </Link>{' '}
          →{' '}
          <Link to="/docs/apis/init-connection">
            <code>initConnection</code>
          </Link>{' '}
          →{' '}
          <Link to="/docs/apis/fetch-products">
            <code>fetchProducts</code>
          </Link>{' '}
          →{' '}
          <Link to="/docs/apis/request-purchase">
            <code>requestPurchase</code>
          </Link>{' '}
          →{' '}
          <Link to="/docs/apis/finish-transaction">
            <code>finishTransaction</code>
          </Link>
          , with{' '}
          <Link to="/docs/apis/end-connection">
            <code>endConnection</code>
          </Link>{' '}
          on teardown. The <code>useIAP</code> hook manages the connection and
          listener steps for you. See the{' '}
          <Link to="/docs/features/purchase">Purchase Guide</Link> for the
          complete flow.
        </p>

        <h3 id="useIAP-hook" className="anchor-heading">
          useIAP Hook (Recommended)
          <a href="#useIAP-hook" className="anchor-link">
            #
          </a>
        </h3>
        <p>
          expo-iap provides the same <code>useIAP</code> hook as
          react-native-iap. It manages connection, state, and errors
          automatically. Mounted hooks share one store connection, which closes
          when the last of them unmounts.
        </p>
        <CodeBlock language="typescript">
          {`import React, { useEffect } from 'react';
import { Alert, Button, FlatList } from 'react-native';
import {
  useIAP,
  ErrorCode,
  finishTransaction,
  type Purchase,
} from 'expo-iap';

async function handlePurchase(purchase: Purchase) {
  // Your backend or IAPKit verifies the purchase.
  const { isValid } = await yourBackend.verifyPurchase(purchase);
  if (!isValid) return;

  await grantEntitlement(purchase.productId);
  // Android refunds a purchase left unfinished for 3 days.
  await finishTransaction({
    purchase,
    isConsumable: false, // true for consumables
  });
}

function Store() {
  const {
    connected,
    products,
    fetchProducts,
    requestPurchase,
  } = useIAP({
    // Return the promise, so owned purchases refresh once you finish.
    onPurchaseSuccess: (purchase) =>
      handlePurchase(purchase).catch((error) => {
        console.warn('Purchase handling failed:', error);
      }),
    onPurchaseError: (error) => {
      if (error.code === ErrorCode.UserCancelled) return;
      // A second tap on Android; the first purchase is still running.
      if (error.code === ErrorCode.PurchaseInProgress) return;
      Alert.alert('Purchase Failed', error.message);
    },
  });

  useEffect(() => {
    if (!connected) return;
    void fetchProducts({ skus: ['premium'] }).catch((error) => {
      console.warn('Product fetch failed:', error);
    });
  }, [connected, fetchProducts]);

  return (
    <FlatList
      data={products}
      keyExtractor={(product) => product.id}
      renderItem={({ item }) => (
        <Button
          title={\`\${item.title} - \${item.displayPrice}\`}
          disabled={!connected}
          onPress={() => {
            void requestPurchase({
              request: {
                apple: { sku: item.id },
                google: { skus: [item.id] },
              },
              type: 'in-app',
            }).catch((error) =>
              console.warn('Purchase request failed:', error),
            );
          }}
        />
      )}
    />
  );
}`}
        </CodeBlock>

        <p>
          Each call here has a full reference — see{' '}
          <Link to="/docs/apis/fetch-products">
            <code>fetchProducts</code>
          </Link>
          ,{' '}
          <Link to="/docs/apis/request-purchase">
            <code>requestPurchase</code>
          </Link>
          , and{' '}
          <Link to="/docs/apis/finish-transaction">
            <code>finishTransaction</code>
          </Link>{' '}
          for parameters and per-store behavior, and{' '}
          <Link to="/docs/errors">
            <code>ErrorCode</code>
          </Link>{' '}
          for the full error reference.
        </p>

        <Callout kind="warning" title="Critical">
          Always call <code>finishTransaction</code> after verifying a purchase.
          On Android, unfinished purchases are automatically refunded after 3
          days.
        </Callout>

        <p>
          The <code>useIAP</code> hook API is identical to react-native-iap:
          methods return <code>Promise&lt;void&gt;</code> and update internal
          state — use <code>onPurchaseSuccess</code> for purchase results.
        </p>
      </section>

      <section>
        <h2 id="differences" className="anchor-heading">
          Differences from react-native-iap
          <a href="#differences" className="anchor-link">
            #
          </a>
        </h2>
        <p>
          expo-iap and react-native-iap share the same OpenIAP API; they differ
          only in tooling:
        </p>
        <ul>
          <li>
            Uses <code>npx expo install</code> instead of{' '}
            <code>npm install</code>
          </li>
          <li>Supports Expo managed workflow (no manual native code needed)</li>
          <li>
            Built on the Expo Modules architecture instead of{' '}
            <Link to="/docs/setup/react-native#nitro-modules">
              Nitro Modules
            </Link>
            , the C++/JSI binding layer react-native-iap uses
          </li>
        </ul>
      </section>

      <section>
        <h2 id="error-handling" className="anchor-heading">
          Error Handling
          <a href="#error-handling" className="anchor-link">
            #
          </a>
        </h2>
        <p>
          Errors are automatically normalized to the{' '}
          <Link to="/docs/errors">
            <code>ErrorCode</code>
          </Link>{' '}
          enum. The default SDK entry point exports the helper set below.{' '}
          <code>isRecoverableError</code> is also available from the Vega entry
          point.
        </p>
        <CodeBlock language="typescript">
          {`import {
  isUserCancelledError,
  isRecoverableError,
  getUserFriendlyErrorMessage,
} from 'expo-iap';

// In useIAP onPurchaseError callback:
if (isUserCancelledError(error)) return;

if (isRecoverableError(error)) {
  showRetryDialog();
  return;
}

Alert.alert('Error', getUserFriendlyErrorMessage(error));`}
        </CodeBlock>
        <p>
          Use the helper to choose recovery for the failed operation. Before
          another purchase request,{' '}
          <Link to="/docs/errors#retry-strategy">
            reconcile pending and completed or owned purchases
          </Link>
          .
        </p>
      </section>

      <section>
        <h2 id="tvos" className="anchor-heading">
          tvOS Support
          <a href="#tvos" className="anchor-link">
            #
          </a>
        </h2>
        <p>
          expo-iap supports Apple TV (tvOS) through{' '}
          <a
            href="https://github.com/react-native-tvos/react-native-tvos"
            target="_blank"
            rel="noopener noreferrer"
          >
            react-native-tvos
          </a>
          . Requires <strong>tvOS 16.0+</strong>; Expo SDK 56 and later need
          16.4+.
        </p>

        <h3 id="tvos-configuration" className="anchor-heading">
          Configuration
          <a href="#tvos-configuration" className="anchor-link">
            #
          </a>
        </h3>
        <p>
          Replace <code>react-native</code> with the{' '}
          <code>react-native-tvos</code> release that matches your Expo SDK in
          your <code>package.json</code>. For SDK 58:
        </p>
        <CodeBlock language="json">
          {`{
  "dependencies": {
    "react-native": "npm:react-native-tvos@0.88.1-0",
    "@react-native-tvos/config-tv": "^0.1.6",
    ${EXPO_PACKAGE.dependencyLine}
  }
}`}
        </CodeBlock>
        <p>
          Then configure your <code>app.config.ts</code> conditionally using the{' '}
          <code>EXPO_TV</code> environment variable:
        </p>
        <CodeBlock language="typescript">
          {`import type { ConfigContext, ExpoConfig } from '@expo/config';

export default ({ config }: ConfigContext): ExpoConfig => {
  const isTV = process.env.EXPO_TV === '1';

  return {
    ...config,
    name: 'my-app',
    slug: 'my-app',
    plugins: [
      ...(isTV
        ? [['@react-native-tvos/config-tv', { isTV: true }] as [string, any]]
        : []),
      ['expo-iap', {}],
      [
        'expo-build-properties',
        {
          ios: {
            deploymentTarget: '16.4',
          },
        },
      ],
    ],
  };
};`}
        </CodeBlock>
        <p>Build for tvOS:</p>
        <CodeBlock language="bash">
          {`# Prebuild for tvOS
EXPO_TV=1 npx expo prebuild --platform ios --clean

# Run on simulator
EXPO_TV=1 npx expo run:ios --device "Apple TV 4K (3rd generation)"`}
        </CodeBlock>

        <Callout kind="note">
          Offer-code redemption (<code>openRedeemOfferCode</code>) is{' '}
          <strong>not supported</strong> on tvOS. Direct users to redeem codes
          on their iPhone or through Apple TV settings instead.
        </Callout>
      </section>

      <section>
        <h2 id="legacy-expo-sdks" className="anchor-heading">
          Legacy Expo SDKs
          <a href="#legacy-expo-sdks" className="anchor-link">
            #
          </a>
        </h2>

        <Callout kind="warning">
          Expo SDK 52 (React Native 0.76.x) uses Kotlin 1.9.x, which is
          incompatible with the current OpenIAP Android artifacts. Upgrade to{' '}
          <strong>Expo SDK 58</strong>, the version validated by the current
          release (see <a href="#android-kotlin">Android Kotlin Version</a>).
        </Callout>

        <p>
          Do not force an older Google Play Billing dependency with a config
          plugin. The OpenIAP Android artifact, its Kotlin metadata, and the
          Billing dependency are released and tested together; replacing only
          Billing does not make an older Expo toolchain compatible.
        </p>
      </section>

      <section>
        <h2 id="troubleshooting" className="anchor-heading">
          Troubleshooting
          <a href="#troubleshooting" className="anchor-link">
            #
          </a>
        </h2>

        <h3 id="products-not-found" className="anchor-heading">
          Products not found
          <a href="#products-not-found" className="anchor-link">
            #
          </a>
        </h3>
        <p>
          The App Store and Google Play do not treat this as an error. On iOS
          the product is missing from the list, so the screen may stay blank. On
          Google Play it comes back with an empty title and price, and{' '}
          <code>productStatusAndroid</code> can say why. Amazon and Horizon are
          covered in{' '}
          <a href="/docs/apis/fetch-products">
            <code>fetchProducts</code>
          </a>
          . To fix it:
        </p>
        <ul>
          <li>
            Ensure all agreements are signed in App Store Connect / Google Play
            Console
          </li>
          <li>
            Verify banking, legal, and tax information is complete and approved
          </li>
          <li>Check that bundle ID / package name matches exactly</li>
          <li>
            Products must be in "Ready to Submit" status (Apple) or "Active"
            (Google)
          </li>
          <li>Wait 15-30 minutes after creating products before testing</li>
        </ul>

        <h3 id="build-issues" className="anchor-heading">
          Build issues
          <a href="#build-issues" className="anchor-link">
            #
          </a>
        </h3>
        <ul>
          <li>
            Clear and reinstall:{' '}
            <code>rm -rf node_modules &amp;&amp; npm install</code>
          </li>
          <li>
            For iOS, clean pods:{' '}
            <code>
              cd ios &amp;&amp; rm -rf Pods Podfile.lock &amp;&amp; pod install
            </code>
          </li>
          <li>
            For Expo projects: <code>npx expo prebuild --clean</code>
          </li>
          <li>
            Reset Metro cache: <code>npx react-native start --reset-cache</code>
          </li>
        </ul>
      </section>

      <section>
        <h2 id="next-steps" className="anchor-heading">
          Next Steps
          <a href="#next-steps" className="anchor-link">
            #
          </a>
        </h2>
        <ul>
          <li>
            <Link to="/docs/features/purchase">Purchase Guide</Link> — Complete
            purchase flow with validation and receipt verification
          </li>
          <li>
            <Link to="/docs/features/subscription">Subscription Guide</Link> —
            Subscription offers, renewal, and management
          </li>
          <li>
            <Link to="/docs/errors">Error Codes</Link> — Full error reference
            and handling strategies
          </li>
          <li>
            <Link to="/docs/apis">API Reference</Link> — All available APIs with
            multi-language examples
          </li>
          <li>
            <Link to="/docs/setup/store">Store Setup</Link> — support boundaries
            for Onside, Horizon OS (Meta Quest), and Amazon (Fire OS / Vega OS)
            targets
          </li>
          <li>
            <a
              href="https://www.npmjs.com/package/expo-iap"
              target="_blank"
              rel="noopener noreferrer"
            >
              npm: expo-iap
            </a>
            {' | '}
            <a
              href="https://github.com/hyodotdev/openiap/tree/main/libraries/expo-iap"
              target="_blank"
              rel="noopener noreferrer"
            >
              GitHub Source
            </a>
          </li>
        </ul>
      </section>
    </div>
  );
}

export default ExpoSetup;
