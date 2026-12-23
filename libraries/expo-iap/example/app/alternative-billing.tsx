import React, {useCallback, useEffect, useState} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Platform,
  Modal,
  ScrollView,
  TextInput,
} from 'react-native';
import {
  useIAP,
  requestPurchase,
  initConnection,
  isExternalPurchaseLinkAvailable,
  openExternalPurchaseLink,
  isBillingProgramAvailableAndroid,
  launchExternalLinkAndroid,
  createBillingProgramReportingDetailsAndroid,
  type Product,
  type Purchase,
  type BillingProgramAndroid,
  type ExpoPurchaseError as PurchaseError,
} from 'expo-iap';
import Loading from '../src/components/Loading';
import {CONSUMABLE_PRODUCT_IDS} from '../src/utils/constants';
import {
  alertPurchaseOutcome,
  describePurchaseOutcome,
  getReceiptPurchaseFlow,
} from '../src/utils/purchaseFlow';

/**
 * Alternative Billing Example
 *
 * Demonstrates alternative billing flows for iOS and Android:
 *
 * iOS (External Purchase Link - 17.4+):
 * - Enable the external purchase entitlement in app.config.ts
 * - Check eligibility with isExternalPurchaseLinkAvailable()
 * - openExternalPurchaseLink() shows Apple's disclosure, then opens the URL
 * - No onPurchaseUpdated callback; the purchase completes on your website
 * - Report the returned reportToken from your server
 *
 * Android (Billing Programs API - 8.2.0+):
 * - Step 1: Check availability with isBillingProgramAvailableAndroid()
 * - Step 2: Create a reporting token with createBillingProgramReportingDetailsAndroid()
 * - Step 3: Launch external link with launchExternalLinkAndroid()
 * - Must report external transaction token to Google Play backend within 24 hours
 * - No onPurchaseUpdated callback
 *
 * Android (User Choice Billing - 7.0+):
 * - Call requestPurchase() with enableBillingProgramAndroid: 'user-choice-billing'
 * - Google shows selection dialog automatically
 * - If user selects Google Play: onPurchaseUpdated callback
 * - If user selects alternative: onUserChoiceBillingAndroid callback
 *
 * Android (External Payments - 8.3.0+, Japan only):
 * - Call requestPurchase() with developerBillingOption
 * - If user selects your billing: onDeveloperProvidedBillingAndroid callback
 */

type AndroidBillingFlow = 'billing-programs' | 'user-choice-billing';

// Billing programs that support external link flow (not user-choice-billing)
const EXTERNAL_BILLING_PROGRAMS: BillingProgramAndroid[] = [
  'external-offer',
  'external-payments',
  'external-content-link',
];

const isVegaOS = (): boolean => String(Platform.OS) === 'kepler';

function AlternativeBillingScreen() {
  const [externalUrl, setExternalUrl] = useState('https://openiap.dev');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [billingProgram, setBillingProgram] =
    useState<BillingProgramAndroid>('external-offer');
  const [androidBillingFlow, setAndroidBillingFlow] =
    useState<AndroidBillingFlow>('billing-programs');
  const [showModeSelector, setShowModeSelector] = useState(false);
  const [showProgramSelector, setShowProgramSelector] = useState(false);
  const [purchaseResult, setPurchaseResult] = useState<string>('');
  const [lastPurchase, setLastPurchase] = useState<Purchase | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isReconnecting, setIsReconnecting] = useState(false);
  const isVega = isVegaOS();

  // Initialize with billing program config
  const {connected, products, fetchProducts} = useIAP({
    enableBillingProgramAndroid:
      Platform.OS === 'android' ? billingProgram : undefined,
    purchaseFlow: getReceiptPurchaseFlow(),
    onPurchaseFlowOutcome: ({purchase, status}) => {
      if (!CONSUMABLE_PRODUCT_IDS.includes(purchase.productId)) return;
      setLastPurchase(purchase);
      setIsProcessing(false);
      setPurchaseResult(describePurchaseOutcome(status));
      alertPurchaseOutcome(status);
    },
    onPurchaseError: (error: PurchaseError) => {
      console.log('Purchase failed:', error);
      setIsProcessing(false);
      setPurchaseResult(`❌ Purchase failed: ${error.message}`);

      if (error.code !== 'user-cancelled') {
        Alert.alert('Error', error.message);
      }
    },
    onUserChoiceBillingAndroid: ({products: productIds}) =>
      showDeveloperBillingChosen(productIds),
    onDeveloperProvidedBillingAndroid: ({products: chosen}) =>
      showDeveloperBillingChosen(chosen.map(({id}) => id)),
  });

  const showDeveloperBillingChosen = (productIds: string[]) => {
    setIsProcessing(false);
    setPurchaseResult(
      `✅ User selected your billing\n\nProducts: ${productIds.join(
        ', ',
      )}\n\n⚠️ Process the payment, then report the external transaction token within 24 hours`,
    );
  };

  // Load products when connected
  // This screen's billing program applies only here; the others use the
  // standard client.
  useEffect(() => {
    if (Platform.OS !== 'android' || isVega) return;
    return () => {
      initConnection({}).catch((error: unknown) => {
        console.log('Failed to restore the standard client:', error);
      });
    };
  }, [isVega]);

  useEffect(() => {
    if (connected && !isVega) {
      fetchProducts({skus: CONSUMABLE_PRODUCT_IDS, type: 'in-app'}).catch(
        (error) => {
          console.log('Failed to load products:', error);
          Alert.alert('Error', 'Failed to load products');
        },
      );
    }
  }, [connected, fetchProducts, isVega]);

  // Reconnect with new billing program
  const reconnectWithProgram = useCallback(
    async (newProgram: BillingProgramAndroid, newFlow?: AndroidBillingFlow) => {
      try {
        setIsReconnecting(true);
        setPurchaseResult('Reconnecting with new billing program...');

        // A connected store reconnects itself for a different program.
        const config =
          Platform.OS === 'android'
            ? {enableBillingProgramAndroid: newProgram}
            : undefined;
        await initConnection(config);
        // Only a program and flow native applied are shown and bought with.
        setBillingProgram(newProgram);
        if (newFlow) setAndroidBillingFlow(newFlow);

        const programNames: Record<BillingProgramAndroid, string> = {
          unspecified: 'Unspecified',
          'external-content-link': 'External Content Link',
          'external-offer': 'External Offer',
          'external-payments': 'External Payments',
          'user-choice-billing': 'User Choice Billing',
          'billing-choice': 'Billing Choice',
          'alternative-billing-only': 'Alternative Billing Only',
        };

        setPurchaseResult(
          `✅ Reconnected with ${programNames[newProgram]} program`,
        );

        // Reload products
        await fetchProducts({skus: CONSUMABLE_PRODUCT_IDS, type: 'in-app'});
      } catch (error: any) {
        console.log('Reconnection error:', error);
        setPurchaseResult(`❌ Reconnection failed: ${error.message}`);
      } finally {
        setIsReconnecting(false);
      }
    },
    [fetchProducts],
  );

  // Handle iOS external purchase link
  const handleIOSAlternativeBillingPurchase = useCallback(
    async (product: Product) => {
      if (!externalUrl || externalUrl.trim() === '') {
        Alert.alert('Error', 'Please enter a valid external purchase URL');
        return;
      }

      setIsProcessing(true);
      setPurchaseResult('🌐 Opening external purchase link...');

      try {
        if (!(await isExternalPurchaseLinkAvailable())) {
          setPurchaseResult(
            '❌ External purchase links are not available for this app or storefront',
          );
          return;
        }

        // Shows Apple's disclosure sheet first, then opens the URL.
        const result = await openExternalPurchaseLink({url: externalUrl});
        console.log('[iOS] External purchase link status:', result.status);

        if (result.status === 'opened') {
          setPurchaseResult(
            `✅ External purchase link opened\n\nProduct: ${
              product.id
            }\nURL: ${externalUrl}\nReport token: ${
              result.reportToken ? 'Present' : 'Missing'
            }\n\nNote: Complete purchase on your website and report the token from your server.`,
          );
        } else if (result.status === 'cancelled') {
          setPurchaseResult('User cancelled the external purchase link');
        } else {
          setPurchaseResult('❌ External purchase link unavailable');
        }
      } catch (error: any) {
        console.log('[iOS] External purchase link error:', error);
        setPurchaseResult(`❌ Error: ${error.message}`);
        Alert.alert('Error', error.message);
      } finally {
        setIsProcessing(false);
      }
    },
    [externalUrl],
  );

  // Handle Android Billing Programs API (8.2.0+)
  const handleAndroidBillingPrograms = useCallback(
    async (product: Product) => {
      console.log('[Android] Starting Billing Programs API flow:', product.id);

      setIsProcessing(true);
      setPurchaseResult('Checking billing program availability...');

      try {
        // Step 1: Check if billing program is available
        const availability = await isBillingProgramAvailableAndroid(
          billingProgram,
        );
        console.log('[Android] Billing program available:', availability);

        if (!availability.isAvailable) {
          setPurchaseResult(
            `❌ Billing program not available\n\nProgram: ${availability.billingProgram}`,
          );
          Alert.alert(
            'Error',
            `${billingProgram} billing program is not available for this user/device`,
          );
          setIsProcessing(false);
          return;
        }

        // Step 2: Create a fresh reporting token for this redirect
        setPurchaseResult('Creating reporting token...');
        const details = await createBillingProgramReportingDetailsAndroid(
          billingProgram,
        );
        const hasReportingToken = Boolean(details.externalTransactionToken);
        console.log('[Android] Reporting details:', {
          billingProgram: details.billingProgram,
          hasExternalTransactionToken: hasReportingToken,
        });

        // Step 3: Launch external link
        setPurchaseResult('Launching external link...');
        const launched = await launchExternalLinkAndroid({
          billingProgram,
          launchMode: 'launch-in-external-browser-or-app',
          linkType: 'link-to-digital-content-offer',
          linkUri: `https://openiap.dev/purchase/${product.id}`,
        });
        if (!launched) {
          setPurchaseResult('❌ Failed to launch external link');
          return;
        }

        setPurchaseResult(
          `✅ Billing Programs API flow completed\n\nProduct: ${
            product.id
          }\nProgram: ${details.billingProgram}\nToken: ${
            hasReportingToken ? 'Present' : 'Missing'
          }\n\n⚠️ Important:\n1. Report token to Google Play within 24 hours\n2. Process payment on your external site`,
        );

        Alert.alert(
          'Demo Complete',
          'Billing Programs API flow completed.\n\nIn production, report the token to Google Play backend within 24 hours.',
        );
      } catch (error: any) {
        console.log('[Android] Billing Programs API error:', error);
        setPurchaseResult(`❌ Error: ${error.message}`);
        Alert.alert('Error', error.message);
      } finally {
        setIsProcessing(false);
      }
    },
    [billingProgram],
  );

  // User Choice Billing and External Payments: Google Play shows the choice
  // during a normal purchase.
  const handleAndroidBillingChoice = useCallback(
    (product: Product) => {
      console.log('[Android] Starting billing choice:', product.id);

      setIsProcessing(true);
      setPurchaseResult('Showing user choice dialog...');

      requestPurchase({
        request: {
          google: {
            skus: [product.id],
            ...(billingProgram === 'external-payments' && {
              developerBillingOption: {
                billingProgram,
                launchMode: 'launch-in-external-browser-or-app',
                linkUri: `https://openiap.dev/purchase/${product.id}`,
              },
            }),
          },
        },
        type: 'in-app',
      }).catch((error) => {
        console.log('[Android] Billing choice error:', error);
        setIsProcessing(false);
        setPurchaseResult(`❌ Error: ${error.message}`);
        Alert.alert('Error', error.message);
      });
    },
    [billingProgram],
  );

  // Handle purchase based on platform and mode
  const handlePurchase = useCallback(
    (product: Product) => {
      if (isVega) {
        setPurchaseResult(
          'Alternative billing is not supported on Amazon Vega. Use the standard Amazon IAP Purchase Flow or Subscription Flow screens instead.',
        );
        return;
      }

      if (Platform.OS === 'ios') {
        handleIOSAlternativeBillingPurchase(product);
      } else if (Platform.OS === 'android') {
        if (
          androidBillingFlow === 'user-choice-billing' ||
          billingProgram === 'external-payments'
        ) {
          handleAndroidBillingChoice(product);
        } else {
          void handleAndroidBillingPrograms(product);
        }
      }
    },
    [
      androidBillingFlow,
      billingProgram,
      handleIOSAlternativeBillingPurchase,
      handleAndroidBillingPrograms,
      handleAndroidBillingChoice,
      isVega,
    ],
  );

  if (!connected) {
    return <Loading message="Connecting to Store..." />;
  }

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Alternative Billing</Text>
        <Text style={styles.subtitle}>
          {isVega
            ? 'Not supported on Amazon Vega'
            : Platform.OS === 'ios'
            ? 'External purchase links (iOS 17.4+)'
            : 'Google Play alternative billing'}
        </Text>
      </View>

      <View style={styles.content}>
        {/* Info Card */}
        <View style={styles.infoCard}>
          <Text style={styles.infoTitle}>ℹ️ How It Works</Text>
          {isVega ? (
            <>
              <Text style={styles.infoText}>
                • Vega OS uses Amazon Appstore IAP through the Vega JavaScript
                runtime{'\n'}• Google Play alternative billing and iOS external
                purchase links do not apply{'\n'}• Test Amazon IAP in the
                Purchase Flow and Subscription Flow screens
              </Text>
              <Text style={styles.warningText}>
                ⚠️ Alternative billing APIs are intentionally unsupported on
                Amazon Vega.
              </Text>
            </>
          ) : Platform.OS === 'ios' ? (
            <>
              <Text style={styles.infoText}>
                • Enter your external purchase URL{'\n'}• Tap Purchase on any
                product{'\n'}• The App Store disclosure sheet appears, then the
                URL opens{'\n'}• Complete purchase on your website{'\n'}• No
                onPurchaseUpdated callback{'\n'}• Report the returned token from
                your server
              </Text>
              <Text style={styles.warningText}>
                ⚠️ iOS 17.4+ required{'\n'}
                ⚠️ Valid external URL needed{'\n'}
                ⚠️ External purchase entitlement must be enabled
              </Text>
            </>
          ) : (
            <>
              <Text style={styles.infoText}>
                {billingProgram === 'user-choice-billing'
                  ? '• User Choice Billing Mode\n• Users choose between:\n  - Google Play (30% fee)\n  - Your payment system (lower fee)\n• Google shows selection dialog\n• If Google Play: onPurchaseUpdated\n• If alternative: Manual flow'
                  : billingProgram === 'external-payments'
                  ? '• External Payments Mode (8.3.0+, Japan only)\n• Google Play shows the payment choice\n• If Google Play: onPurchaseUpdated\n• If your payment: onDeveloperProvidedBillingAndroid\n• Must report to Google within 24h'
                  : '• External Offer / Billing Programs Mode\n• Uses new Billing Programs API (8.2.0+)\n• External link flow for purchases\n• No onPurchaseUpdated callback\n• Must report to Google within 24h'}
              </Text>
              <Text style={styles.warningText}>
                ⚠️ Requires approval from Google{'\n'}
                ⚠️ Must report tokens within 24 hours{'\n'}
                ⚠️ Backend integration required
              </Text>
            </>
          )}
        </View>

        {/* Mode Selector (Android only) */}
        {Platform.OS === 'android' ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Billing Flow</Text>
            <TouchableOpacity
              style={styles.modeSelector}
              onPress={() => setShowModeSelector(true)}
            >
              <Text style={styles.modeSelectorText}>
                {androidBillingFlow === 'billing-programs'
                  ? 'Billing Programs API (8.2.0+)'
                  : 'User Choice Billing (7.0+)'}
              </Text>
              <Text style={styles.modeSelectorArrow}>▼</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Billing Program Selector (Android billing-programs only) */}
        {Platform.OS === 'android' &&
        androidBillingFlow === 'billing-programs' ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Billing Program</Text>
            <TouchableOpacity
              style={styles.modeSelector}
              onPress={() => setShowProgramSelector(true)}
            >
              <Text style={styles.modeSelectorText}>
                {billingProgram === 'external-offer'
                  ? 'External Offer'
                  : billingProgram === 'external-payments'
                  ? 'External Payments'
                  : billingProgram === 'external-content-link'
                  ? 'External Content Link'
                  : billingProgram}
              </Text>
              <Text style={styles.modeSelectorArrow}>▼</Text>
            </TouchableOpacity>
            <Text style={styles.urlHint}>
              Select the billing program to use for external purchases
            </Text>
          </View>
        ) : null}

        {/* External URL Input (iOS only) */}
        {Platform.OS === 'ios' ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>External Purchase URL</Text>
            <TextInput
              style={styles.urlInput}
              value={externalUrl}
              onChangeText={setExternalUrl}
              placeholder="https://your-payment-site.com/checkout"
              autoCapitalize="none"
              keyboardType="url"
            />
            <Text style={styles.urlHint}>
              This URL will be opened when a user taps Purchase
            </Text>
          </View>
        ) : null}

        {/* Reconnecting Status */}
        {isReconnecting ? (
          <View style={styles.warningBanner}>
            <Text style={styles.warningBannerText}>
              🔄 Reconnecting with new billing mode...
            </Text>
          </View>
        ) : null}

        {/* Connection Status */}
        <View style={styles.statusContainer}>
          <Text style={styles.statusLabel}>Store Connection:</Text>
          <Text
            style={[
              styles.statusValue,
              {color: connected ? '#4CAF50' : '#F44336'},
            ]}
          >
            {connected ? '✅ Connected' : '❌ Disconnected'}
          </Text>
          {isVega ? (
            <Text style={styles.statusSubtext}>
              Current mode: Amazon Vega standard IAP
            </Text>
          ) : Platform.OS === 'android' ? (
            <Text style={styles.statusSubtext}>
              Current program: {billingProgram.toUpperCase().replace(/-/g, '_')}
            </Text>
          ) : null}
        </View>

        {/* Products */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Select Product</Text>
          {products.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyStateText}>Loading products...</Text>
            </View>
          ) : (
            products.map((product) => (
              <TouchableOpacity
                key={product.id}
                style={[
                  styles.productCard,
                  selectedProduct?.id === product.id &&
                    styles.productCardSelected,
                ]}
                onPress={() => setSelectedProduct(product)}
              >
                <View style={styles.productHeader}>
                  <Text style={styles.productTitle}>{product.title}</Text>
                  <Text style={styles.productPrice}>
                    {product.displayPrice}
                  </Text>
                </View>
                <Text style={styles.productDescription}>
                  {product.description}
                </Text>
                {selectedProduct?.id === product.id ? (
                  <View style={styles.selectedBadge}>
                    <Text style={styles.selectedBadgeText}>✓ Selected</Text>
                  </View>
                ) : null}
              </TouchableOpacity>
            ))
          )}
        </View>

        {/* Product Details & Action */}
        {selectedProduct ? (
          <View style={styles.section}>
            <View style={styles.detailsCard}>
              <Text style={styles.detailsTitle}>Product Details</Text>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>ID:</Text>
                <Text style={styles.detailValue}>{selectedProduct.id}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Title:</Text>
                <Text style={styles.detailValue}>{selectedProduct.title}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Price:</Text>
                <Text style={styles.detailValue}>
                  {selectedProduct.displayPrice}
                </Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Type:</Text>
                <Text style={styles.detailValue}>{selectedProduct.type}</Text>
              </View>
            </View>

            <TouchableOpacity
              style={[
                styles.purchaseButton,
                (isProcessing || isVega) && {opacity: 0.5},
              ]}
              onPress={() => handlePurchase(selectedProduct)}
              disabled={isProcessing || !connected || isVega}
            >
              <Text style={styles.purchaseButtonText}>
                {isProcessing
                  ? 'Processing...'
                  : isVega
                  ? 'Not supported on Vega'
                  : Platform.OS === 'ios'
                  ? '🛒 Buy (External URL)'
                  : androidBillingFlow === 'billing-programs'
                  ? '🛒 Buy (Billing Programs)'
                  : '🛒 Buy (User Choice Billing)'}
              </Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Purchase Result */}
        {purchaseResult ? (
          <View style={styles.resultContainer}>
            <View style={styles.resultHeader}>
              <Text style={styles.resultTitle}>Purchase Result</Text>
              <TouchableOpacity
                onPress={() => {
                  setPurchaseResult('');
                  setLastPurchase(null);
                }}
              >
                <Text style={styles.dismissButton}>Dismiss</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.resultText}>{purchaseResult}</Text>
          </View>
        ) : null}

        {/* Last Purchase */}
        {lastPurchase ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Last Purchase</Text>
            <View style={styles.purchaseCard}>
              <Text style={styles.purchaseText}>
                Product: {lastPurchase.productId}
              </Text>
              <Text style={styles.purchaseText}>
                Transaction: {lastPurchase.id}
              </Text>
              <Text style={styles.purchaseText}>
                Date: {new Date(lastPurchase.transactionDate).toLocaleString()}
              </Text>
            </View>
          </View>
        ) : null}

        {/* Instructions */}
        <View style={styles.instructions}>
          <Text style={styles.instructionsTitle}>Testing Instructions:</Text>
          <Text style={styles.instructionsText}>
            1. Select a product from the list{'\n'}
            2. Tap the purchase button{'\n'}
            3. Follow the platform-specific flow{'\n'}
            4. Check the purchase result{'\n'}
            5. Verify token/URL behavior
          </Text>
        </View>
      </View>

      {/* Mode Selector Modal (Android) */}
      <Modal
        visible={showModeSelector}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowModeSelector(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Select Billing Flow</Text>
            <TouchableOpacity
              style={[
                styles.modeOption,
                androidBillingFlow === 'billing-programs' &&
                  styles.modeOptionSelected,
              ]}
              onPress={() => {
                // Leaving user choice resets to the default external program.
                if (billingProgram === 'user-choice-billing') {
                  void reconnectWithProgram(
                    'external-offer',
                    'billing-programs',
                  );
                } else {
                  setAndroidBillingFlow('billing-programs');
                }
                setShowModeSelector(false);
              }}
            >
              <Text style={styles.modeOptionTitle}>
                Billing Programs API (8.2.0+)
              </Text>
              <Text style={styles.modeOptionDescription}>
                New unified API for external billing. Uses
                isBillingProgramAvailableAndroid, launchExternalLinkAndroid, and
                createBillingProgramReportingDetailsAndroid.
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.modeOption,
                androidBillingFlow === 'user-choice-billing' &&
                  styles.modeOptionSelected,
              ]}
              onPress={() => {
                setShowModeSelector(false);
                void reconnectWithProgram(
                  'user-choice-billing',
                  'user-choice-billing',
                );
              }}
            >
              <Text style={styles.modeOptionTitle}>
                User Choice Billing (7.0+)
              </Text>
              <Text style={styles.modeOptionDescription}>
                Users can choose between Google Play and your payment system.
                Uses enableBillingProgramAndroid: 'user-choice-billing'.
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.modalCloseButton}
              onPress={() => setShowModeSelector(false)}
            >
              <Text style={styles.modalCloseButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Billing Program Selector Modal (Android) */}
      <Modal
        visible={showProgramSelector}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowProgramSelector(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Select Billing Program</Text>
            {EXTERNAL_BILLING_PROGRAMS.map((program) => (
              <TouchableOpacity
                key={program}
                style={[
                  styles.modeOption,
                  billingProgram === program && styles.modeOptionSelected,
                ]}
                onPress={() => {
                  setShowProgramSelector(false);
                  void reconnectWithProgram(program);
                }}
              >
                <Text style={styles.modeOptionTitle}>
                  {program === 'external-offer'
                    ? 'External Offer'
                    : program === 'external-payments'
                    ? 'External Payments'
                    : program === 'external-content-link'
                    ? 'External Content Link'
                    : program}
                </Text>
                <Text style={styles.modeOptionDescription}>
                  {program === 'external-offer'
                    ? 'For apps that offer digital content outside Google Play. Requires approval.'
                    : program === 'external-payments'
                    ? 'For apps in eligible regions to use alternative payment processors.'
                    : program === 'external-content-link'
                    ? 'For linking to external content already purchased outside the app.'
                    : ''}
                </Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity
              style={styles.modalCloseButton}
              onPress={() => setShowProgramSelector(false)}
            >
              <Text style={styles.modalCloseButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

export default AlternativeBillingScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    backgroundColor: '#FF9800',
    padding: 20,
    paddingTop: 40,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: 'white',
    marginBottom: 5,
  },
  subtitle: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.9)',
  },
  content: {
    padding: 15,
  },
  infoCard: {
    backgroundColor: '#FFF3E0',
    borderRadius: 8,
    padding: 15,
    marginBottom: 15,
    borderLeftWidth: 4,
    borderLeftColor: '#FF9800',
  },
  infoTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 10,
    color: '#E65100',
  },
  infoText: {
    fontSize: 13,
    color: '#5D4037',
    marginBottom: 8,
    lineHeight: 20,
  },
  warningText: {
    fontSize: 12,
    color: '#D84315',
    lineHeight: 18,
    marginTop: 4,
  },
  section: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 10,
    color: '#333',
  },
  modeSelector: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'white',
    padding: 15,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ddd',
  },
  modeSelectorText: {
    fontSize: 14,
    color: '#333',
  },
  modeSelectorArrow: {
    fontSize: 12,
    color: '#999',
  },
  urlInput: {
    backgroundColor: 'white',
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ddd',
    fontSize: 14,
  },
  urlHint: {
    fontSize: 12,
    color: '#666',
    marginTop: 5,
  },
  warningBanner: {
    backgroundColor: '#FFF3CD',
    borderLeftWidth: 4,
    borderLeftColor: '#FFC107',
    padding: 15,
    borderRadius: 8,
    marginBottom: 15,
  },
  warningBannerText: {
    fontSize: 14,
    color: '#856404',
    fontWeight: '600',
  },
  statusContainer: {
    backgroundColor: 'white',
    padding: 15,
    borderRadius: 8,
    marginBottom: 15,
  },
  statusLabel: {
    fontSize: 14,
    color: '#666',
    marginBottom: 5,
  },
  statusValue: {
    fontSize: 14,
    fontWeight: '600',
  },
  statusSubtext: {
    fontSize: 12,
    color: '#999',
    marginTop: 4,
  },
  productCard: {
    backgroundColor: 'white',
    borderRadius: 8,
    padding: 15,
    marginBottom: 10,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  productCardSelected: {
    borderColor: '#FF9800',
    backgroundColor: '#FFF3E0',
  },
  productHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  productTitle: {
    fontSize: 16,
    fontWeight: '600',
    flex: 1,
  },
  productPrice: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#FF9800',
  },
  productDescription: {
    fontSize: 14,
    color: '#666',
  },
  selectedBadge: {
    marginTop: 8,
    alignSelf: 'flex-start',
    backgroundColor: '#FF9800',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 4,
  },
  selectedBadgeText: {
    color: 'white',
    fontSize: 12,
    fontWeight: '600',
  },
  detailsCard: {
    backgroundColor: 'white',
    borderRadius: 8,
    padding: 15,
    marginBottom: 10,
  },
  detailsTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 12,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  detailLabel: {
    fontSize: 14,
    color: '#666',
  },
  detailValue: {
    fontSize: 14,
    fontWeight: '500',
    flex: 1,
    textAlign: 'right',
  },
  purchaseButton: {
    backgroundColor: '#FF9800',
    paddingVertical: 15,
    borderRadius: 8,
    alignItems: 'center',
  },
  purchaseButtonText: {
    color: 'white',
    fontWeight: '600',
    fontSize: 16,
  },
  resultContainer: {
    backgroundColor: '#E8F5E9',
    borderRadius: 8,
    padding: 15,
    marginBottom: 15,
  },
  resultHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  resultTitle: {
    fontSize: 16,
    fontWeight: '600',
  },
  dismissButton: {
    fontSize: 14,
    color: '#FF9800',
    fontWeight: '600',
  },
  resultText: {
    fontSize: 13,
    color: '#333',
    fontFamily: Platform.OS === 'ios' ? 'Courier New' : 'monospace',
    lineHeight: 18,
  },
  purchaseCard: {
    backgroundColor: 'white',
    borderRadius: 8,
    padding: 15,
  },
  purchaseText: {
    fontSize: 14,
    color: '#333',
    marginBottom: 5,
  },
  emptyState: {
    backgroundColor: 'white',
    borderRadius: 8,
    padding: 20,
    alignItems: 'center',
  },
  emptyStateText: {
    fontSize: 14,
    color: '#666',
  },
  instructions: {
    backgroundColor: '#E3F2FD',
    borderRadius: 8,
    padding: 15,
  },
  instructionsTitle: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 10,
    color: '#1565C0',
  },
  instructionsText: {
    fontSize: 12,
    color: '#333',
    lineHeight: 18,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 20,
    width: '90%',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 15,
  },
  modeOption: {
    padding: 15,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#ddd',
    marginBottom: 10,
  },
  modeOptionSelected: {
    borderColor: '#FF9800',
    backgroundColor: '#FFF3E0',
  },
  modeOptionTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 5,
  },
  modeOptionDescription: {
    fontSize: 13,
    color: '#666',
  },
  modalCloseButton: {
    backgroundColor: '#f5f5f5',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 10,
  },
  modalCloseButtonText: {
    fontSize: 16,
    color: '#666',
  },
});
