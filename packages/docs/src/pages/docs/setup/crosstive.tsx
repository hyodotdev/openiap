import { Link } from 'react-router-dom';
import AnchorLink from '../../../components/AnchorLink';
import Callout from '../../../components/Callout';
import CodeBlock from '../../../components/CodeBlock';
import SEO from '../../../components/SEO';
import { useScrollToHash } from '../../../hooks/useScrollToHash';
import { CROSSTIVE_PACKAGE } from '../../../lib/versioning';

function CrosstiveSetup() {
  useScrollToHash();

  return (
    <div className="doc-page">
      <SEO
        title="Crosstive Setup"
        description="Install crosstive-iap and sell in-app purchases in Crosstive apps with StoreKit 2, Google Play, Meta Horizon, and Amazon Appstore."
        path="/docs/setup/crosstive"
        keywords="crosstive-iap, Crosstive IAP, in-app purchase, StoreKit 2, Google Play Billing, useIAP"
      />
      <h1>Crosstive Setup</h1>
      <p>
        <code>crosstive-iap</code> adds in-app purchases to apps built with{' '}
        <a
          href="https://crosstive.hyo.dev"
          target="_blank"
          rel="noopener noreferrer"
        >
          Crosstive
        </a>
        . It uses StoreKit 2 on iOS, and Google Play, Meta Horizon, or Amazon
        Appstore on Android. The API is the one{' '}
        <Link to="/docs/setup/react-native">react-native-iap</Link> and{' '}
        <Link to="/docs/setup/expo">expo-iap</Link> have, apart from the{' '}
        <a href="#limits">limits</a> below.
      </p>
      <p>
        You need Crosstive 0.2.1 or a later 0.2 release, React Native 0.88 or
        later, iOS 15.1 or later, and Android API 24 or later.
      </p>

      <Callout kind="important" title="Before you start">
        Set up your products and testers first:{' '}
        <Link to="/docs/ios-setup">iOS Setup</Link> |{' '}
        <Link to="/docs/android-setup">Android Setup</Link>
      </Callout>

      <section>
        <AnchorLink id="installation" level="h2">
          Installation
        </AnchorLink>
        <CodeBlock language="bash">
          {CROSSTIVE_PACKAGE.installCommand}
        </CodeBlock>
        <p>
          Then build the app again. Crosstive links the module and adds the
          store libraries; there is no config plugin and nothing to add to{' '}
          <code>crosstive.json</code>.
        </p>
        <CodeBlock language="bash">{`npx crosstive run ios
npx crosstive run android`}</CodeBlock>
      </section>

      <section>
        <AnchorLink id="android-store" level="h2">
          Choose the Android store
        </AnchorLink>
        <p>
          A debug build links the store of the connected device: Meta Horizon
          for a Quest, Amazon for a Fire device, and Google Play for anything
          else. With several devices attached, <code>ANDROID_SERIAL</code> picks
          one; without it the build links Google Play. A release build defaults
          to Google Play. To override either default, name the store with{' '}
          <code>openiapStore</code> or a store flavor in the Gradle task; if you
          use both, they must match:
        </p>
        <CodeBlock language="bash">{`npx crosstive build android --no-compile
cd android
./gradlew assembleRelease -PopeniapStore=horizon   # or amazon`}</CodeBlock>
        <ul>
          <li>
            <strong>Horizon</strong> needs the app id in{' '}
            <code>crosstive.json</code>; see{' '}
            <Link to="/docs/setup/store/horizon#crosstive">Horizon OS</Link>.
          </li>
          <li>
            <strong>Amazon</strong> needs the public key in the app’s assets;
            see{' '}
            <Link to="/docs/setup/store/amazon#crosstive-fire-os">Fire OS</Link>
            .
          </li>
        </ul>
      </section>

      <section>
        <AnchorLink id="usage" level="h2">
          Usage
        </AnchorLink>
        <p>
          <code>useIAP</code> connects to the store and removes its listeners
          when the screen unmounts. Verify and grant a purchase before you
          finish it.
        </p>
        <CodeBlock language="typescript">
          {`import { useEffect } from 'react';
import { Alert, Button, FlatList } from 'react-native';
import {
  ErrorCode,
  finishTransaction,
  useIAP,
  type Purchase,
} from 'crosstive-iap';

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

export function Store() {
  const { connected, products, fetchProducts, requestPurchase } = useIAP({
    // Return the promise, so owned purchases refresh once you finish.
    onPurchaseSuccess: (purchase) =>
      handlePurchase(purchase).catch((error) => {
        console.warn('Purchase handling failed:', error);
      }),
    onPurchaseError: (error) => {
      if (error.code === ErrorCode.UserCancelled) return;
      // A second tap on Android; the first purchase is still running.
      if (error.code === ErrorCode.PurchaseInProgress) return;
      Alert.alert('Purchase failed', error.message);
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
          onPress={() => {
            void requestPurchase({
              request: {
                apple: { sku: item.id },
                google: { skus: [item.id] },
              },
              type: 'in-app',
            }).catch((error) => {
              console.warn('Purchase request failed:', error);
            });
          }}
        />
      )}
    />
  );
}`}
        </CodeBlock>
        <p>
          For subscriptions, restore, and pending purchases, follow the{' '}
          <Link to="/docs/features/purchase">Purchase Guide</Link>. The{' '}
          <Link to="/docs/apis">API reference</Link> covers every call.
        </p>
      </section>

      <section>
        <AnchorLink id="limits" level="h2">
          Limits
        </AnchorLink>
        <ul>
          <li>Vega OS and the Onside marketplace are not supported.</li>
          <li>
            <code>requestPurchase</code> rejects when a purchase fails or the
            user cancels, as in expo-iap; react-native-iap resolves with an
            empty list. A store failure or cancellation reaches the error
            listener too, so show it in one place only; an invalid request only
            rejects.
          </li>
          <li>
            Pass <code>apiKey</code> in every IAPKit call. There is no app
            setting for it.
          </li>
          <li>
            <code>deepLinkToSubscriptionsIOS</code> and{' '}
            <code>deepLinkToSubscriptionsAndroid</code> are not exported. Call{' '}
            <Link to="/docs/apis/deep-link-to-subscriptions">
              <code>deepLinkToSubscriptions</code>
            </Link>{' '}
            on both platforms.
          </li>
          <li>
            <code>requestReceiptRefreshIOS</code> is not exported. Call{' '}
            <code>syncIOS()</code>, then <code>getReceiptDataIOS()</code>.
          </li>
        </ul>
      </section>

      <section>
        <AnchorLink id="next-steps" level="h2">
          Next Steps
        </AnchorLink>
        <ul>
          <li>
            <Link to="/docs/features/validation">Validation</Link> — verify
            purchases on your server or with IAPKit
          </li>
          <li>
            <Link to="/docs/errors">Error Codes</Link> — what each error means
            and when to retry
          </li>
          <li>
            <a
              href="https://github.com/hyodotdev/openiap/tree/main/libraries/crosstive-iap/example"
              target="_blank"
              rel="noopener noreferrer"
            >
              Example app
            </a>{' '}
            |{' '}
            <a
              href={CROSSTIVE_PACKAGE.npmUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              npm
            </a>
          </li>
        </ul>
      </section>
    </div>
  );
}

export default CrosstiveSetup;
