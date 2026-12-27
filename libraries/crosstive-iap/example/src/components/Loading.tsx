import {
  View,
  ActivityIndicator,
  Text,
  StyleSheet,
  Platform,
  TouchableOpacity,
} from 'react-native';

type LoadingProps = {
  /** Why the store did not connect; null while it connects. */
  error: string | null;
  onRetry: () => void;
};

/** What a screen shows until the store connects. */
export default function Loading({error, onRetry}: LoadingProps) {
  if (error) {
    return (
      <View style={styles.container}>
        <Text style={styles.message}>Store connection failed: {error}</Text>
        <TouchableOpacity
          accessibilityRole="button"
          onPress={onRetry}
          style={styles.retryButton}
        >
          <Text style={styles.retryText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }
  return (
    <View style={styles.container}>
      <ActivityIndicator
        size={Platform.OS === 'ios' ? 'large' : 48}
        color="#007AFF"
      />
      <Text style={styles.message}>Connecting to Store...</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  message: {
    marginTop: 12,
    paddingHorizontal: 24,
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
  },
  retryButton: {
    marginTop: 16,
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#007AFF',
  },
  retryText: {
    color: '#fff',
    fontWeight: '600',
  },
});
