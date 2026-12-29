import {useState, useEffect, useCallback} from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import type {PurchaseError} from 'crosstive-iap';
import {useIAP, deepLinkToSubscriptions} from 'crosstive-iap';
import Loading from '../src/components/Loading';
import {useDataModal} from '../src/contexts/DataModalContext';
import {getErrorMessage} from '../src/utils/errorUtils';
import {purchaseFlow} from '../src/utils/purchaseFlow';

const subscriptionIds = [
  'dev.hyo.martie.premium', // Same as subscription-flow
];

export default function AvailablePurchases() {
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [restoreStatus, setRestoreStatus] = useState<string | null>(null);
  const [subscriptionLinkMessage, setSubscriptionLinkMessage] = useState<
    string | null
  >(null);

  // Use global modal context
  const {showData} = useDataModal();

  const {
    connected,
    subscriptions,
    availablePurchases,
    activeSubscriptions,
    getAvailablePurchases,
    getActiveSubscriptions,
    fetchProducts,
    restorePurchases,
    reconnect,
  } = useIAP({
    onError: (error) => setConnectionError(getErrorMessage(error)),
    // Restore re-confirms owned purchases through the app's purchase flow.
    purchaseFlow,
    onPurchaseSuccess: (purchase) => {
      console.log('[AVAILABLE-PURCHASES] Purchase received:', {
        productId: purchase.productId,
        transactionId: purchase.id,
        store: purchase.store,
      });
    },
    onPurchaseError: (error: PurchaseError) => {
      console.log('[AVAILABLE-PURCHASES] Purchase failed:', error);
      Alert.alert('Purchase Failed', error.message);
    },
  });

  const checkSubscriptionStatus = useCallback(async () => {
    if (!connected || isCheckingStatus) {
      console.log(
        '[AVAILABLE-PURCHASES] Skipping subscription status check - not connected or already checking',
      );
      return;
    }

    console.log('[AVAILABLE-PURCHASES] Checking subscription status...');
    setIsCheckingStatus(true);
    try {
      const subs = await getActiveSubscriptions();
      console.log(
        '[AVAILABLE-PURCHASES] Active subscriptions result:',
        subs.length,
        'items',
      );
    } catch (error) {
      console.log(
        '[AVAILABLE-PURCHASES] Error checking subscription status:',
        error,
      );
      console.log(
        '[AVAILABLE-PURCHASES] Subscription status check failed, but existing state preserved',
      );
    } finally {
      setIsCheckingStatus(false);
    }
  }, [connected, getActiveSubscriptions, isCheckingStatus]);

  const handleGetAvailablePurchases = async () => {
    if (!connected) return;

    setLoading(true);
    try {
      console.log('Loading available purchases...');
      await getAvailablePurchases();
      console.log('Available purchases request sent');
    } catch (error) {
      console.log('Error getting available purchases:', error);
      Alert.alert('Error', 'Failed to get available purchases');
    } finally {
      setLoading(false);
    }
  };

  const handleRestorePurchases = async () => {
    setRestoring(true);
    setRestoreStatus('Restoring purchases...');
    try {
      await restorePurchases();
      setRestoreStatus('Purchases restored.');
    } catch (error) {
      setRestoreStatus(`Restore failed: ${getErrorMessage(error)}`);
    } finally {
      setRestoring(false);
    }
  };

  // Load products and available purchases once connected
  useEffect(() => {
    if (connected) {
      console.log(
        '[AVAILABLE-PURCHASES] Connected to store, loading subscription products...',
      );
      fetchProducts({skus: subscriptionIds, type: 'subs'}).catch((error) => {
        console.log(
          '[AVAILABLE-PURCHASES] Failed to load subscription products:',
          error,
        );
      });
      console.log(
        '[AVAILABLE-PURCHASES] Product loading request sent - waiting for results...',
      );

      // Then load available purchases
      console.log('[AVAILABLE-PURCHASES] Loading available purchases...');
      getAvailablePurchases()
        .catch((error) => {
          console.log(
            '[AVAILABLE-PURCHASES] Failed to load available purchases:',
            error,
          );
        })
        .finally(() => setLoading(false));
    }
  }, [connected, fetchProducts, getAvailablePurchases]);

  // Check subscription status separately
  useEffect(() => {
    if (connected) {
      // Use a timeout to avoid rapid consecutive calls
      const timer = setTimeout(() => {
        checkSubscriptionStatus();
      }, 500);

      return () => clearTimeout(timer);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected]);

  // Track state changes for debugging
  useEffect(() => {
    console.log(
      '[AVAILABLE-PURCHASES] availablePurchases:',
      availablePurchases.length,
      'items',
    );
  }, [availablePurchases]);

  useEffect(() => {
    console.log(
      '[AVAILABLE-PURCHASES] activeSubscriptions:',
      activeSubscriptions.length,
      'items',
    );
  }, [activeSubscriptions]);

  useEffect(() => {
    console.log(
      '[AVAILABLE-PURCHASES] subscriptions (products):',
      subscriptions.length,
      'items',
    );
  }, [subscriptions]);

  const openManageSubscriptions = () => {
    deepLinkToSubscriptions().catch((error) => {
      setSubscriptionLinkMessage(
        error instanceof Error
          ? error.message
          : 'Failed to open subscription management.',
      );
    });
  };

  if (!connected) {
    const retry = () => {
      setConnectionError(null);
      void reconnect();
    };
    return <Loading error={connectionError} onRetry={retry} />;
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.statusContainer}>
        <Text style={styles.statusText}>
          Store Connection: {connected ? '✅ Connected' : '❌ Disconnected'}
        </Text>
      </View>

      {/* Active Subscriptions Section */}
      {activeSubscriptions.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>🔄 Active Subscriptions</Text>
          <Text style={styles.subtitle}>
            Currently active subscription services
          </Text>

          {activeSubscriptions.map((subscription, index) => (
            <View
              key={subscription.productId + index}
              style={[styles.purchaseItem, styles.activeSubscriptionItem]}
            >
              <View style={styles.purchaseHeader}>
                <Text style={styles.productId}>{subscription.productId}</Text>
                <View style={styles.statusBadge}>
                  <Text style={styles.statusBadgeText}>✅ Active</Text>
                </View>
              </View>

              <View style={styles.purchaseDetails}>
                {subscription.expirationDateIOS && (
                  <View style={styles.purchaseRow}>
                    <Text style={styles.label}>Expires:</Text>
                    <Text
                      style={[
                        styles.value,
                        typeof subscription.daysUntilExpirationIOS ===
                          'number' &&
                          subscription.daysUntilExpirationIOS <= 7 &&
                          styles.expiredText,
                      ]}
                    >
                      {new Date(
                        subscription.expirationDateIOS,
                      ).toLocaleDateString()}
                      {typeof subscription.daysUntilExpirationIOS ===
                        'number' &&
                        subscription.daysUntilExpirationIOS <= 7 &&
                        ' (Soon)'}
                    </Text>
                  </View>
                )}

                {subscription.environmentIOS && (
                  <View style={styles.purchaseRow}>
                    <Text style={styles.label}>Environment:</Text>
                    <Text style={styles.value}>
                      {subscription.environmentIOS}
                    </Text>
                  </View>
                )}

                {subscription.daysUntilExpirationIOS != null && (
                  <View style={styles.purchaseRow}>
                    <Text style={styles.label}>Days Left:</Text>
                    <Text
                      style={[
                        styles.value,
                        subscription.daysUntilExpirationIOS <= 3 &&
                          styles.expiredText,
                      ]}
                    >
                      {subscription.daysUntilExpirationIOS} days
                    </Text>
                  </View>
                )}
              </View>
            </View>
          ))}
          <TouchableOpacity
            style={[styles.button, {marginTop: 8}]}
            onPress={openManageSubscriptions}
          >
            <Text style={styles.buttonText}>👤 Manage Subscriptions</Text>
          </TouchableOpacity>
          {subscriptionLinkMessage ? (
            <Text style={styles.helperText}>{subscriptionLinkMessage}</Text>
          ) : null}
        </View>
      )}

      {/* Available Purchases Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>📋 Purchase History</Text>
        <Text style={styles.subtitle}>
          Past purchases and subscription transactions
        </Text>

        {availablePurchases.length === 0 && activeSubscriptions.length === 0 ? (
          <Text style={styles.emptyText}>
            {loading ? 'Loading purchases...' : 'No purchase history found'}
          </Text>
        ) : availablePurchases.length === 0 ? (
          <Text style={styles.emptyText}>
            No historical purchases found (active subscriptions shown above)
          </Text>
        ) : (
          availablePurchases.map((purchase, index) => (
            <TouchableOpacity
              key={purchase.productId + index}
              style={styles.purchaseItem}
              activeOpacity={0.85}
              onPress={() => {
                showData(purchase, `Purchase: ${purchase.productId}`);
              }}
            >
              <View style={styles.purchaseRow}>
                <Text style={styles.label}>Product ID:</Text>
                <Text
                  style={styles.value}
                  numberOfLines={1}
                  ellipsizeMode="middle"
                >
                  {purchase.productId}
                </Text>
              </View>
              <View style={styles.purchaseRow}>
                <Text style={styles.label}>Store:</Text>
                <Text style={styles.value}>{purchase.store}</Text>
              </View>
              {purchase.transactionDate && (
                <View style={styles.purchaseRow}>
                  <Text style={styles.label}>Date:</Text>
                  <Text style={styles.value}>
                    {new Date(purchase.transactionDate).toLocaleDateString()}
                  </Text>
                </View>
              )}
              {purchase.id && (
                <View style={styles.purchaseRow}>
                  <Text style={styles.label}>Transaction ID:</Text>
                  <Text
                    style={styles.value}
                    numberOfLines={1}
                    ellipsizeMode="middle"
                  >
                    {purchase.id}
                  </Text>
                </View>
              )}

              {/* iOS-specific fields */}
              {Platform.OS === 'ios' &&
                'expirationDateIOS' in purchase &&
                purchase.expirationDateIOS && (
                  <View style={styles.purchaseRow}>
                    <Text style={styles.label}>Expires:</Text>
                    <Text
                      style={[
                        styles.value,
                        purchase.expirationDateIOS < Date.now() &&
                          styles.expiredText,
                      ]}
                    >
                      {new Date(
                        purchase.expirationDateIOS,
                      ).toLocaleDateString()}
                      {purchase.expirationDateIOS < Date.now()
                        ? ' (Expired)'
                        : ''}
                    </Text>
                  </View>
                )}

              {Platform.OS === 'ios' &&
                'environmentIOS' in purchase &&
                purchase.environmentIOS && (
                  <View style={styles.purchaseRow}>
                    <Text style={styles.label}>Environment:</Text>
                    <Text style={styles.value}>{purchase.environmentIOS}</Text>
                  </View>
                )}

              {Platform.OS === 'ios' &&
                'originalTransactionDateIOS' in purchase &&
                purchase.originalTransactionDateIOS && (
                  <View style={styles.purchaseRow}>
                    <Text style={styles.label}>Original Date:</Text>
                    <Text style={styles.value}>
                      {new Date(
                        purchase.originalTransactionDateIOS,
                      ).toLocaleDateString()}
                    </Text>
                  </View>
                )}

              {/* Android-specific fields */}
              {Platform.OS === 'android' &&
                'autoRenewingAndroid' in purchase && (
                  <View style={styles.purchaseRow}>
                    <Text style={styles.label}>Auto Renewing:</Text>
                    <Text
                      style={[
                        styles.value,
                        purchase.autoRenewingAndroid == null
                          ? undefined
                          : purchase.autoRenewingAndroid
                            ? styles.activeText
                            : styles.expiredText,
                      ]}
                    >
                      {purchase.autoRenewingAndroid == null
                        ? 'Unavailable'
                        : purchase.autoRenewingAndroid
                          ? '✅ Yes'
                          : '❌ No'}
                    </Text>
                  </View>
                )}
            </TouchableOpacity>
          ))
        )}
      </View>

      <View style={styles.actions}>
        <TouchableOpacity
          style={[styles.button, !connected && styles.buttonDisabled]}
          onPress={handleGetAvailablePurchases}
          disabled={!connected || loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>🔄 Refresh Purchases</Text>
          )}
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.button, !connected && styles.buttonDisabled]}
          onPress={handleRestorePurchases}
          disabled={!connected || restoring}
        >
          {restoring ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Restore Purchases</Text>
          )}
        </TouchableOpacity>
        {restoreStatus ? (
          <Text style={styles.helperText}>{restoreStatus}</Text>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: 20,
    backgroundColor: '#f5f5f5',
  },
  statusContainer: {
    backgroundColor: '#fff',
    padding: 15,
    borderRadius: 8,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  statusText: {
    fontSize: 16,
    fontWeight: '500',
  },
  section: {
    backgroundColor: '#fff',
    padding: 15,
    borderRadius: 8,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: '#666',
    marginBottom: 15,
    fontStyle: 'italic',
  },
  purchaseHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  productId: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    flex: 1,
  },
  statusBadge: {
    backgroundColor: '#e8f4f8',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#007AFF',
  },
  purchaseDetails: {
    gap: 8,
  },
  activeSubscriptionItem: {
    borderLeftColor: '#28a745',
    backgroundColor: '#f8fff9',
    borderLeftWidth: 4,
  },
  emptyText: {
    color: '#666',
    fontStyle: 'italic',
    textAlign: 'center',
    paddingVertical: 20,
  },
  purchaseItem: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
    borderLeftWidth: 4,
    borderLeftColor: '#007AFF',
  },
  purchaseRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  label: {
    fontWeight: '500',
    width: 120,
    color: '#333',
  },
  value: {
    flex: 1,
    color: '#666',
  },
  activeText: {
    color: '#28a745',
    fontWeight: '600',
  },
  expiredText: {
    color: '#dc3545',
    fontWeight: '600',
  },
  button: {
    backgroundColor: '#007AFF',
    paddingHorizontal: 24,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  buttonDisabled: {
    backgroundColor: '#ccc',
  },
  actions: {
    gap: 12,
    marginBottom: 20,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  helperText: {
    color: '#666',
    fontSize: 13,
    lineHeight: 18,
    marginTop: 10,
  },
});
