import { Link } from 'react-router-dom';
import AnchorLink from '../../../components/AnchorLink';
import Callout from '../../../components/Callout';
import CodeBlock from '../../../components/CodeBlock';
import LanguageTabs from '../../../components/LanguageTabs';
import SEO from '../../../components/SEO';
import { useScrollToHash } from '../../../hooks/useScrollToHash';
import {
  DESKTOP_BUILD,
  DESKTOP_CAPABILITY,
  DESKTOP_PAGE,
  DESKTOP_SHELL,
  WEB_COMPLETE,
  WEB_CONNECT,
  WEB_FINISH_TRANSACTION,
  WEB_PENDING_PURCHASES,
  WEB_REQUEST_PURCHASE,
  WINDOWS_COMPLETE,
  WINDOWS_CONNECT,
  WINDOWS_FINISH_TRANSACTION,
  WINDOWS_PENDING_PURCHASES,
  WINDOWS_REQUEST_PURCHASE,
} from '../../../lib/webWindowsExamples';

const PACKAGES_REPO = 'https://github.com/hyodotdev/openiap/tree/main/packages';

function Purchase() {
  useScrollToHash();

  return (
    <div className="doc-page">
      <SEO
        title="Purchase"
        description="Handle in-app purchases with proper transaction management - setup, purchase flow, validation, and completion."
        path="/docs/features/purchase"
        keywords="purchase flow, in-app purchase, transaction management"
      />
      <h1>Purchase</h1>
      <p>
        Handle in-app purchases with proper transaction management. This guide
        covers the complete purchase flow from setup to completion.
      </p>

      <section>
        <AnchorLink id="purchase-flow-overview" level="h2">
          Purchase Flow Overview
        </AnchorLink>
        <p>A complete purchase flow follows these steps:</p>
        <ol>
          <li>
            <strong>Setup Listeners</strong> - Register callbacks before any
            purchase
          </li>
          <li>
            <strong>Fetch Products</strong> - Get available products from the
            store
          </li>
          <li>
            <strong>Request Purchase</strong> - Initiate the purchase UI
          </li>
          <li>
            <strong>Handle Listener Callback</strong> - Receive success or error
            from listener
          </li>
          <li>
            <strong>Verify Purchase</strong> - Validate with your backend or
            IAPKit
          </li>
          <li>
            <strong>Finish Transaction</strong> - Complete the transaction
          </li>
        </ol>

        <Callout kind="warning" title="Critical">
          <p>
            You must complete all steps in order. Skipping verification or
            failing to finish transactions will cause issues:
          </p>
          <ul>
            <li>
              Android: Purchases refunded after 3 days if not acknowledged
            </li>
            <li>iOS: Transaction replays on every app launch</li>
            <li>Both: Users cannot repurchase consumables</li>
          </ul>
        </Callout>
      </section>

      <section>
        <AnchorLink id="setup-purchase-listeners" level="h2">
          Setup Purchase Listeners
        </AnchorLink>
        <p>
          Register purchase listeners <strong>before</strong> initializing the
          store connection or making purchase requests. These listeners handle
          successful purchases and errors.
        </p>

        <LanguageTabs>
          {{
            typescript: (
              <CodeBlock language="typescript">{`// expo-iap
import { useEffect, useCallback } from 'react';
import {
  initConnection,
  endConnection,
  purchaseUpdatedListener,
  purchaseErrorListener,
  type Purchase,
  type PurchaseError,
} from 'expo-iap';
// Same API in react-native-iap:
// import {
//   initConnection,
//   endConnection,
//   purchaseUpdatedListener,
//   purchaseErrorListener,
//   type Purchase,
//   type PurchaseError,
// } from 'react-native-iap';

function App() {
  useEffect(() => {
    let purchaseUpdateSubscription: ReturnType<typeof purchaseUpdatedListener>;
    let purchaseErrorSubscription: ReturnType<typeof purchaseErrorListener>;

    // 1. Subscribe before initialization can replay unfinished purchases.
    purchaseUpdateSubscription = purchaseUpdatedListener((purchase) => {
      console.log('Purchase received:', purchase.productId);
      // Handle the purchase (verify + finish)
      void handlePurchase(purchase).catch((error) => {
        console.warn('Purchase processing failed:', error);
      });
    });

    // 2. Setup error listener
    purchaseErrorSubscription = purchaseErrorListener((error) => {
      console.warn('Purchase error:', error);
      handlePurchaseError(error);
    });

    const init = async () => {
      // 3. Initialize after both listeners are ready.
      const connected = await initConnection();
      if (!connected) throw new Error('Store connection failed');
    };

    void init().catch((error) => {
      console.warn('Store initialization failed:', error);
    });

    // Cleanup on unmount
    return () => {
      purchaseUpdateSubscription?.remove();
      purchaseErrorSubscription?.remove();
      void endConnection()
        .then((ended) => {
          if (!ended) console.warn('Store teardown did not complete');
        })
        .catch((error) => {
          console.warn('Store teardown failed:', error);
        });
    };
  }, []);

  return <YourAppContent />;
}

// --- Or via the useIAP() hook (also exported from react-native-iap) ---
// useIAP handles connection, listener wiring, and cleanup for you. Pass
// onPurchaseSuccess / onPurchaseError to receive the same callbacks.
import { useIAP } from 'expo-iap';

function AppWithHook() {
  useIAP({
    // Return the promise, so owned purchases refresh once you finish.
    onPurchaseSuccess: (purchase) =>
      handlePurchase(purchase).catch((error) => {
        console.warn('Purchase processing failed:', error);
      }),
    onPurchaseError: (error) => {
      handlePurchaseError(error);
    },
  });

  return <YourAppContent />;
}`}</CodeBlock>
            ),
            swift: (
              <CodeBlock language="swift">{`import OpenIAP
import SwiftUI

@MainActor
class PurchaseManager: ObservableObject {
    private let iapStore = OpenIapStore()

    init() {
        setupListeners()
    }

    private func setupListeners() {
        // 1. Setup purchase success callback
        iapStore.onPurchaseSuccess = { [weak self] purchase in
            print("Purchase received: \\(purchase.productId)")
            Task {
                await self?.handlePurchase(purchase)
            }
        }

        // 2. Setup error callback
        iapStore.onPurchaseError = { [weak self] error in
            print("Purchase error: \\(error.localizedDescription)")
            self?.handlePurchaseError(error)
        }

        // 3. Initialize connection
        Task {
            do {
                try await iapStore.initConnection()
                guard iapStore.isConnected else {
                    print("Store connection failed")
                    return
                }
                print("Store connection established")
            } catch {
                print("Failed to connect: \\(error.localizedDescription)")
            }
        }
    }
}`}</CodeBlock>
            ),
            kotlin: (
              <CodeBlock language="kotlin">{`import dev.hyo.openiap.*
import dev.hyo.openiap.store.OpenIapStore
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.launch

class PurchaseManager(
    private val context: Context,
    private val lifecycleScope: CoroutineScope
) {
    private val iapStore = OpenIapStore(context)

    init {
        setupListeners()
    }

    private fun setupListeners() {
        // 1. Collect purchase updates using Flow
        lifecycleScope.launch {
            iapStore.currentPurchase.collect { purchase ->
                if (purchase != null) {
                    println("Purchase received: \${purchase.productId}")
                    handlePurchase(purchase)
                }
            }
        }

        // 2. Collect error updates
        lifecycleScope.launch {
            iapStore.status.collect { status ->
                status.lastError?.let { error ->
                    println("Purchase error: \${error.message}")
                    handlePurchaseError(error)
                }
            }
        }

        // 3. Initialize connection
        lifecycleScope.launch {
            try {
                val connected = iapStore.initConnection()
                if (connected) {
                    println("Store connection established")
                }
            } catch (e: Exception) {
                println("Failed to connect: \${e.message}")
            }
        }
    }
}`}</CodeBlock>
            ),
            kmp: (
              <CodeBlock language="kotlin">{`import io.github.hyochan.kmpiap.KmpIAP
import io.github.hyochan.kmpiap.kmpIapInstance
import io.github.hyochan.kmpiap.openiap.*
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.launch

class PurchaseManager(
    private val context: Context,
    private val lifecycleScope: CoroutineScope,
    private val kmpIAP: KmpIAP = kmpIapInstance
) {
    init {
        setupListeners()
    }

    private fun setupListeners() {
        // 1. Collect purchase updates using Flow
        lifecycleScope.launch(start = CoroutineStart.UNDISPATCHED) {
            kmpIAP.purchaseUpdatedListener.collect { purchase ->
                println("Purchase received: \${purchase.productId}")
                handlePurchase(purchase)
            }
        }

        // 2. Collect error updates
        lifecycleScope.launch(start = CoroutineStart.UNDISPATCHED) {
            kmpIAP.purchaseErrorListener.collect { error ->
                println("Purchase error: \${error.message}")
                handlePurchaseError(error)
            }
        }

        // 3. Initialize connection
        lifecycleScope.launch {
            try {
                val connected = kmpIAP.initConnection()
                if (connected) {
                    println("Store connection established")
                }
            } catch (e: Exception) {
                println("Failed to connect: \${e.message}")
            }
        }
    }
}`}</CodeBlock>
            ),
            dart: (
              <CodeBlock language="dart">{`import 'dart:async';
import 'package:flutter_inapp_purchase/flutter_inapp_purchase.dart';

class PurchaseManager {
  final FlutterInappPurchase _iap = FlutterInappPurchase.instance;
  StreamSubscription<Purchase>? _purchaseSubscription;
  StreamSubscription<PurchaseError>? _errorSubscription;

  Future<void> initialize() async {
    // 1. Subscribe before initialization can replay unfinished purchases.
    _purchaseSubscription = _iap.purchaseUpdatedListener.listen((purchase) {
      print('Purchase received: \${purchase.productId}');
      unawaited(_handlePurchase(purchase).catchError((Object error) {
        print('Purchase processing failed: $error');
      }));
    });

    // 2. Setup error listener
    _errorSubscription = _iap.purchaseErrorListener.listen((error) {
      print('Purchase error: \${error.message}');
      _handlePurchaseError(error);
    });

    // 3. Initialize after both stream subscriptions are ready.
    final connected = await _iap.initConnection();
    if (!connected) throw StateError('Store connection failed');
  }

  void dispose() {
    unawaited(_purchaseSubscription?.cancel());
    unawaited(_errorSubscription?.cancel());
    unawaited(
      _iap.endConnection().then<void>((ended) {
        if (!ended) print('Store teardown did not complete');
      }).catchError((Object error) {
        print('Store teardown failed: $error');
      }),
    );
  }
}`}</CodeBlock>
            ),
            csharp: (
              <CodeBlock language="csharp">{`using OpenIap;
using OpenIap.Maui;

sealed class PurchaseManager : IDisposable
{
    private readonly IOpenIap iap = OpenIapClient.Instance;
    private readonly IDisposable purchaseSubscription;
    private readonly IDisposable errorSubscription;

    public PurchaseManager()
    {
        purchaseSubscription = iap.PurchaseUpdated.Subscribe(purchase =>
            _ = HandlePurchaseSafelyAsync(purchase));
        errorSubscription = iap.PurchaseError.Subscribe(HandlePurchaseError);
    }

    private async Task HandlePurchaseSafelyAsync(Purchase purchase)
    {
        try
        {
            await HandlePurchaseAsync(purchase);
        }
        catch (Exception error)
        {
            Console.WriteLine($"Purchase processing failed: {error.Message}");
        }
    }

    public async Task InitializeAsync()
    {
        var connected = await OpenIapClient.Mutation.InitConnectionAsync();
        if (!connected) throw new InvalidOperationException("Store connection failed");
    }

    public void Dispose()
    {
        purchaseSubscription.Dispose();
        errorSubscription.Dispose();
    }
}`}</CodeBlock>
            ),
            gdscript: (
              <CodeBlock language="gdscript">{`extends Node

@onready var iap = $GodotIapWrapper

func _ready() -> void:
    setup_listeners()

func setup_listeners() -> void:
    # 1. Setup purchase success listener
    iap.purchase_received.connect(_on_purchase_received)

    # 2. Setup error listener
    iap.purchase_error.connect(_on_purchase_error)

    # 3. Initialize connection
    var connected = await iap.init_connection(null)
    if not connected:
        push_error("Store connection failed")
        return
    print("Store connection established")

func _on_purchase_received(purchase: Variant) -> void:
    print("Purchase received: %s" % purchase.product_id)
    handle_purchase(purchase)

func _on_purchase_error(error: Dictionary) -> void:
    print("Purchase error: %s" % error.get("message", ""))
    handle_purchase_error(error)

func _exit_tree() -> void:
    var ended = await iap.end_connection()
    if not ended:
        push_warning("Store teardown did not complete")`}</CodeBlock>
            ),
            web: <CodeBlock language="typescript" children={WEB_CONNECT} />,
            rust: <CodeBlock language="rust" children={WINDOWS_CONNECT} />,
          }}
        </LanguageTabs>
      </section>

      <section>
        <AnchorLink id="request-purchase" level="h2">
          Request Purchase
        </AnchorLink>
        <p>
          After setting up listeners, you can request purchases. The purchase
          request triggers the native store UI (App Store / Google Play).
        </p>

        <Callout kind="important" title="Terminology">
          APIs starting with <code>request</code> are{' '}
          <strong>event-based</strong> operations, not promise-based. Do not
          rely on their return values for actual purchase results — instead,
          listen for events through{' '}
          <Link to="/docs/events/purchase-updated-listener">
            <code>purchaseUpdatedListener</code>
          </Link>{' '}
          or{' '}
          <Link to="/docs/events/purchase-error-listener">
            <code>purchaseErrorListener</code>
          </Link>
          . See{' '}
          <Link to="/docs/apis/fetch-products#request-apis">
            API Terminology
          </Link>{' '}
          for details.
        </Callout>

        <AnchorLink id="request-purchase-consumable" level="h3">
          Consumable / Non-Consumable Products
        </AnchorLink>
        <LanguageTabs>
          {{
            typescript: (
              <CodeBlock language="typescript">{`// expo-iap
import { requestPurchase } from 'expo-iap';
// Same API in react-native-iap:
// import { requestPurchase } from 'react-native-iap';

// Purchase a one-time product (consumable or non-consumable)
const purchaseProduct = async (productId: string) => {
  try {
    await requestPurchase({
      request: {
        apple: { sku: productId },
        google: { skus: [productId] },
      },
      type: 'in-app', // 'in-app' for consumables/non-consumables
    });
    // Purchase result will be delivered to purchaseUpdatedListener
  } catch (error) {
    console.error('Purchase request failed:', error);
  }
};

// Example usage
await purchaseProduct('com.app.coins_100');

// --- Or via the useIAP() hook (also exported from react-native-iap) ---
import { useIAP } from 'expo-iap';

function BuyButton({ productId }: { productId: string }) {
  const { connected, requestPurchase } = useIAP();

  return (
    <Button
      title="Buy"
      disabled={!connected}
      onPress={() => {
        void requestPurchase({
          request: {
            apple: { sku: productId },
            google: { skus: [productId] },
          },
          type: 'in-app',
        }).catch((error) => {
          console.warn('Purchase dispatch failed', error);
        });
      }}
    />
  );
}`}</CodeBlock>
            ),
            swift: (
              <CodeBlock language="swift">{`import OpenIAP

@MainActor
func purchaseProduct(productId: String) async {
    let iapStore = OpenIapStore()

    do {
        // Request purchase - result delivered to onPurchaseSuccess
        _ = try await iapStore.requestPurchase(
            sku: productId,
            type: .inApp,  // .inApp for consumables/non-consumables
            autoFinish: false  // We'll finish manually after verification
        )
    } catch {
        print("Purchase request failed: \\(error.localizedDescription)")
    }
}

// Example usage
await purchaseProduct(productId: "com.app.coins_100")`}</CodeBlock>
            ),
            kotlin: (
              <CodeBlock language="kotlin">{`import dev.hyo.openiap.*
import dev.hyo.openiap.store.OpenIapStore
import dev.hyo.openiap.utils.toPurchaseInput

suspend fun purchaseProduct(productId: String) {
    try {
        val props = RequestPurchaseProps(
            request = RequestPurchaseProps.Request.Purchase(
                RequestPurchasePropsByPlatforms(
                    google = RequestPurchaseAndroidProps(
                        skus = listOf(productId)
                    )
                )
            ),
            type = ProductQueryType.InApp  // InApp for consumables/non-consumables
        )

        // Request purchase - result delivered to currentPurchase flow
        iapStore.requestPurchase(props)
    } catch (e: Exception) {
        println("Purchase request failed: \${e.message}")
    }
}

// Example usage
purchaseProduct("com.app.coins_100")`}</CodeBlock>
            ),
            kmp: (
              <CodeBlock language="kotlin">{`import io.github.hyochan.kmpiap.KmpIAP
import io.github.hyochan.kmpiap.openiap.*

suspend fun purchaseProduct(productId: String) {
    try {
        val props = RequestPurchaseProps(
            request = RequestPurchaseProps.Request.Purchase(
                RequestPurchasePropsByPlatforms(
                    apple = RequestPurchaseIosProps(sku = productId),
                    google = RequestPurchaseAndroidProps(
                        skus = listOf(productId)
                    )
                )
            ),
            type = ProductQueryType.InApp  // InApp for consumables/non-consumables
        )

        // The result arrives through purchaseUpdatedListener
        kmpIAP.requestPurchase(props)
    } catch (e: Exception) {
        println("Purchase request failed: \${e.message}")
    }
}

// Example usage
purchaseProduct("com.app.coins_100")`}</CodeBlock>
            ),
            dart: (
              <CodeBlock language="dart">{`import 'package:flutter_inapp_purchase/flutter_inapp_purchase.dart';

Future<void> purchaseProduct(String productId) async {
  final iap = FlutterInappPurchase.instance;

  try {
    // Result is delivered to purchaseUpdatedListener.
    await iap.requestPurchase(
      RequestPurchaseProps.inApp((
        apple: RequestPurchaseIosProps(sku: productId),
        google: RequestPurchaseAndroidProps(skus: [productId]),
      )),
    );
  } catch (e) {
    print('Purchase request failed: $e');
  }
}

// Example usage
await purchaseProduct('com.app.coins_100');`}</CodeBlock>
            ),
            csharp: (
              <CodeBlock language="csharp">{`using OpenIap;
using OpenIap.Maui;

async Task PurchaseProductAsync(string productId)
{
    await OpenIapClient.Mutation.RequestPurchaseAsync(new RequestPurchaseProps
    {
        RequestPurchase = new RequestPurchasePropsByPlatforms
        {
            Apple = new RequestPurchaseIosProps { Sku = productId },
            Google = new RequestPurchaseAndroidProps
            {
                Skus = new[] { productId },
            },
        },
        Type = ProductQueryType.InApp,
    });
}

await PurchaseProductAsync("com.app.coins_100");`}</CodeBlock>
            ),
            gdscript: (
              <CodeBlock language="gdscript">{`# Purchase a one-time product (consumable or non-consumable)
func purchase_product(product_id: String) -> void:
    var props = Types.RequestPurchaseProps.new()
    props.request = Types.RequestPurchasePropsByPlatforms.new()
    props.request.apple = Types.RequestPurchaseIosProps.new()
    props.request.apple.sku = product_id
    props.request.google = Types.RequestPurchaseAndroidProps.new()
    var skus: Array[String] = [product_id]
    props.request.google.skus = skus
    props.type = Types.ProductQueryType.IN_APP  # IN_APP for consumables/non-consumables

    # Purchase result will be delivered to the purchase_received signal
    await iap.request_purchase(props)

# Example usage
await purchase_product("com.app.coins_100")`}</CodeBlock>
            ),
            web: (
              <CodeBlock
                language="typescript"
                children={WEB_REQUEST_PURCHASE}
              />
            ),
            rust: (
              <CodeBlock language="rust" children={WINDOWS_REQUEST_PURCHASE} />
            ),
          }}
        </LanguageTabs>
      </section>

      <section>
        <AnchorLink id="verify-purchase" level="h2">
          Verify the purchase
        </AnchorLink>
        <p>
          <strong>Always verify purchases with a trusted verifier.</strong>{' '}
          Client-side store state alone can be bypassed.{' '}
          <Link to="/docs/features/validation">Validation</Link> compares the
          verifiers (your backend, a verification service, or StoreKit on the
          device), shows how the purchase flow confirms each purchase through
          your backend, and covers{' '}
          <Link to="/docs/features/validation#verify-purchase-with-provider">
            <code>verifyPurchaseWithProvider</code>
          </Link>{' '}
          for every SDK. For verification on your own server (JWS for iOS, the
          Google Play Developer API for Android), see the{' '}
          <Link to="/tutorials#verification-guides">
            server verification references
          </Link>
          .
        </p>
      </section>

      <section>
        <AnchorLink id="finish-transaction" level="h2">
          Finish Transaction
        </AnchorLink>
        <p>
          <strong>Always finish transactions after verification.</strong> This
          step is critical - unfinished transactions cause issues on both
          platforms.
        </p>

        <AnchorLink id="finish-transaction-types" level="h3">
          Transaction Types
        </AnchorLink>
        <table className="doc-table">
          <thead>
            <tr>
              <th>Type</th>
              <th>isConsumable</th>
              <th>Behavior</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Consumable</td>
              <td>
                <code>true</code>
              </td>
              <td>Product can be purchased again (coins, gems, etc.)</td>
            </tr>
            <tr>
              <td>Non-Consumable</td>
              <td>
                <code>false</code>
              </td>
              <td>
                One-time purchase, cannot be bought again (premium unlock)
              </td>
            </tr>
            <tr>
              <td>Subscription</td>
              <td>
                <code>false</code>
              </td>
              <td>Recurring purchase, managed by the store</td>
            </tr>
          </tbody>
        </table>

        <LanguageTabs>
          {{
            typescript: (
              <CodeBlock language="typescript">{`// expo-iap
import { finishTransaction, type Purchase } from 'expo-iap';
// Same API in react-native-iap:
// import { finishTransaction, type Purchase } from 'react-native-iap';

// Complete purchase flow in listener
const handlePurchase = async (purchase: Purchase) => {
  // 1. Verify on server
  const isValid = await verifyOnServer(purchase); // your backend call
  if (!isValid) {
    console.error('Invalid purchase');
    return;
  }

  // 2. Grant the product to user
  await grantProductToUser(purchase.productId);

  // 3. Finish the transaction (CRITICAL: Android auto-refunds after 3 days!)
  // - isConsumable: true = consume the purchase (can buy again)
  // - isConsumable: false = acknowledge only (one-time purchase)
  const isConsumable = purchase.productId.includes('consumable');
  await finishTransaction({ purchase, isConsumable });

  console.log('Transaction finished successfully');
};

// --- Or via the useIAP() hook (also exported from react-native-iap) ---
// useIAP exposes finishTransaction and wires the listener for you. Run the
// same verify + grant + finish flow inside onPurchaseSuccess.
import { useIAP } from 'expo-iap';

function PurchaseScreen() {
  useIAP({
    // Return the promise, so owned purchases refresh once you finish.
    onPurchaseSuccess: (purchase) =>
      handlePurchase(purchase).catch((error) =>
        console.warn('Purchase processing failed:', error),
      ),
  });

  return null;
}`}</CodeBlock>
            ),
            swift: (
              <CodeBlock language="swift">{`import OpenIAP

// Complete purchase flow
@MainActor
func handlePurchase(_ purchase: PurchaseIOS) async {
    let iapStore = OpenIapStore()

    // 1. Verify on server
    let isValid = await verifyIOSPurchase(purchase)
    guard isValid else {
        print("Invalid purchase")
        return
    }

    // 2. Grant the product to user
    await grantProductToUser(productId: purchase.productId)

    // 3. Finish the transaction (CRITICAL: Android auto-refunds after 3 days!)
    // - isConsumable: true = consume (can buy again)
    // - isConsumable: false = acknowledge only (one-time purchase)
    let isConsumable = purchase.productId.contains("consumable")
    do {
        try await iapStore.finishTransaction(purchase: purchase, isConsumable: isConsumable)
        print("Transaction finished successfully")
    } catch {
        print("Failed to finish transaction: \\(error.localizedDescription)")
    }
}`}</CodeBlock>
            ),
            kotlin: (
              <CodeBlock language="kotlin">{`// Complete purchase flow
suspend fun handlePurchase(purchase: PurchaseAndroid) {
    // 1. Verify on server
    val isValid = verifyAndroidPurchase(purchase)
    if (!isValid) {
        println("Invalid purchase")
        return
    }

    // 2. Grant the product to user
    grantProductToUser(purchase.productId)

    // 3. Finish the transaction (CRITICAL: Android auto-refunds after 3 days!)
    // - isConsumable: true = consume (can buy again)
    // - isConsumable: false = acknowledge only
    val isConsumable = purchase.productId.contains("consumable", true)
    iapStore.finishTransaction(purchase, isConsumable)

    println("Transaction finished successfully")
}`}</CodeBlock>
            ),
            kmp: (
              <CodeBlock language="kotlin">{`// Complete purchase flow
suspend fun handlePurchase(purchase: Purchase) {
    // 1. Verify on server
    val isValid = verifyOnServer(purchase)
    if (!isValid) {
        println("Invalid purchase")
        return
    }

    // 2. Grant the product to user
    grantProductToUser(purchase.productId)

    // 3. Finish the transaction (CRITICAL: Android auto-refunds after 3 days!)
    // - isConsumable: true = consume (can buy again)
    // - isConsumable: false = acknowledge only
    val isConsumable = purchase.productId.contains("consumable", true)
    kmpIAP.finishTransaction(purchase, isConsumable)

    println("Transaction finished successfully")
}`}</CodeBlock>
            ),
            dart: (
              <CodeBlock language="dart">{`// Complete purchase flow
Future<void> handlePurchase(Purchase purchase) async {
  final iap = FlutterInappPurchase.instance;

  // 1. Verify on server
  final isValid = await verifyOnServer(purchase); // your backend call
  if (!isValid) {
    print('Invalid purchase');
    return;
  }

  // 2. Grant the product to user
  await grantProductToUser(purchase.productId);

  // 3. Finish the transaction (CRITICAL: Android auto-refunds after 3 days!)
  // - isConsumable: true = consume the purchase (can buy again)
  // - isConsumable: false = acknowledge only (one-time purchase)
  final isConsumable = purchase.productId.contains('consumable');
  await iap.finishTransaction(
    purchase: purchase,
    isConsumable: isConsumable,
  );

  print('Transaction finished successfully');
}`}</CodeBlock>
            ),
            csharp: (
              <CodeBlock language="csharp">{`// Complete purchase flow
async Task HandlePurchaseAsync(Purchase purchase)
{
    // 1. Verify on server
    var isValid = await VerifyOnServerAsync(purchase);
    if (!isValid)
    {
        Console.WriteLine("Invalid purchase");
        return;
    }

    // 2. Grant the product to user
    await GrantProductToUserAsync(purchase.ProductId);

    // 3. Finish the transaction (CRITICAL: Android auto-refunds after 3 days!)
    var isConsumable = purchase.ProductId.Contains(
        "consumable", StringComparison.OrdinalIgnoreCase);
    await OpenIapClient.Mutation.FinishTransactionAsync(
        new PurchaseInput(purchase),
        isConsumable);

    Console.WriteLine("Transaction finished successfully");
}`}</CodeBlock>
            ),
            gdscript: (
              <CodeBlock language="gdscript">{`# Complete purchase flow in listener
func handle_purchase(purchase: Variant) -> void:
    # 1. Verify on server
    var is_valid = await verify_on_server(purchase)
    if not is_valid:
        print("Invalid purchase")
        return

    # 2. Grant the product to user
    await grant_product_to_user(purchase.product_id)

    # 3. Finish the transaction (CRITICAL: Android auto-refunds after 3 days!)
    # - is_consumable: true = consume the purchase (can buy again)
    # - is_consumable: false = acknowledge only (one-time purchase)
    var is_consumable = "consumable" in purchase.product_id
    await iap.finish_transaction(purchase, is_consumable)

    print("Transaction finished successfully")`}</CodeBlock>
            ),
            web: (
              <CodeBlock
                language="typescript"
                children={WEB_FINISH_TRANSACTION}
              />
            ),
            rust: (
              <CodeBlock
                language="rust"
                children={WINDOWS_FINISH_TRANSACTION}
              />
            ),
          }}
        </LanguageTabs>
      </section>

      <section>
        <AnchorLink id="complete-example" level="h2">
          Complete Example
        </AnchorLink>
        <p>Here's a complete implementation combining all steps:</p>

        <LanguageTabs>
          {{
            typescript: (
              <CodeBlock language="typescript">{`// expo-iap
import { useEffect, useCallback, useState } from 'react';
import {
  initConnection,
  endConnection,
  fetchProducts,
  purchaseUpdatedListener,
  purchaseErrorListener,
  finishTransaction,
  type Product,
  type Purchase,
  type PurchaseError,
} from 'expo-iap';
// Same API in react-native-iap:
// import {
//   initConnection,
//   endConnection,
//   fetchProducts,
//   purchaseUpdatedListener,
//   purchaseErrorListener,
//   finishTransaction,
//   type Product,
//   type Purchase,
//   type PurchaseError,
// } from 'react-native-iap';

const PRODUCT_IDS = ['com.app.premium', 'com.app.coins_100'];

// yourBackend is your authenticated verification client.
const verifyOnServer = (purchase: Purchase) =>
  yourBackend.verifyPurchase(purchase);

function PurchaseProvider({ children }: { children: React.ReactNode }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);

  const handlePurchase = useCallback(async (purchase: Purchase) => {
    setIsProcessing(true);

    try {
      // Step 1: Verify purchase on server
      if (!(await verifyOnServer(purchase))) {
        console.error('Purchase verification failed');
        return;
      }

      // Step 2: Grant product to user (your business logic)
      await grantProductToUser(purchase.productId);

      // Step 3: Finish transaction
      const isConsumable = purchase.productId.includes('coins');
      await finishTransaction({ purchase, isConsumable });

      console.log('Purchase completed successfully!');
    } catch (error) {
      console.error('Purchase processing failed:', error);
    } finally {
      setIsProcessing(false);
    }
  }, []);

  const handleError = useCallback((error: PurchaseError) => {
    console.warn('Purchase error:', error.code, error.message);
    setIsProcessing(false);
  }, []);

  useEffect(() => {
    let purchaseSub: ReturnType<typeof purchaseUpdatedListener>;
    let errorSub: ReturnType<typeof purchaseErrorListener>;

    purchaseSub = purchaseUpdatedListener((purchase) => {
      void handlePurchase(purchase).catch((error) => {
        console.warn('Purchase processing failed:', error);
      });
    });
    errorSub = purchaseErrorListener(handleError);

    const init = async () => {
      const connected = await initConnection();
      if (!connected) return;

      // Fetch products
      const items = await fetchProducts({
        skus: PRODUCT_IDS,
        type: 'in-app',
      });
      setProducts((items ?? []) as Product[]);
    };

    void init().catch((error) => {
      console.warn('Store initialization failed:', error);
    });

    return () => {
      purchaseSub?.remove();
      errorSub?.remove();
      void endConnection()
        .then((ended) => {
          if (!ended) console.warn('Store teardown did not complete');
        })
        .catch((error) => {
          console.warn('Store teardown failed:', error);
        });
    };
  }, [handlePurchase, handleError]);

  return (
    <PurchaseContext.Provider value={{ products, isProcessing }}>
      {children}
    </PurchaseContext.Provider>
  );
}

// --- Or via the useIAP() hook (also exported from react-native-iap) ---
// Same flow without manual listener / connection wiring. useIAP fetches
// state into reactive arrays and forwards purchase events to the callbacks.
import { useIAP } from 'expo-iap';

function PurchaseProviderWithHook({ children }: { children: React.ReactNode }) {
  const [isProcessing, setIsProcessing] = useState(false);

  const processPurchase = useCallback(async (purchase: Purchase) => {
    setIsProcessing(true);
    try {
      if (!(await verifyOnServer(purchase))) return;

      await grantProductToUser(purchase.productId);

      const isConsumable = purchase.productId.includes('coins');
      await finishTransaction({ purchase, isConsumable });
    } finally {
      setIsProcessing(false);
    }
  }, []);

  const { connected, products, fetchProducts } = useIAP({
    // Return the promise, so owned purchases refresh once you finish.
    onPurchaseSuccess: (purchase) =>
      processPurchase(purchase).catch((error) => {
        console.warn('Purchase processing failed:', error);
      }),
    onPurchaseError: (error) => {
      console.warn('Purchase error:', error.code, error.message);
      setIsProcessing(false);
    },
  });

  useEffect(() => {
    if (!connected) return;
    void fetchProducts({ skus: PRODUCT_IDS, type: 'in-app' }).catch((error) =>
      console.warn('Product fetch failed:', error),
    );
  }, [connected, fetchProducts]);

  return (
    <PurchaseContext.Provider value={{ products, isProcessing }}>
      {children}
    </PurchaseContext.Provider>
  );
}`}</CodeBlock>
            ),
            swift: (
              <CodeBlock language="swift">{`import OpenIAP
import SwiftUI

@MainActor
class PurchaseManager: ObservableObject {
    static let shared = PurchaseManager()

    @Published var products: [ProductIOS] = []
    @Published var isProcessing = false

    private let iapStore = OpenIapStore()

    init() {
        setupListeners()
        Task {
            do {
                try await iapStore.initConnection()
                guard iapStore.isConnected else {
                    print("Store connection failed")
                    return
                }
                try await iapStore.fetchProducts(
                    skus: ["com.app.premium", "com.app.coins_100"],
                    type: .inApp
                )
                products = iapStore.iosProducts
            } catch {
                print("Failed to fetch products: \\(error.localizedDescription)")
            }
        }
    }

    private func setupListeners() {
        iapStore.onPurchaseSuccess = { [weak self] purchase in
            guard case .purchaseIos(let iosPurchase) = purchase else { return }
            Task { @MainActor in
                await self?.handlePurchase(iosPurchase)
            }
        }

        iapStore.onPurchaseError = { [weak self] error in
            Task { @MainActor in
                self?.isProcessing = false
                print("Purchase error: \\(error.localizedDescription)")
            }
        }
    }

    func purchase(_ productId: String) async {
        isProcessing = true
        do {
            _ = try await iapStore.requestPurchase(
                sku: productId,
                type: .inApp,
                autoFinish: false
            )
        } catch {
            isProcessing = false
            print("Purchase request failed: \\(error.localizedDescription)")
        }
    }

    private func handlePurchase(_ purchase: PurchaseIOS) async {
        defer { isProcessing = false }

        // Step 1: Verify
        let isValid = await verifyIOSPurchase(purchase)
        guard isValid else {
            print("Verification failed")
            return
        }

        // Step 2: Grant product
        await grantProductToUser(productId: purchase.productId)

        // Step 3: Finish
        do {
            let isConsumable = purchase.productId.contains("coins")
            try await iapStore.finishTransaction(
                purchase: purchase,
                isConsumable: isConsumable
            )
            print("Purchase completed!")
        } catch {
            print("Failed to finish: \\(error.localizedDescription)")
        }
    }
}`}</CodeBlock>
            ),
            kotlin: (
              <CodeBlock language="kotlin">{`import dev.hyo.openiap.*
import dev.hyo.openiap.store.OpenIapStore
import kotlinx.coroutines.flow.*

class PurchaseManager(
    private val context: Context,
    private val scope: CoroutineScope
) {
    private val iapStore = OpenIapStore(context)

    private val _products = MutableStateFlow<List<ProductAndroid>>(emptyList())
    val products: StateFlow<List<ProductAndroid>> = _products.asStateFlow()

    private val _isProcessing = MutableStateFlow(false)
    val isProcessing: StateFlow<Boolean> = _isProcessing.asStateFlow()

    init {
        setupListeners()
        scope.launch {
            try {
                check(iapStore.initConnection()) { "Store connection failed" }
                val request = ProductRequest(
                    skus = listOf("com.app.premium", "com.app.coins_100"),
                    type = ProductQueryType.InApp
                )
                val result = iapStore.fetchProducts(request)
                _products.value = (result as? FetchProductsResultProducts)
                    ?.value
                    .orEmpty()
                    .filterIsInstance<ProductAndroid>()
            } catch (e: Exception) {
                println("Failed to fetch products: \${e.message}")
            }
        }
    }

    private fun setupListeners() {
        scope.launch {
            iapStore.currentPurchase.collect { purchase ->
                if (purchase != null) {
                    handlePurchase(purchase as PurchaseAndroid)
                }
            }
        }

        scope.launch {
            iapStore.status.collect { status ->
                status.lastError?.let { error ->
                    _isProcessing.value = false
                    println("Purchase error: \${error.message}")
                }
            }
        }
    }

    fun purchase(productId: String) {
        _isProcessing.value = true
        scope.launch {
            try {
                val props = RequestPurchaseProps(
                    request = RequestPurchaseProps.Request.Purchase(
                        RequestPurchasePropsByPlatforms(
                            google = RequestPurchaseAndroidProps(skus = listOf(productId))
                        )
                    ),
                    type = ProductQueryType.InApp
                )
                iapStore.requestPurchase(props)
            } catch (e: Exception) {
                _isProcessing.value = false
                println("Purchase request failed: \${e.message}")
            }
        }
    }

    private suspend fun handlePurchase(purchase: PurchaseAndroid) {
        try {
            // Step 1: Verify
            val isValid = verifyAndroidPurchase(purchase)
            if (!isValid) {
                println("Verification failed")
                return
            }

            // Step 2: Grant product
            grantProductToUser(purchase.productId)

            // Step 3: Finish
            val isConsumable = purchase.productId.contains("coins", true)
            iapStore.finishTransaction(purchase.toPurchaseInput(), isConsumable)
            println("Purchase completed!")
        } finally {
            _isProcessing.value = false
        }
    }
}`}</CodeBlock>
            ),
            kmp: (
              <CodeBlock language="kotlin">{`import io.github.hyochan.kmpiap.KmpIAP
import io.github.hyochan.kmpiap.kmpIapInstance
import io.github.hyochan.kmpiap.openiap.*
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.flow.*

class PurchaseManager(
    private val scope: CoroutineScope,
    private val kmpIAP: KmpIAP = kmpIapInstance
) {
    private val _products = MutableStateFlow<List<Product>>(emptyList())
    val products: StateFlow<List<Product>> = _products.asStateFlow()

    private val _isProcessing = MutableStateFlow(false)
    val isProcessing: StateFlow<Boolean> = _isProcessing.asStateFlow()

    init {
        setupListeners()
        scope.launch {
            try {
                check(kmpIAP.initConnection()) { "Store connection failed" }
                val request = ProductRequest(
                    skus = listOf("com.app.premium", "com.app.coins_100"),
                    type = ProductQueryType.InApp
                )
                val result = kmpIAP.fetchProducts(request)
                _products.value = (result as? FetchProductsResultProducts)
                    ?.value
                    .orEmpty()
            } catch (e: Exception) {
                println("Failed to fetch products: \${e.message}")
            }
        }
    }

    private fun setupListeners() {
        scope.launch(start = CoroutineStart.UNDISPATCHED) {
            kmpIAP.purchaseUpdatedListener.collect { purchase ->
                handlePurchase(purchase)
            }
        }

        scope.launch(start = CoroutineStart.UNDISPATCHED) {
            kmpIAP.purchaseErrorListener.collect { error ->
                _isProcessing.value = false
                println("Purchase error: \${error.message}")
            }
        }
    }

    fun purchase(productId: String) {
        _isProcessing.value = true
        scope.launch {
            try {
                val props = RequestPurchaseProps(
                    request = RequestPurchaseProps.Request.Purchase(
                        RequestPurchasePropsByPlatforms(
                            apple = RequestPurchaseIosProps(sku = productId),
                            google = RequestPurchaseAndroidProps(skus = listOf(productId))
                        )
                    ),
                    type = ProductQueryType.InApp
                )
                kmpIAP.requestPurchase(props)
            } catch (e: Exception) {
                _isProcessing.value = false
                println("Purchase request failed: \${e.message}")
            }
        }
    }

    private suspend fun handlePurchase(purchase: Purchase) {
        try {
            // Step 1: Verify
            val isValid = verifyOnServer(purchase)
            if (!isValid) {
                println("Verification failed")
                return
            }

            // Step 2: Grant product
            grantProductToUser(purchase.productId)

            // Step 3: Finish
            val isConsumable = purchase.productId.contains("coins", true)
            kmpIAP.finishTransaction(purchase, isConsumable)
            println("Purchase completed!")
        } finally {
            _isProcessing.value = false
        }
    }
}`}</CodeBlock>
            ),
            dart: (
              <CodeBlock language="dart">{`import 'dart:async';
import 'dart:io';
import 'package:flutter/foundation.dart';
import 'package:flutter_inapp_purchase/flutter_inapp_purchase.dart';

class PurchaseManager extends ChangeNotifier {
  final FlutterInappPurchase _iap = FlutterInappPurchase.instance;

  List<Product> products = [];
  bool isProcessing = false;

  StreamSubscription<Purchase>? _purchaseSub;
  StreamSubscription<PurchaseError>? _errorSub;

  Future<void> initialize() async {
    _setupListeners();
    final connected = await _iap.initConnection();
    if (!connected) throw StateError('Store connection failed');
    products = await _iap.fetchProducts<Product>(
      skus: ['com.app.premium', 'com.app.coins_100'],
      type: ProductQueryType.InApp,
    );
    notifyListeners();
  }

  void _setupListeners() {
    _purchaseSub = _iap.purchaseUpdatedListener.listen((purchase) {
      unawaited(_handlePurchase(purchase).catchError(
        (Object error) => print('Purchase processing failed: $error'),
      ));
    });

    _errorSub = _iap.purchaseErrorListener.listen((e) {
      isProcessing = false;
      notifyListeners();
      print('Purchase error: \${e.message}');
    });
  }

  Future<void> purchase(String productId) async {
    isProcessing = true;
    notifyListeners();

    try {
      await _iap.requestPurchase(
        RequestPurchaseProps.inApp((
          apple: RequestPurchaseIosProps(sku: productId),
          google: RequestPurchaseAndroidProps(skus: [productId]),
        )),
      );
    } catch (e) {
      isProcessing = false;
      notifyListeners();
      print('Purchase request failed: $e');
    }
  }

  Future<void> _handlePurchase(Purchase purchase) async {
    try {
      // Step 1: Verify
      final isValid = await _verifyPurchase(purchase);
      if (!isValid) {
        print('Verification failed');
        return;
      }

      // Step 2: Grant product
      await _grantProductToUser(purchase.productId);

      // Step 3: Finish
      final isConsumable = purchase.productId.contains('coins');
      await _iap.finishTransaction(
        purchase: purchase,
        isConsumable: isConsumable,
      );
      print('Purchase completed!');
    } finally {
      isProcessing = false;
      notifyListeners();
    }
  }

  void dispose() {
    unawaited(_purchaseSub?.cancel());
    unawaited(_errorSub?.cancel());
    unawaited(_iap.endConnection().then<void>((ended) {
      if (!ended) print('Store teardown did not complete');
    }).catchError(
      (Object error) => print('Store teardown failed: $error'),
    ));
    super.dispose();
  }
}`}</CodeBlock>
            ),
            csharp: (
              <CodeBlock language="csharp">{`using OpenIap;
using OpenIap.Maui;

sealed class PurchaseManager : IAsyncDisposable
{
    private readonly IOpenIap iap = OpenIapClient.Instance;
    private readonly IDisposable purchaseSubscription;
    private readonly IDisposable errorSubscription;

    public IReadOnlyList<Product> Products { get; private set; } = [];
    public bool IsProcessing { get; private set; }

    public PurchaseManager()
    {
        purchaseSubscription = iap.PurchaseUpdated.Subscribe(
            purchase => _ = HandlePurchaseAsync(purchase));
        errorSubscription = iap.PurchaseError.Subscribe(error =>
        {
            IsProcessing = false;
            Console.WriteLine($"{error.Code}: {error.Message}");
        });
    }

    public async Task InitializeAsync()
    {
        if (!await OpenIapClient.Mutation.InitConnectionAsync())
            throw new InvalidOperationException("Store connection failed");
        var result = await OpenIapClient.Query.FetchProductsAsync(new ProductRequest
        {
            Skus = new[] { "com.app.premium", "com.app.coins_100" },
            Type = ProductQueryType.InApp,
        });
        Products = (result as FetchProductsResultProducts)?.Value ?? [];
    }

    public async Task PurchaseAsync(string productId)
    {
        IsProcessing = true;
        await OpenIapClient.Mutation.RequestPurchaseAsync(new RequestPurchaseProps
        {
            RequestPurchase = new RequestPurchasePropsByPlatforms
            {
                Apple = new RequestPurchaseIosProps { Sku = productId },
                Google = new RequestPurchaseAndroidProps { Skus = new[] { productId } },
            },
            Type = ProductQueryType.InApp,
        });
    }

    private async Task HandlePurchaseAsync(Purchase purchase)
    {
        try
        {
            if (!await VerifyOnServerAsync(purchase)) return;
            await GrantProductToUserAsync(purchase.ProductId);
            await OpenIapClient.Mutation.FinishTransactionAsync(
                new PurchaseInput(purchase),
                purchase.ProductId.Contains("coins", StringComparison.OrdinalIgnoreCase));
        }
        catch (Exception error)
        {
            Console.WriteLine($"Purchase processing failed: {error.Message}");
        }
        finally
        {
            IsProcessing = false;
        }
    }

    public async ValueTask DisposeAsync()
    {
        purchaseSubscription.Dispose();
        errorSubscription.Dispose();
        if (!await OpenIapClient.Mutation.EndConnectionAsync())
            Console.WriteLine("Store teardown did not complete");
    }
}`}</CodeBlock>
            ),
            gdscript: (
              <CodeBlock language="gdscript">{`# Complete example: Purchase Manager (Godot)
extends Node

signal products_loaded
signal processing_changed

@onready var iap = $GodotIapWrapper
var products: Array = []
var _is_processing: bool = false
var is_processing: bool:
    get:
        return _is_processing
    set(value):
        _is_processing = value
        processing_changed.emit()

const PRODUCT_IDS: Array[String] = ["com.app.premium", "com.app.coins_100"]

func _ready() -> void:
    if not await setup_listeners():
        return

    # Fetch products directly
    var request = Types.ProductRequest.new()
    request.skus = PRODUCT_IDS
    request.type = Types.ProductQueryType.IN_APP
    products = await iap.fetch_products(request)
    products_loaded.emit()

func setup_listeners() -> bool:
    iap.purchase_received.connect(_on_purchase_received)
    iap.purchase_error.connect(_on_purchase_error)
    var connected = await iap.init_connection(null)
    if not connected:
        push_error("Store connection failed")
        return false
    return true

func purchase(product_id: String) -> void:
    is_processing = true

    var props = Types.RequestPurchaseProps.new()
    props.request = Types.RequestPurchasePropsByPlatforms.new()
    props.request.apple = Types.RequestPurchaseIosProps.new()
    props.request.apple.sku = product_id
    props.request.google = Types.RequestPurchaseAndroidProps.new()
    var skus: Array[String] = [product_id]
    props.request.google.skus = skus
    props.type = Types.ProductQueryType.IN_APP

    await iap.request_purchase(props)

func _on_purchase_received(purchase: Variant) -> void:
    # Step 1: Verify
    var is_valid = await verify_on_server(purchase)
    if not is_valid:
        print("Verification failed")
        is_processing = false
        return

    # Step 2: Grant product
    await grant_product_to_user(purchase.product_id)

    # Step 3: Finish
    var is_consumable = "coins" in purchase.product_id
    await iap.finish_transaction(purchase, is_consumable)
    print("Purchase completed!")
    is_processing = false

func _on_purchase_error(error: Dictionary) -> void:
    print("Purchase error: %s" % error.get("message", ""))
    is_processing = false

func _exit_tree() -> void:
    var ended = await iap.end_connection()
    if not ended:
        push_warning("Store teardown did not complete")`}</CodeBlock>
            ),
            web: <CodeBlock language="typescript" children={WEB_COMPLETE} />,
            rust: <CodeBlock language="rust" children={WINDOWS_COMPLETE} />,
          }}
        </LanguageTabs>
      </section>

      <section>
        <AnchorLink id="web-and-desktop" level="h2">
          Web, Linux, and Windows
        </AnchorLink>
        <Callout kind="important" title="Experimental">
          Web, Linux, and Windows support is experimental. The setup pages list
          what has been verified:{' '}
          <Link to="/docs/setup/platform/web#status">Web and Linux</Link>,{' '}
          <Link to="/docs/setup/platform/windows#status">Windows</Link>.
        </Callout>
        <p>
          The <strong>TypeScript → Web / Linux</strong> and{' '}
          <strong>Rust → Windows</strong> tabs above hold the code for these
          platforms. This section covers what works differently from a mobile
          store.
        </p>
        <ul>
          <li>
            A web page, a Linux app, and a Windows app you distribute yourself
            buy through hosted checkout with <code>@hyodotdev/openiap-web</code>
            . Set it up with{' '}
            <Link to="/docs/setup/platform/web">Web and Linux Setup</Link>.
          </li>
          <li>
            A Windows app installed from the Microsoft Store buys with the Rust
            crate <code>openiap-win</code>. Set it up with{' '}
            <Link to="/docs/setup/platform/windows">Windows Setup</Link>.
          </li>
        </ul>

        <AnchorLink id="hosted-checkout-web" level="h3">
          Hosted checkout: buy from a web page
        </AnchorLink>
        <ul>
          <li>
            Serve the page from the{' '}
            <Link to="/docs/guides/hosted-checkout-reference#client-options">
              checkout server’s origin
            </Link>
            . The return URL must be on it too: after checkout the browser lands
            there with two query parameters: <code>attempt</code>, the attempt’s
            id, and <code>result</code>, which is <code>success</code> or{' '}
            <code>cancel</code>.
          </li>
          <li>
            If finishing fails, the purchase stays unfinished and is handled
            again on the next load, so save <code>purchase.id</code> and the
            grant in one database transaction. Do not key it by product id: a
            consumable can be bought again.
          </li>
          <li>
            Do not grant from an id the page sends. Your own server asks the
            checkout server for <code>GET /v1/purchases</code> with the buyer’s
            session headers, and grants what that list holds.
          </li>
          <li>
            The server holds the account’s purchases, so they are there after a
            reload and on another device.
          </li>
          <li>
            A request that fails rejects with a <code>PurchaseError</code>. The{' '}
            <Link to="/docs/guides/hosted-checkout-reference#errors">
              error table
            </Link>{' '}
            says what to do for each code.
          </li>
        </ul>

        <AnchorLink id="hosted-checkout-desktop" level="h3">
          Hosted checkout: buy from a Linux or Windows app
        </AnchorLink>
        <p>
          A desktop app you distribute yourself uses the same client and server,
          but it opens checkout in the system browser and listens on a loopback
          address for the browser’s return. Start the server with{' '}
          <code>allowLoopbackReturn: true</code> so it accepts an{' '}
          <code>http://127.0.0.1</code> return URL; a server that only serves a
          web page should leave it off.
        </p>
        <p>
          With Tauri, <code>iap.ts</code> differs from the web in two options:{' '}
          <code>channel: &apos;desktop-direct&apos;</code> and{' '}
          <code>{"openUrl: (url) => invoke('open_external', { url })"}</code>,
          with <code>invoke</code> from <code>@tauri-apps/api/core</code>.
        </p>
        <p>
          The page waits for the purchase itself, since the browser returns to
          the app and not to a page. This <code>purchaseProduct</code> replaces
          the call that opens checkout and the code that reads{' '}
          <code>location.search</code> in the tabs above. The rest of the tabs
          work unchanged, <code>handlePurchase</code> included:
        </p>
        <CodeBlock language="typescript" children={DESKTOP_PAGE} />
        <p>
          The Rust side opens the browser and receives the return. It is the
          same file on Linux and on Windows, and needs the <code>tauri</code>{' '}
          and <code>getrandom</code> crates:
        </p>
        <CodeBlock language="rust" children={DESKTOP_SHELL} />
        <p>
          Paddle’s checkout page is on your own server, so while that server
          runs on <code>http://localhost</code> the shell has to allow that
          address too. To open Paddle’s management page, add{' '}
          <code>customer-portal.paddle.com</code> and{' '}
          <code>sandbox-customer-portal.paddle.com</code> to <code>HOSTS</code>.
        </p>
        <p>
          The window loads the page from the checkout server: set its{' '}
          <code>url</code> in <code>tauri.conf.json</code> to an address there,
          such as <code>https://shop.example.com/shop</code>. Tauri refuses
          commands from such a page unless <code>build.rs</code> declares them:
        </p>
        <CodeBlock language="rust" children={DESKTOP_BUILD} />
        <p>
          They also need a grant for that origin, in a file such as{' '}
          <code>src-tauri/capabilities/shop.json</code>:
        </p>
        <CodeBlock language="json" children={DESKTOP_CAPABILITY} />
        <p>
          <code>waitForAttempt</code> returns the last status it read when the
          time runs out, which may not be final. Deliver only on{' '}
          <code>succeeded</code>; for a status that can still change, call{' '}
          <code>waitForAttempt</code> again with the same id.
        </p>
        <p>
          The repository has a complete Tauri example app for{' '}
          <a href={`${PACKAGES_REPO}/linux`}>Linux</a> and for{' '}
          <a href={`${PACKAGES_REPO}/win`}>Windows</a>. They also close the
          listener when a checkout fails to start.
        </p>

        <AnchorLink id="microsoft-store" level="h3">
          Microsoft Store: buy in a Windows app
        </AnchorLink>
        <ul>
          <li>
            A product has two ids. <code>id</code> is the product id you chose
            in Partner Center; <code>store_id</code> is the 12-character one the
            Store calls take.
          </li>
          <li>
            Report a consumable with <code>fulfill_consumable</code>; the{' '}
            <Link to="/docs/guides/microsoft-store-reference#methods">
              quantity
            </Link>{' '}
            depends on who manages it. A durable or a subscription needs nothing
            after <code>Succeeded</code>.
          </li>
          <li>
            If the app closes between the purchase and the report,{' '}
            <code>unfulfilled_consumables</code> still lists the consumable at
            the next start. Fulfill it then with the same saved tracking id.
          </li>
          <li>
            A license belongs to the Microsoft account, not to your app’s
            account. On a shared PC, another user of your app sees the same
            licenses. If your app has its own sign-in,{' '}
            <Link to="/docs/features/validation#microsoft-store">
              verify the purchase on a server
            </Link>{' '}
            and record which account it belongs to.
          </li>
        </ul>
        <p>
          The{' '}
          <Link to="/docs/guides/microsoft-store-reference">
            Microsoft Store reference
          </Link>{' '}
          lists the calls and error codes of the crate.
        </p>
      </section>

      <section>
        <AnchorLink id="troubleshooting" level="h2">
          Troubleshooting
        </AnchorLink>

        <AnchorLink id="common-issues" level="h3">
          Common Issues
        </AnchorLink>
        <table className="doc-table">
          <thead>
            <tr>
              <th>Issue</th>
              <th>Cause</th>
              <th>Solution</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Purchase replays on launch</td>
              <td>Transaction not finished</td>
              <td>
                Call{' '}
                <Link to="/docs/apis/finish-transaction">
                  <code>finishTransaction()</code>
                </Link>{' '}
                after verification
              </td>
            </tr>
            <tr>
              <td>Android purchase refunded</td>
              <td>Not acknowledged within 3 days</td>
              <td>Finish transaction immediately after verification</td>
            </tr>
            <tr>
              <td>Cannot repurchase consumable</td>
              <td>Not consumed</td>
              <td>
                Pass <code>isConsumable: true</code> to{' '}
                <Link to="/docs/apis/finish-transaction">
                  <code>finishTransaction()</code>
                </Link>
              </td>
            </tr>
            <tr>
              <td>Listener not called</td>
              <td>Listener set up after purchase</td>
              <td>Always set up listeners before any purchase request</td>
            </tr>
          </tbody>
        </table>

        <AnchorLink id="pending-purchases" level="h3">
          Handling Pending Purchases
        </AnchorLink>
        <p>
          Check for pending (unfinished) purchases on app launch to complete
          interrupted transactions:
        </p>
        <LanguageTabs>
          {{
            typescript: (
              <CodeBlock language="typescript">{`// expo-iap
import { getAvailablePurchases } from 'expo-iap';
// Same API in react-native-iap:
// import { getAvailablePurchases } from 'react-native-iap';

const checkPendingPurchases = async () => {
  const purchases = await getAvailablePurchases();

  for (const purchase of purchases) {
    // Process each pending purchase
    await handlePurchase(purchase);
  }
};

// Call on app launch after setting up listeners
useEffect(() => {
  const init = async () => {
    // Register purchase update/error listeners before this initialization.
    const connected = await initConnection();
    if (!connected) throw new Error('Store connection failed');

    // Then check for pending purchases.
    await checkPendingPurchases();
  };

  void init().catch((error) => {
    console.warn('Pending purchase initialization failed:', error);
  });
}, []);

// --- Or with the useIAP() hook (also exported from react-native-iap) ---
// The callback handles new purchases; the effect handles the ones left
// unfinished before launch. A store can report one to both, so handlePurchase
// must be safe to run again for the same purchase.
import { useIAP } from 'expo-iap';

function PendingPurchaseHandler() {
  const { connected } = useIAP({
    // Return the promise, so owned purchases refresh once you finish.
    onPurchaseSuccess: (purchase) =>
      handlePurchase(purchase).catch((error) => {
        console.warn('Purchase processing failed:', error);
      }),
  });

  useEffect(() => {
    if (!connected) return;
    void checkPendingPurchases().catch((error) =>
      console.warn('Pending purchase processing failed:', error),
    );
  }, [connected]);

  return null;
}`}</CodeBlock>
            ),
            swift: (
              <CodeBlock language="swift">{`@MainActor
func checkPendingPurchases() async {
    let iapStore = OpenIapStore()

    do {
        try await iapStore.getAvailablePurchases()

        for purchase in iapStore.availablePurchases {
            // Process each pending purchase
            if case .purchaseIos(let iosPurchase) = purchase {
                await handlePurchase(iosPurchase)
            }
        }
    } catch {
        print("Failed to get pending purchases: \\(error.localizedDescription)")
    }
}`}</CodeBlock>
            ),
            kotlin: (
              <CodeBlock language="kotlin">{`suspend fun checkPendingPurchases() {
    try {
        val purchases = iapStore.getAvailablePurchases(null)

        for (purchase in purchases) {
            // Process each pending purchase
            if (purchase is PurchaseAndroid) {
                handlePurchase(purchase)
            }
        }
    } catch (e: Exception) {
        println("Failed to get pending purchases: \${e.message}")
    }
}`}</CodeBlock>
            ),
            kmp: (
              <CodeBlock language="kotlin">{`suspend fun checkPendingPurchases() {
    try {
        val purchases = kmpIAP.getAvailablePurchases()

        for (purchase in purchases) {
            // Process each pending purchase
            if (purchase is PurchaseAndroid) {
                handlePurchase(purchase)
            }
        }
    } catch (e: Exception) {
        println("Failed to get pending purchases: \${e.message}")
    }
}`}</CodeBlock>
            ),
            dart: (
              <CodeBlock language="dart">{`Future<void> checkPendingPurchases() async {
  final purchases = await _iap.getAvailablePurchases();

  for (final purchase in purchases) {
    // Process each pending purchase
    await _handlePurchase(purchase);
  }
}`}</CodeBlock>
            ),
            csharp: (
              <CodeBlock language="csharp">{`async Task CheckPendingPurchasesAsync()
{
    try
    {
        var purchases = await OpenIapClient.Query
            .GetAvailablePurchasesAsync();

        foreach (var purchase in purchases)
        {
            await HandlePurchaseAsync(purchase);
        }
    }
    catch (Exception error)
    {
        Console.WriteLine($"Failed to get pending purchases: {error.Message}");
    }
}`}</CodeBlock>
            ),
            gdscript: (
              <CodeBlock language="gdscript">{`func check_pending_purchases() -> void:
    var purchases = await iap.get_available_purchases()

    for purchase in purchases:
        # Process each pending purchase
        await handle_purchase(purchase)

# Call on app launch after setting up listeners
func _ready() -> void:
    setup_listeners()

    # Then check for pending purchases
    await check_pending_purchases()`}</CodeBlock>
            ),
            web: (
              <CodeBlock
                language="typescript"
                children={WEB_PENDING_PURCHASES}
              />
            ),
            rust: (
              <CodeBlock language="rust" children={WINDOWS_PENDING_PURCHASES} />
            ),
          }}
        </LanguageTabs>
      </section>

      <section>
        <AnchorLink id="references" level="h2">
          Native References
        </AnchorLink>
        <ul>
          <li>
            Apple ·{' '}
            <a
              href="https://developer.apple.com/in-app-purchase/"
              target="_blank"
              rel="noopener noreferrer"
            >
              In-App Purchase overview
            </a>
          </li>
          <li>
            Apple ·{' '}
            <a
              href="https://developer.apple.com/documentation/storekit/in-app_purchase/"
              target="_blank"
              rel="noopener noreferrer"
            >
              StoreKit 2 In-App Purchase
            </a>
          </li>
          <li>
            Apple ·{' '}
            <a
              href="https://developer.apple.com/documentation/storekit/transaction"
              target="_blank"
              rel="noopener noreferrer"
            >
              StoreKit Transaction
            </a>
          </li>
          <li>
            Google ·{' '}
            <a
              href="https://developer.android.com/google/play/billing/integrate"
              target="_blank"
              rel="noopener noreferrer"
            >
              Integrate the Google Play Billing Library
            </a>
          </li>
          <li>
            Google ·{' '}
            <a
              href="https://developer.android.com/reference/com/android/billingclient/api/BillingClient"
              target="_blank"
              rel="noopener noreferrer"
            >
              BillingClient reference
            </a>
          </li>
        </ul>
      </section>
    </div>
  );
}

export default Purchase;
