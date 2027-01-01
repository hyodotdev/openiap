import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import SEO from '../../../components/SEO';
import { useScrollToHash } from '../../../hooks/useScrollToHash';
import Callout from '../../../components/Callout';
import CodeBlock from '../../../components/CodeBlock';
import Pagination from '../../../components/Pagination';
import AnchorLink from '../../../components/AnchorLink';
import { PROVIDER_RELEASE_VERSIONS } from './provider-release';

const noteCardStyle = {
  background: 'var(--bg-secondary)',
  border: '1px solid var(--border-color)',
  borderRadius: '0.5rem',
  padding: '1rem',
  marginBottom: '1.5rem',
  overflow: 'hidden',
  maxWidth: '100%',
};

function ClientProtocolChange({
  version,
  source,
  diff,
  children,
}: {
  version: string;
  /**
   * One path, or one per file the diff touches. A bare file name is under
   * specs/client/src, where every file lived through 1.7.0; a path with a
   * folder is relative to specs/client.
   */
  source: string | readonly string[];
  diff?: string;
  children: React.ReactNode;
}): React.JSX.Element {
  const sources = typeof source === 'string' ? [source] : source;
  const sourceUrl = (path: string) =>
    `https://github.com/hyodotdev/openiap/blob/openiap-client-protocol-${version}/specs/client/${path.includes('/') ? path : `src/${path}`}`;

  return (
    <>
      <h5>Client Protocol {version}</h5>
      {diff && (
        <pre className="code-block client-protocol-diff">
          <code>
            {diff.split('\n').map((line, index) => (
              <span key={index} data-change={line[0]}>
                {line}
                {'\n'}
              </span>
            ))}
          </code>
        </pre>
      )}
      <p>
        {children}{' '}
        {sources.length === 1 ? (
          <a href={sourceUrl(sources[0])}>View contract source</a>
        ) : (
          <>
            Contract sources:{' '}
            {sources.map((path, index) => (
              <Fragment key={path}>
                {index > 0 && ', '}
                <a href={sourceUrl(path)}>{path.split('#')[0]}</a>
              </Fragment>
            ))}
          </>
        )}
      </p>
    </>
  );
}

interface Note {
  id: string;
  date: Date;
  element: React.ReactNode;
}

interface ReleaseMetadata {
  name: string;
  version: string;
  tag: string;
}

interface ReleaseChange extends ReleaseMetadata {
  description: React.ReactNode;
}

const IAPKIT_ENTITLEMENTS_CLI_RELEASES: readonly ReleaseMetadata[] = [
  { name: '@hyodotdev/openiap', version: '0.5.1', tag: 'openiap-0.5.1' },
];

const IAPKIT_CLI_RELEASES: readonly ReleaseMetadata[] = [
  { name: '@hyodotdev/openiap', version: '0.3.0', tag: 'openiap-0.3.0' },
];

const COMMERCE_CONFORMANCE_RELEASES: readonly ReleaseMetadata[] = [
  {
    name: '@hyodotdev/openiap-commerce-protocol',
    version: '0.3.4',
    tag: 'hyodotdev-openiap-commerce-protocol-0.3.4',
  },
];

const GODOT_4_8_RELEASES: readonly ReleaseMetadata[] = [
  { name: 'godot-iap', version: '4.8.1', tag: 'godot-iap-4.8.1' },
];

const WEB_PLATFORM_TYPES_RELEASES: readonly ReleaseMetadata[] = [
  { name: '@hyodotdev/openiap', version: '0.7.0', tag: 'openiap-0.7.0' },
  {
    name: '@hyodotdev/openiap-client-protocol',
    version: '2.0.0',
    tag: 'openiap-client-protocol-2.0.0',
  },
  {
    name: '@hyodotdev/openiap-commerce-protocol',
    version: '0.4.0',
    tag: 'hyodotdev-openiap-commerce-protocol-0.4.0',
  },
  { name: 'openiap-apple', version: '5.0.0', tag: '5.0.0' },
  { name: 'openiap-google', version: '5.0.0', tag: 'google-5.0.0' },
  {
    name: 'react-native-iap',
    version: '17.8.0',
    tag: 'react-native-iap-17.8.0',
  },
  { name: 'expo-iap', version: '6.9.0', tag: 'expo-iap-6.9.0' },
  { name: 'crosstive-iap', version: '0.3.0', tag: 'crosstive-iap-0.3.0' },
  {
    name: 'flutter_inapp_purchase',
    version: '11.9.0',
    tag: 'flutter-iap-11.9.0',
  },
  { name: 'godot-iap', version: '4.8.0', tag: 'godot-iap-4.8.0' },
  { name: 'kmp-iap', version: '4.7.0', tag: 'kmp-iap-4.7.0' },
  { name: 'OpenIap.Maui', version: '3.7.0', tag: 'maui-iap-3.7.0' },
  {
    name: '@hyodotdev/openiap-web',
    version: '0.0.1',
    tag: 'openiap-web-0.0.1',
  },
  { name: 'openiap-win', version: '0.0.1', tag: 'openiap-win-0.0.1' },
];

const PURCHASE_ENVIRONMENT_RELEASES: readonly ReleaseMetadata[] = [
  {
    name: '@hyodotdev/openiap-client-protocol',
    version: '1.3.1',
    tag: 'openiap-client-protocol-1.3.1',
  },
  { name: 'openiap-apple', version: '4.0.6', tag: '4.0.6' },
  { name: 'openiap-google', version: '4.0.7', tag: 'google-4.0.7' },
  {
    name: 'react-native-iap',
    version: '17.3.0',
    tag: 'react-native-iap-17.3.0',
  },
  { name: 'expo-iap', version: '6.4.0', tag: 'expo-iap-6.4.0' },
  {
    name: 'flutter_inapp_purchase',
    version: '11.3.0',
    tag: 'flutter-iap-11.3.0',
  },
  { name: 'godot-iap', version: '4.3.0', tag: 'godot-iap-4.3.0' },
];

const RESTORE_NEWEST_TRANSACTION_RELEASES: readonly ReleaseMetadata[] = [
  {
    name: '@hyodotdev/openiap-client-protocol',
    version: '1.3.2',
    tag: 'openiap-client-protocol-1.3.2',
  },
  {
    name: '@hyodotdev/openiap-commerce-protocol',
    version: '0.3.3',
    tag: 'hyodotdev-openiap-commerce-protocol-0.3.3',
  },
  { name: 'openiap-apple', version: '4.0.8', tag: '4.0.8' },
  { name: 'openiap-google', version: '4.0.9', tag: 'google-4.0.9' },
  {
    name: 'react-native-iap',
    version: '17.3.2',
    tag: 'react-native-iap-17.3.2',
  },
  { name: 'expo-iap', version: '6.4.2', tag: 'expo-iap-6.4.2' },
  { name: 'godot-iap', version: '4.3.2', tag: 'godot-iap-4.3.2' },
  { name: 'kmp-iap', version: '4.2.2', tag: 'kmp-iap-4.2.2' },
  { name: 'OpenIap.Maui', version: '3.2.2', tag: 'maui-iap-3.2.2' },
];

const RESTORE_WITHOUT_STORE_SYNC_RELEASES: readonly ReleaseMetadata[] = [
  {
    name: '@hyodotdev/openiap-client-protocol',
    version: '1.3.3',
    tag: 'openiap-client-protocol-1.3.3',
  },
  { name: 'openiap-apple', version: '4.0.9', tag: '4.0.9' },
  { name: 'openiap-google', version: '4.0.10', tag: 'google-4.0.10' },
  {
    name: 'react-native-iap',
    version: '17.3.3',
    tag: 'react-native-iap-17.3.3',
  },
  { name: 'expo-iap', version: '6.4.3', tag: 'expo-iap-6.4.3' },
  {
    name: 'flutter_inapp_purchase',
    version: '11.3.2',
    tag: 'flutter-iap-11.3.2',
  },
  { name: 'godot-iap', version: '4.3.3', tag: 'godot-iap-4.3.3' },
  { name: 'kmp-iap', version: '4.2.3', tag: 'kmp-iap-4.2.3' },
  { name: 'OpenIap.Maui', version: '3.2.3', tag: 'maui-iap-3.2.3' },
];

const PURCHASE_RECOVERY_RELEASES: readonly ReleaseMetadata[] = [
  { name: 'openiap-apple', version: '4.0.7', tag: '4.0.7' },
  { name: 'openiap-google', version: '4.0.8', tag: 'google-4.0.8' },
  {
    name: 'react-native-iap',
    version: '17.3.1',
    tag: 'react-native-iap-17.3.1',
  },
  { name: 'expo-iap', version: '6.4.1', tag: 'expo-iap-6.4.1' },
  {
    name: 'flutter_inapp_purchase',
    version: '11.3.1',
    tag: 'flutter-iap-11.3.1',
  },
  { name: 'godot-iap', version: '4.3.1', tag: 'godot-iap-4.3.1' },
  { name: 'kmp-iap', version: '4.2.1', tag: 'kmp-iap-4.2.1' },
  { name: 'OpenIap.Maui', version: '3.2.1', tag: 'maui-iap-3.2.1' },
];

const REACT_NATIVE_NITRO_CAUSE_RELEASES: readonly ReleaseMetadata[] = [
  {
    name: 'react-native-iap',
    version: '17.3.4',
    tag: 'react-native-iap-17.3.4',
  },
];

const HORIZON_DEFAULT_OFFER_RELEASES: readonly ReleaseMetadata[] = [
  { name: 'openiap-google', version: '4.5.4', tag: 'google-4.5.4' },
  { name: 'openiap-apple', version: '4.5.4', tag: '4.5.4' },
  {
    name: 'react-native-iap',
    version: '17.7.6',
    tag: 'react-native-iap-17.7.6',
  },
  { name: 'expo-iap', version: '6.8.6', tag: 'expo-iap-6.8.6' },
  { name: 'crosstive-iap', version: '0.1.1', tag: 'crosstive-iap-0.1.1' },
  {
    name: 'flutter_inapp_purchase',
    version: '11.8.5',
    tag: 'flutter-iap-11.8.5',
  },
  { name: 'godot-iap', version: '4.7.5', tag: 'godot-iap-4.7.5' },
  { name: 'kmp-iap', version: '4.6.5', tag: 'kmp-iap-4.6.5' },
  { name: 'OpenIap.Maui', version: '3.6.5', tag: 'maui-iap-3.6.5' },
];

const CROSSTIVE_0_3_RELEASES: readonly ReleaseMetadata[] = [
  { name: 'crosstive-iap', version: '0.2.0', tag: 'crosstive-iap-0.2.0' },
];

const CROSSTIVE_RELEASES: readonly ReleaseMetadata[] = [
  { name: 'crosstive-iap', version: '0.1.0', tag: 'crosstive-iap-0.1.0' },
  {
    name: 'react-native-iap',
    version: '17.7.5',
    tag: 'react-native-iap-17.7.5',
  },
  { name: 'expo-iap', version: '6.8.5', tag: 'expo-iap-6.8.5' },
  { name: '@hyodotdev/openiap', version: '0.6.2', tag: 'openiap-0.6.2' },
];

const ANDROID_ALL_PRODUCTS_RELEASES: readonly ReleaseMetadata[] = [
  { name: 'openiap-google', version: '4.5.3', tag: 'google-4.5.3' },
  {
    name: 'react-native-iap',
    version: '17.7.4',
    tag: 'react-native-iap-17.7.4',
  },
  { name: 'expo-iap', version: '6.8.4', tag: 'expo-iap-6.8.4' },
  {
    name: 'flutter_inapp_purchase',
    version: '11.8.4',
    tag: 'flutter-iap-11.8.4',
  },
  { name: 'godot-iap', version: '4.7.4', tag: 'godot-iap-4.7.4' },
  { name: 'kmp-iap', version: '4.6.4', tag: 'kmp-iap-4.6.4' },
  { name: 'OpenIap.Maui', version: '3.6.4', tag: 'maui-iap-3.6.4' },
];

const LOWER_ANDROID_REQUIREMENT_RELEASES: readonly ReleaseMetadata[] = [
  { name: 'openiap-apple', version: '4.5.3', tag: '4.5.3' },
  { name: 'openiap-google', version: '4.5.2', tag: 'google-4.5.2' },
  {
    name: 'react-native-iap',
    version: '17.7.3',
    tag: 'react-native-iap-17.7.3',
  },
  { name: 'expo-iap', version: '6.8.3', tag: 'expo-iap-6.8.3' },
  {
    name: 'flutter_inapp_purchase',
    version: '11.8.3',
    tag: 'flutter-iap-11.8.3',
  },
  { name: 'godot-iap', version: '4.7.3', tag: 'godot-iap-4.7.3' },
  { name: 'kmp-iap', version: '4.6.3', tag: 'kmp-iap-4.6.3' },
  { name: 'OpenIap.Maui', version: '3.6.3', tag: 'maui-iap-3.6.3' },
];

const IOS_PRODUCT_LOAD_ERROR_RELEASES: readonly ReleaseMetadata[] = [
  { name: 'openiap-apple', version: '4.5.2', tag: '4.5.2' },
  {
    name: 'react-native-iap',
    version: '17.7.2',
    tag: 'react-native-iap-17.7.2',
  },
  { name: 'expo-iap', version: '6.8.2', tag: 'expo-iap-6.8.2' },
  {
    name: 'flutter_inapp_purchase',
    version: '11.8.2',
    tag: 'flutter-iap-11.8.2',
  },
  { name: 'godot-iap', version: '4.7.2', tag: 'godot-iap-4.7.2' },
  { name: 'kmp-iap', version: '4.6.2', tag: 'kmp-iap-4.6.2' },
  { name: 'OpenIap.Maui', version: '3.6.2', tag: 'maui-iap-3.6.2' },
];

const PURCHASE_RELIABILITY_RELEASES: readonly ReleaseMetadata[] = [
  {
    name: '@hyodotdev/openiap-client-protocol',
    version: '1.8.1',
    tag: 'openiap-client-protocol-1.8.1',
  },
  {
    name: '@hyodotdev/openiap-commerce-protocol',
    version: '0.3.5',
    tag: 'hyodotdev-openiap-commerce-protocol-0.3.5',
  },
  { name: '@hyodotdev/openiap', version: '0.6.1', tag: 'openiap-0.6.1' },
  { name: 'openiap-apple', version: '4.5.1', tag: '4.5.1' },
  { name: 'openiap-google', version: '4.5.1', tag: 'google-4.5.1' },
  {
    name: 'react-native-iap',
    version: '17.7.1',
    tag: 'react-native-iap-17.7.1',
  },
  { name: 'expo-iap', version: '6.8.1', tag: 'expo-iap-6.8.1' },
  {
    name: 'flutter_inapp_purchase',
    version: '11.8.1',
    tag: 'flutter-iap-11.8.1',
  },
  { name: 'godot-iap', version: '4.7.1', tag: 'godot-iap-4.7.1' },
  { name: 'kmp-iap', version: '4.6.1', tag: 'kmp-iap-4.6.1' },
  { name: 'OpenIap.Maui', version: '3.6.1', tag: 'maui-iap-3.6.1' },
];

const CAN_MAKE_PAYMENTS_IOS_RELEASES: readonly ReleaseMetadata[] = [
  {
    name: '@hyodotdev/openiap-client-protocol',
    version: '1.8.0',
    tag: 'openiap-client-protocol-1.8.0',
  },
  { name: 'openiap-apple', version: '4.5.0', tag: '4.5.0' },
  { name: 'openiap-google', version: '4.5.0', tag: 'google-4.5.0' },
  {
    name: 'react-native-iap',
    version: '17.7.0',
    tag: 'react-native-iap-17.7.0',
  },
  { name: 'expo-iap', version: '6.8.0', tag: 'expo-iap-6.8.0' },
  {
    name: 'flutter_inapp_purchase',
    version: '11.8.0',
    tag: 'flutter-iap-11.8.0',
  },
  { name: 'godot-iap', version: '4.7.0', tag: 'godot-iap-4.7.0' },
  { name: 'kmp-iap', version: '4.6.0', tag: 'kmp-iap-4.6.0' },
  { name: 'OpenIap.Maui', version: '3.6.0', tag: 'maui-iap-3.6.0' },
];

const IAPKIT_CATALOG_FILE_RELEASES: readonly ReleaseMetadata[] = [
  { name: '@hyodotdev/openiap', version: '0.6.0', tag: 'openiap-0.6.0' },
];

const ANDROID_SETUP_ERROR_RELEASES: readonly ReleaseMetadata[] = [
  { name: 'openiap-google', version: '4.4.2', tag: 'google-4.4.2' },
  {
    name: 'react-native-iap',
    version: '17.6.3',
    tag: 'react-native-iap-17.6.3',
  },
  { name: 'expo-iap', version: '6.7.4', tag: 'expo-iap-6.7.4' },
  {
    name: 'flutter_inapp_purchase',
    version: '11.7.2',
    tag: 'flutter-iap-11.7.2',
  },
  { name: 'godot-iap', version: '4.6.3', tag: 'godot-iap-4.6.3' },
  { name: 'kmp-iap', version: '4.5.3', tag: 'kmp-iap-4.5.3' },
  { name: 'OpenIap.Maui', version: '3.5.3', tag: 'maui-iap-3.5.3' },
];

const EXPO_PURCHASE_SETTLE_RELEASES: readonly ReleaseMetadata[] = [
  { name: 'expo-iap', version: '6.7.3', tag: 'expo-iap-6.7.3' },
];

const FLUTTER_SWIFT_PACKAGE_RELEASES: readonly ReleaseMetadata[] = [
  {
    name: 'flutter_inapp_purchase',
    version: '11.7.0',
    tag: 'flutter-iap-11.7.0',
  },
];

const VERIFY_PURCHASE_REVOKED_RELEASES: readonly ReleaseMetadata[] = [
  { name: '@hyodotdev/openiap', version: '0.5.0', tag: 'openiap-0.5.0' },
  { name: 'openiap-apple', version: '4.4.1', tag: '4.4.1' },
  {
    name: 'react-native-iap',
    version: '17.6.2',
    tag: 'react-native-iap-17.6.2',
  },
  { name: 'expo-iap', version: '6.7.2', tag: 'expo-iap-6.7.2' },
  {
    name: 'flutter_inapp_purchase',
    version: '11.7.1',
    tag: 'flutter-iap-11.7.1',
  },
  { name: 'godot-iap', version: '4.6.2', tag: 'godot-iap-4.6.2' },
  { name: 'kmp-iap', version: '4.5.2', tag: 'kmp-iap-4.5.2' },
  { name: 'OpenIap.Maui', version: '3.5.2', tag: 'maui-iap-3.5.2' },
];

const PURCHASE_REQUEST_SCOPE_RELEASES: readonly ReleaseMetadata[] = [
  { name: 'openiap-google', version: '4.4.1', tag: 'google-4.4.1' },
  {
    name: 'react-native-iap',
    version: '17.6.1',
    tag: 'react-native-iap-17.6.1',
  },
  { name: 'expo-iap', version: '6.7.1', tag: 'expo-iap-6.7.1' },
  { name: 'godot-iap', version: '4.6.1', tag: 'godot-iap-4.6.1' },
  { name: 'kmp-iap', version: '4.5.1', tag: 'kmp-iap-4.5.1' },
  { name: 'OpenIap.Maui', version: '3.5.1', tag: 'maui-iap-3.5.1' },
];

const PURCHASE_IN_FLIGHT_RELEASES: readonly ReleaseMetadata[] = [
  {
    name: '@hyodotdev/openiap-client-protocol',
    version: '1.7.0',
    tag: 'openiap-client-protocol-1.7.0',
  },
  { name: 'openiap-apple', version: '4.4.0', tag: '4.4.0' },
  { name: 'openiap-google', version: '4.4.0', tag: 'google-4.4.0' },
  {
    name: 'react-native-iap',
    version: '17.6.0',
    tag: 'react-native-iap-17.6.0',
  },
  { name: 'expo-iap', version: '6.7.0', tag: 'expo-iap-6.7.0' },
  {
    name: 'flutter_inapp_purchase',
    version: '11.6.0',
    tag: 'flutter-iap-11.6.0',
  },
  { name: 'godot-iap', version: '4.6.0', tag: 'godot-iap-4.6.0' },
  { name: 'kmp-iap', version: '4.5.0', tag: 'kmp-iap-4.5.0' },
  { name: 'OpenIap.Maui', version: '3.5.0', tag: 'maui-iap-3.5.0' },
];

const HORIZON_SANDBOX_LABEL_RELEASES: readonly ReleaseMetadata[] = [
  { name: '@hyodotdev/openiap', version: '0.4.0', tag: 'openiap-0.4.0' },
  {
    name: '@hyodotdev/openiap-client-protocol',
    version: '1.6.0',
    tag: 'openiap-client-protocol-1.6.0',
  },
  { name: 'openiap-apple', version: '4.3.0', tag: '4.3.0' },
  { name: 'openiap-google', version: '4.3.0', tag: 'google-4.3.0' },
  {
    name: 'react-native-iap',
    version: '17.5.0',
    tag: 'react-native-iap-17.5.0',
  },
  { name: 'expo-iap', version: '6.6.0', tag: 'expo-iap-6.6.0' },
  {
    name: 'flutter_inapp_purchase',
    version: '11.5.0',
    tag: 'flutter-iap-11.5.0',
  },
  { name: 'godot-iap', version: '4.5.0', tag: 'godot-iap-4.5.0' },
  { name: 'kmp-iap', version: '4.4.0', tag: 'kmp-iap-4.4.0' },
  { name: 'OpenIap.Maui', version: '3.4.0', tag: 'maui-iap-3.4.0' },
];

const PLAY_VERIFICATION_STATE_RELEASES: readonly ReleaseMetadata[] = [
  { name: '@hyodotdev/openiap', version: '0.3.1', tag: 'openiap-0.3.1' },
  { name: 'openiap-apple', version: '4.2.1', tag: '4.2.1' },
  { name: 'openiap-google', version: '4.2.1', tag: 'google-4.2.1' },
  {
    name: 'react-native-iap',
    version: '17.4.1',
    tag: 'react-native-iap-17.4.1',
  },
  { name: 'expo-iap', version: '6.5.1', tag: 'expo-iap-6.5.1' },
  {
    name: 'flutter_inapp_purchase',
    version: '11.4.1',
    tag: 'flutter-iap-11.4.1',
  },
  { name: 'godot-iap', version: '4.4.1', tag: 'godot-iap-4.4.1' },
  { name: 'kmp-iap', version: '4.3.1', tag: 'kmp-iap-4.3.1' },
  { name: 'OpenIap.Maui', version: '3.3.1', tag: 'maui-iap-3.3.1' },
];

const EXTERNAL_PURCHASE_LINK_RELEASES: readonly ReleaseMetadata[] = [
  {
    name: '@hyodotdev/openiap-client-protocol',
    version: '1.5.0',
    tag: 'openiap-client-protocol-1.5.0',
  },
  { name: 'openiap-apple', version: '4.2.0', tag: '4.2.0' },
  { name: 'openiap-google', version: '4.2.0', tag: 'google-4.2.0' },
  {
    name: 'react-native-iap',
    version: '17.4.0',
    tag: 'react-native-iap-17.4.0',
  },
  { name: 'expo-iap', version: '6.5.0', tag: 'expo-iap-6.5.0' },
  {
    name: 'flutter_inapp_purchase',
    version: '11.4.0',
    tag: 'flutter-iap-11.4.0',
  },
  { name: 'godot-iap', version: '4.4.0', tag: 'godot-iap-4.4.0' },
  { name: 'kmp-iap', version: '4.3.0', tag: 'kmp-iap-4.3.0' },
  { name: 'OpenIap.Maui', version: '3.3.0', tag: 'maui-iap-3.3.0' },
];

const ALTERNATIVE_BILLING_ONLY_RELEASES: readonly ReleaseMetadata[] = [
  {
    name: '@hyodotdev/openiap-client-protocol',
    version: '1.4.0',
    tag: 'openiap-client-protocol-1.4.0',
  },
  { name: 'openiap-apple', version: '4.1.0', tag: '4.1.0' },
  { name: 'openiap-google', version: '4.1.0', tag: 'google-4.1.0' },
  {
    name: 'react-native-iap',
    version: '17.3.6',
    tag: 'react-native-iap-17.3.6',
  },
  { name: 'expo-iap', version: '6.4.4', tag: 'expo-iap-6.4.4' },
  {
    name: 'flutter_inapp_purchase',
    version: '11.3.3',
    tag: 'flutter-iap-11.3.3',
  },
  { name: 'godot-iap', version: '4.3.4', tag: 'godot-iap-4.3.4' },
  { name: 'kmp-iap', version: '4.2.4', tag: 'kmp-iap-4.2.4' },
  { name: 'OpenIap.Maui', version: '3.2.4', tag: 'maui-iap-3.2.4' },
];

const REACT_NATIVE_STRICT_TYPES_RELEASES: readonly ReleaseMetadata[] = [
  {
    name: 'react-native-iap',
    version: '17.3.5',
    tag: 'react-native-iap-17.3.5',
  },
];

const REACT_NATIVE_EXPO_GO_RELEASES: readonly ReleaseMetadata[] = [
  {
    name: 'react-native-iap',
    version: '17.2.2',
    tag: 'react-native-iap-17.2.2',
  },
];

const PURCHASE_CONFIRMER_RELEASES: readonly ReleaseMetadata[] = [
  {
    name: '@hyodotdev/openiap-client-protocol',
    version: '1.3.0',
    tag: 'openiap-client-protocol-1.3.0',
  },
  { name: 'openiap-apple', version: '4.0.5', tag: '4.0.5' },
  { name: 'openiap-google', version: '4.0.6', tag: 'google-4.0.6' },
  {
    name: 'react-native-iap',
    version: '17.2.1',
    tag: 'react-native-iap-17.2.1',
  },
  { name: 'expo-iap', version: '6.3.0', tag: 'expo-iap-6.3.0' },
  {
    name: 'flutter_inapp_purchase',
    version: '11.2.0',
    tag: 'flutter-iap-11.2.0',
  },
  { name: 'godot-iap', version: '4.2.0', tag: 'godot-iap-4.2.0' },
  { name: 'kmp-iap', version: '4.2.0', tag: 'kmp-iap-4.2.0' },
  { name: 'OpenIap.Maui', version: '3.2.0', tag: 'maui-iap-3.2.0' },
];

const FRAMEWORK_PREPAID_RELEASES: readonly ReleaseMetadata[] = [
  {
    name: '@hyodotdev/openiap-client-protocol',
    version: '1.2.0',
    tag: 'openiap-client-protocol-1.2.0',
  },
  { name: 'openiap-apple', version: '4.0.4', tag: '4.0.4' },
  { name: 'openiap-google', version: '4.0.5', tag: 'google-4.0.5' },
  {
    name: 'react-native-iap',
    version: '17.2.0',
    tag: 'react-native-iap-17.2.0',
  },
  { name: 'expo-iap', version: '6.2.0', tag: 'expo-iap-6.2.0' },
  {
    name: 'flutter_inapp_purchase',
    version: '11.1.0',
    tag: 'flutter-iap-11.1.0',
  },
  { name: 'godot-iap', version: '4.1.0', tag: 'godot-iap-4.1.0' },
  { name: 'kmp-iap', version: '4.1.0', tag: 'kmp-iap-4.1.0' },
  { name: 'OpenIap.Maui', version: '3.1.0', tag: 'maui-iap-3.1.0' },
];

const PREPAID_PENDING_RELEASES: readonly ReleaseMetadata[] = [
  { name: 'openiap-google', version: '4.0.4', tag: 'google-4.0.4' },
];

const HORIZON_VERIFICATION_RELEASES: readonly ReleaseMetadata[] = [
  { name: 'kmp-iap', version: '4.0.4', tag: 'kmp-iap-4.0.4' },
  { name: 'OpenIap.Maui', version: '3.0.4', tag: 'maui-iap-3.0.4' },
];

const EXPO_REFRESH_RELEASES: readonly ReleaseMetadata[] = [
  { name: 'expo-iap', version: '6.1.1', tag: 'expo-iap-6.1.1' },
];

const PURCHASE_FLOW_RELEASES: readonly ReleaseMetadata[] = [
  {
    name: '@hyodotdev/openiap-client-protocol',
    version: '1.1.0',
    tag: 'openiap-client-protocol-1.1.0',
  },
  {
    name: 'react-native-iap',
    version: '17.1.0',
    tag: 'react-native-iap-17.1.0',
  },
  { name: 'expo-iap', version: '6.1.0', tag: 'expo-iap-6.1.0' },
];

const APP_OWNERSHIP_RECOVERY_RELEASES: readonly ReleaseMetadata[] = [
  {
    name: '@hyodotdev/openiap-client-protocol',
    version: '1.0.3',
    tag: 'openiap-client-protocol-1.0.3',
  },
  { name: 'openiap-apple', version: '4.0.3', tag: '4.0.3' },
  { name: 'openiap-google', version: '4.0.3', tag: 'google-4.0.3' },
  {
    name: 'react-native-iap',
    version: '17.0.3',
    tag: 'react-native-iap-17.0.3',
  },
  { name: 'expo-iap', version: '6.0.3', tag: 'expo-iap-6.0.3' },
  {
    name: 'flutter_inapp_purchase',
    version: '11.0.3',
    tag: 'flutter-iap-11.0.3',
  },
  { name: 'godot-iap', version: '4.0.3', tag: 'godot-iap-4.0.3' },
  { name: 'kmp-iap', version: '4.0.3', tag: 'kmp-iap-4.0.3' },
  { name: 'OpenIap.Maui', version: '3.0.3', tag: 'maui-iap-3.0.3' },
];

const PURCHASE_ACCURACY_RELEASES: readonly ReleaseMetadata[] = [
  {
    name: '@hyodotdev/openiap-client-protocol',
    version: '1.0.2',
    tag: 'openiap-client-protocol-1.0.2',
  },
  {
    name: '@hyodotdev/openiap-commerce-protocol',
    version: '0.3.2',
    tag: 'hyodotdev-openiap-commerce-protocol-0.3.2',
  },
  { name: '@hyodotdev/openiap', version: '0.2.1', tag: 'openiap-0.2.1' },
  { name: 'openiap-apple', version: '4.0.2', tag: '4.0.2' },
  { name: 'openiap-google', version: '4.0.2', tag: 'google-4.0.2' },
  {
    name: 'react-native-iap',
    version: '17.0.2',
    tag: 'react-native-iap-17.0.2',
  },
  { name: 'expo-iap', version: '6.0.2', tag: 'expo-iap-6.0.2' },
  {
    name: 'flutter_inapp_purchase',
    version: '11.0.2',
    tag: 'flutter-iap-11.0.2',
  },
  { name: 'godot-iap', version: '4.0.2', tag: 'godot-iap-4.0.2' },
  { name: 'kmp-iap', version: '4.0.2', tag: 'kmp-iap-4.0.2' },
  { name: 'OpenIap.Maui', version: '3.0.2', tag: 'maui-iap-3.0.2' },
];

const APP_OWNERSHIP_RELEASES: readonly ReleaseMetadata[] = [
  {
    name: '@hyodotdev/openiap-client-protocol',
    version: '1.0.1',
    tag: 'openiap-client-protocol-1.0.1',
  },
  { name: 'openiap-apple', version: '4.0.1', tag: '4.0.1' },
  { name: 'openiap-google', version: '4.0.1', tag: 'google-4.0.1' },
  {
    name: 'react-native-iap',
    version: '17.0.1',
    tag: 'react-native-iap-17.0.1',
  },
  { name: 'expo-iap', version: '6.0.1', tag: 'expo-iap-6.0.1' },
  {
    name: 'flutter_inapp_purchase',
    version: '11.0.1',
    tag: 'flutter-iap-11.0.1',
  },
  { name: 'godot-iap', version: '4.0.1', tag: 'godot-iap-4.0.1' },
  { name: 'kmp-iap', version: '4.0.1', tag: 'kmp-iap-4.0.1' },
  { name: 'OpenIap.Maui', version: '3.0.1', tag: 'maui-iap-3.0.1' },
];

const OPENIAP_TOOLING_CHANGES: readonly ReleaseChange[] = [
  {
    name: '@hyodotdev/openiap',
    version: '0.1.0',
    tag: 'openiap-0.1.0',
    description: (
      <>
        adds <code>init</code> briefs for app, experience, commerce, and data
        roles, plus <code>doctor</code> checks for local store, credential, and
        iOS scene configuration.
      </>
    ),
  },
  {
    name: '@hyodotdev/openiap-client-protocol',
    version: '0.1.0',
    tag: 'openiap-client-protocol-0.1.0',
    description:
      'defines the OpenIAP client API and provides generated types for TypeScript, Swift, Kotlin, Dart, GDScript, and C#.',
  },
  {
    name: '@hyodotdev/openiap-commerce-protocol',
    version: '0.1.0',
    tag: 'hyodotdev-openiap-commerce-protocol-0.1.0',
    description:
      'provides server operations, REST and GraphQL bindings, signed event contracts, and a portable conformance runner.',
  },
];

const FRAMEWORK_PLAY_FIX_RELEASES: readonly ReleaseMetadata[] = [
  {
    name: 'react-native-iap',
    version: '16.6.2',
    tag: 'react-native-iap-16.6.2',
  },
  { name: 'expo-iap', version: '5.6.3', tag: 'expo-iap-5.6.3' },
];

const GODOT_RESTORE_EXPORT_NOTE_ID = 'godot-restore-export-2026-10-08';

const USER_CHOICE_RETRY_RELEASES: readonly ReleaseMetadata[] = [
  { name: 'openiap-google', version: '3.6.3', tag: 'google-3.6.3' },
  {
    name: 'react-native-iap',
    version: '16.7.3',
    tag: 'react-native-iap-16.7.3',
  },
  { name: 'expo-iap', version: '5.8.3', tag: 'expo-iap-5.8.3' },
  {
    name: 'flutter_inapp_purchase',
    version: '10.7.3',
    tag: 'flutter-iap-10.7.3',
  },
  { name: 'godot-iap', version: '3.6.3', tag: 'godot-iap-3.6.3' },
  { name: 'maui-iap', version: '2.6.3', tag: 'maui-iap-2.6.3' },
];

const AMAZON_OFFER_FIX_RELEASES: readonly ReleaseMetadata[] = [
  { name: 'openiap-apple', version: '3.6.1', tag: '3.6.1' },
  { name: 'openiap-google', version: '3.6.2', tag: 'google-3.6.2' },
  {
    name: 'react-native-iap',
    version: '16.7.2',
    tag: 'react-native-iap-16.7.2',
  },
  { name: 'expo-iap', version: '5.8.2', tag: 'expo-iap-5.8.2' },
  {
    name: 'flutter_inapp_purchase',
    version: '10.7.2',
    tag: 'flutter-iap-10.7.2',
  },
  { name: 'godot-iap', version: '3.6.2', tag: 'godot-iap-3.6.2' },
  { name: 'kmp-iap', version: '3.6.2', tag: 'kmp-iap-3.6.2' },
  { name: 'maui-iap', version: '2.6.2', tag: 'maui-iap-2.6.2' },
  {
    name: '@hyodotdev/openiap-client-protocol',
    version: '0.1.1',
    tag: 'openiap-client-protocol-0.1.1',
  },
  {
    name: '@hyodotdev/openiap-commerce-protocol',
    version: '0.3.1',
    tag: 'hyodotdev-openiap-commerce-protocol-0.3.1',
  },
  { name: '@hyodotdev/openiap', version: '0.1.1', tag: 'openiap-0.1.1' },
];

const COMMUNITY_PROVIDER_RELEASES: readonly ReleaseMetadata[] = [
  {
    name: 'openiap-apple',
    version: PROVIDER_RELEASE_VERSIONS.apple,
    tag: '4.0.0',
  },
  {
    name: 'openiap-google',
    version: PROVIDER_RELEASE_VERSIONS.google,
    tag: 'google-4.0.0',
  },
  {
    name: 'react-native-iap',
    version: '17.0.0',
    tag: 'react-native-iap-17.0.0',
  },
  { name: 'expo-iap', version: '6.0.0', tag: 'expo-iap-6.0.0' },
  {
    name: 'flutter_inapp_purchase',
    version: '11.0.0',
    tag: 'flutter-iap-11.0.0',
  },
  { name: 'godot-iap', version: '4.0.0', tag: 'godot-iap-4.0.0' },
  { name: 'kmp-iap', version: '4.0.0', tag: 'kmp-iap-4.0.0' },
  { name: 'maui-iap', version: '3.0.0', tag: 'maui-iap-3.0.0' },
  {
    name: '@hyodotdev/openiap-client-protocol',
    version: '1.0.0',
    tag: 'openiap-client-protocol-1.0.0',
  },
  { name: '@hyodotdev/openiap', version: '0.2.0', tag: 'openiap-0.2.0' },
];

const MINIFIED_RELEASE_BUILD_RELEASES: readonly ReleaseMetadata[] = [
  { name: 'openiap-google', version: '3.6.1', tag: 'google-3.6.1' },
  {
    name: 'react-native-iap',
    version: '16.7.1',
    tag: 'react-native-iap-16.7.1',
  },
  { name: 'expo-iap', version: '5.8.1', tag: 'expo-iap-5.8.1' },
  {
    name: 'flutter_inapp_purchase',
    version: '10.7.1',
    tag: 'flutter-iap-10.7.1',
  },
  { name: 'godot-iap', version: '3.6.1', tag: 'godot-iap-3.6.1' },
  { name: 'kmp-iap', version: '3.6.1', tag: 'kmp-iap-3.6.1' },
  { name: 'maui-iap', version: '2.6.1', tag: 'maui-iap-2.6.1' },
];

const BUILD_TIME_STORE_RELEASES: readonly ReleaseMetadata[] = [
  { name: 'openiap-apple', version: '3.6.0', tag: '3.6.0' },
  { name: 'openiap-google', version: '3.6.0', tag: 'google-3.6.0' },
  {
    name: 'react-native-iap',
    version: '16.7.0',
    tag: 'react-native-iap-16.7.0',
  },
  { name: 'expo-iap', version: '5.8.0', tag: 'expo-iap-5.8.0' },
  {
    name: 'flutter_inapp_purchase',
    version: '10.7.0',
    tag: 'flutter-iap-10.7.0',
  },
  { name: 'godot-iap', version: '3.6.0', tag: 'godot-iap-3.6.0' },
  { name: 'kmp-iap', version: '3.6.0', tag: 'kmp-iap-3.6.0' },
  { name: 'maui-iap', version: '2.6.0', tag: 'maui-iap-2.6.0' },
];

const GODOT_EMBED_REPORT_RELEASES: readonly ReleaseMetadata[] = [
  { name: 'godot-iap', version: '3.5.2', tag: 'godot-iap-3.5.2' },
];

const GODOT_RUNTIME_EMBED_RELEASES: readonly ReleaseMetadata[] = [
  { name: 'godot-iap', version: '3.5.1', tag: 'godot-iap-3.5.1' },
];

const COMMERCE_RENAME_RELEASES: readonly ReleaseMetadata[] = [
  {
    name: '@hyodotdev/openiap-commerce-protocol',
    version: '0.3.0',
    tag: 'hyodotdev-openiap-commerce-protocol-0.3.0',
  },
];

const AMAZON_DIALOG_RELEASES: readonly ReleaseMetadata[] = [
  { name: 'openiap-google', version: '3.5.2', tag: 'google-3.5.2' },
  {
    name: 'react-native-iap',
    version: '16.6.1',
    tag: 'react-native-iap-16.6.1',
  },
  { name: 'expo-iap', version: '5.6.1', tag: 'expo-iap-5.6.1' },
  { name: 'expo-iap', version: '5.6.2', tag: 'expo-iap-5.6.2' },
];

const OPENIAP_TOOLING_RELEASES: readonly ReleaseMetadata[] = [
  { name: 'openiap-google', version: '3.5.1', tag: 'google-3.5.1' },
  {
    name: 'react-native-iap',
    version: '16.6.0',
    tag: 'react-native-iap-16.6.0',
  },
  { name: 'expo-iap', version: '5.6.0', tag: 'expo-iap-5.6.0' },
  {
    name: 'flutter_inapp_purchase',
    version: '10.6.1',
    tag: 'flutter-iap-10.6.1',
  },
  { name: 'kmp-iap', version: '3.5.1', tag: 'kmp-iap-3.5.1' },
];

const androidGradleCompatibilityReleases = [
  ['react-native-iap 16.5.1', 'react-native-iap-16.5.1'],
  ['expo-iap 5.5.1', 'expo-iap-5.5.1'],
] as const;

const androidIapOptOutReleases = [
  ['flutter_inapp_purchase 10.6.0', 'flutter-iap-10.6.0'],
] as const;

const purchaseLifecycleHorizonReleases = [
  ['OpenIAP Spec 3.4.0', 'docs-3.4.0'],
  ['openiap-apple 3.4.0', '3.4.0'],
  ['openiap-google 3.5.0', 'google-3.5.0'],
  ['react-native-iap 16.5.0', 'react-native-iap-16.5.0'],
  ['expo-iap 5.5.0', 'expo-iap-5.5.0'],
  ['flutter_inapp_purchase 10.5.0', 'flutter-iap-10.5.0'],
  ['godot-iap 3.5.0', 'godot-iap-3.5.0'],
  ['kmp-iap 3.5.0', 'kmp-iap-3.5.0'],
  ['OpenIap.Maui 2.5.0', 'maui-iap-2.5.0'],
] as const;

const storeKitToolchainReleases = [
  ['OpenIAP Spec 3.3.1', 'docs-3.3.1'],
  ['openiap-apple 3.3.1', '3.3.1'],
  ['react-native-iap 16.4.1', 'react-native-iap-16.4.1'],
  ['expo-iap 5.4.1', 'expo-iap-5.4.1'],
  ['flutter_inapp_purchase 10.4.1', 'flutter-iap-10.4.1'],
  ['godot-iap 3.4.1', 'godot-iap-3.4.1'],
  ['kmp-iap 3.4.1', 'kmp-iap-3.4.1'],
  ['OpenIap.Maui 2.4.1', 'maui-iap-2.4.1'],
] as const;

const unifiedOfferCodeReleases = [
  ['OpenIAP Spec 3.3.0', 'docs-3.3.0'],
  ['openiap-apple 3.3.0', '3.3.0'],
  ['openiap-google 3.4.0', 'google-3.4.0'],
  ['react-native-iap 16.4.0', 'react-native-iap-16.4.0'],
  ['expo-iap 5.4.0', 'expo-iap-5.4.0'],
  ['flutter_inapp_purchase 10.4.0', 'flutter-iap-10.4.0'],
  ['godot-iap 3.4.0', 'godot-iap-3.4.0'],
  ['kmp-iap 3.4.0', 'kmp-iap-3.4.0'],
  ['OpenIap.Maui 2.4.0', 'maui-iap-2.4.0'],
] as const;

const androidListenerIsolationReleases = [
  ['react-native-iap 16.3.3', 'react-native-iap-16.3.3'],
] as const;

const purchaseDiagnosticsReleases = [
  ['openiap-google 3.3.2', 'google-3.3.2'],
  ['react-native-iap 16.3.2', 'react-native-iap-16.3.2'],
  ['expo-iap 5.3.2', 'expo-iap-5.3.2'],
  ['flutter_inapp_purchase 10.3.2', 'flutter-iap-10.3.2'],
  ['godot-iap 3.3.4', 'godot-iap-3.3.4'],
  ['kmp-iap 3.3.2', 'kmp-iap-3.3.2'],
  ['OpenIap.Maui 2.3.2', 'maui-iap-2.3.2'],
] as const;

const storeApiModernizationReleases = [
  ['OpenIAP Spec 3.1.0', 'docs-3.1.0'],
  ['openiap-apple 3.1.0', '3.1.0'],
  ['openiap-google 3.2.0', 'google-3.2.0'],
  ['react-native-iap 16.2.0', 'react-native-iap-16.2.0'],
  ['expo-iap 5.2.0', 'expo-iap-5.2.0'],
  ['flutter_inapp_purchase 10.2.0', 'flutter-iap-10.2.0'],
  ['godot-iap 3.2.0', 'godot-iap-3.2.0'],
  ['kmp-iap 3.2.0', 'kmp-iap-3.2.0'],
  ['OpenIap.Maui 2.2.0', 'maui-iap-2.2.0'],
] as const;

const storeApiFollowupReleases = [
  ['OpenIAP Spec 3.1.1', 'docs-3.1.1'],
  ['openiap-apple 3.1.1', '3.1.1'],
  ['openiap-google 3.2.2', 'google-3.2.2'],
  ['react-native-iap 16.2.2', 'react-native-iap-16.2.2'],
  ['expo-iap 5.2.2', 'expo-iap-5.2.2'],
  ['flutter_inapp_purchase 10.2.2', 'flutter-iap-10.2.2'],
  ['godot-iap 3.2.1', 'godot-iap-3.2.1'],
  ['kmp-iap 3.2.1', 'kmp-iap-3.2.1'],
  ['OpenIap.Maui 2.2.1', 'maui-iap-2.2.1'],
] as const;

const subscriptionReplacementR8Releases = [
  ['openiap-google 3.2.3', 'google-3.2.3'],
  ['react-native-iap 16.2.4', 'react-native-iap-16.2.4'],
  ['expo-iap 5.2.4', 'expo-iap-5.2.4'],
  ['flutter_inapp_purchase 10.2.4', 'flutter-iap-10.2.4'],
  ['godot-iap 3.2.2', 'godot-iap-3.2.2'],
  ['kmp-iap 3.2.2', 'kmp-iap-3.2.2'],
  ['OpenIap.Maui 2.2.2', 'maui-iap-2.2.2'],
] as const;

const storeVerificationIntegrityReleases = [
  ['OpenIAP Spec 3.2.0', 'docs-3.2.0'],
  ['openiap-apple 3.2.0', '3.2.0'],
  ['openiap-google 3.3.0', 'google-3.3.0'],
  ['react-native-iap 16.3.0', 'react-native-iap-16.3.0'],
  ['expo-iap 5.3.0', 'expo-iap-5.3.0'],
  ['flutter_inapp_purchase 10.3.0', 'flutter-iap-10.3.0'],
  ['godot-iap 3.3.0', 'godot-iap-3.3.0'],
  ['kmp-iap 3.3.0', 'kmp-iap-3.3.0'],
  ['OpenIap.Maui 2.3.0', 'maui-iap-2.3.0'],
] as const;

const compatibilityConformanceReleases = {
  spec: { name: 'OpenIAP Spec', version: '3.2.1', tag: 'docs-3.2.1' },
  apple: { name: 'openiap-apple', version: '3.2.1', tag: '3.2.1' },
  google: {
    name: 'openiap-google',
    version: '3.3.1',
    tag: 'google-3.3.1',
  },
  reactNative: {
    name: 'react-native-iap',
    version: '16.3.1',
    tag: 'react-native-iap-16.3.1',
  },
  expo: { name: 'expo-iap', version: '5.3.1', tag: 'expo-iap-5.3.1' },
  flutter: {
    name: 'flutter_inapp_purchase',
    version: '10.3.1',
    tag: 'flutter-iap-10.3.1',
  },
  godot: { name: 'godot-iap', version: '3.3.1', tag: 'godot-iap-3.3.1' },
  kmp: { name: 'kmp-iap', version: '3.3.1', tag: 'kmp-iap-3.3.1' },
  maui: { name: 'OpenIap.Maui', version: '2.3.1', tag: 'maui-iap-2.3.1' },
  conformance: {
    name: 'openiap-conformance',
    version: '1.0.1',
    tag: 'openiap-conformance-1.0.1',
  },
} as const satisfies Record<string, ReleaseMetadata>;

const dependencyModernizationReleases = [
  ['openiap-google 3.1.0', 'google-3.1.0'],
  ['react-native-iap 16.1.0', 'react-native-iap-16.1.0'],
  ['expo-iap 5.1.0', 'expo-iap-5.1.0'],
  ['flutter_inapp_purchase 10.1.0', 'flutter-iap-10.1.0'],
  ['godot-iap 3.1.0', 'godot-iap-3.1.0'],
  ['kmp-iap 3.1.0', 'kmp-iap-3.1.0'],
  ['OpenIap.Maui 2.1.0', 'maui-iap-2.1.0'],
] as const;

const frameworkIosPatchReleases = [
  ['react-native-iap 16.0.1', 'react-native-iap-16.0.1'],
  ['godot-iap 3.0.1', 'godot-iap-3.0.1'],
  ['OpenIap.Maui 2.0.1', 'maui-iap-2.0.1'],
] as const;

const frameworkIosPatchAliases = [
  'react-native-iap-ios-listener-lifecycle-2026-08-01',
  'app-store-toolchain-compatibility-2026-08-02',
] as const;

const androidOfferCodeReleases = [
  ['OpenIAP Spec 2.4.2', 'docs-2.4.2'],
  ['openiap-apple 2.4.2', '2.4.2'],
  ['openiap-google 2.5.0', 'google-2.5.0'],
  ['react-native-iap 15.6.0', 'react-native-iap-15.6.0'],
  ['expo-iap 4.7.0', 'expo-iap-4.7.0'],
  ['flutter_inapp_purchase 9.6.0', 'flutter-iap-9.6.0'],
  ['godot-iap 2.6.0', 'godot-iap-2.6.0'],
  ['kmp-iap 2.7.0', 'kmp-iap-2.7.0'],
  ['OpenIap.Maui 1.4.0', 'maui-iap-1.4.0'],
] as const;

const fetchProductsAllFixReleases = [
  ['react-native-iap 15.5.4', 'react-native-iap-15.5.4'],
] as const;

const crossSdkAuditReleases = [
  ['react-native-iap 15.5.3', 'react-native-iap-15.5.3'],
  ['expo-iap 4.6.0', 'expo-iap-4.6.0'],
  ['godot-iap 2.5.2', 'godot-iap-2.5.2'],
  ['kmp-iap 2.6.0', 'kmp-iap-2.6.0'],
] as const;

const productClientPayloadReleases = [
  ['openiap-apple 2.4.1', '2.4.1'],
  ['openiap-google 2.4.1', 'google-2.4.1'],
  ['react-native-iap 15.5.2', 'react-native-iap-15.5.2'],
  ['expo-iap 4.5.2', 'expo-iap-4.5.2'],
  ['flutter_inapp_purchase 9.5.1', 'flutter-iap-9.5.1'],
  ['godot-iap 2.5.1', 'godot-iap-2.5.1'],
  ['kmp-iap 2.5.1', 'kmp-iap-2.5.1'],
  ['OpenIap.Maui 1.3.1', 'maui-iap-1.3.1'],
] as const;
const frameworkBuildCompatibilityReleases = [
  ['react-native-iap 15.5.1', 'react-native-iap-15.5.1'],
  ['expo-iap 4.5.1', 'expo-iap-4.5.1'],
] as const;

const localIapkitReleases = [
  ['openiap-apple 2.4.0', '2.4.0'],
  ['openiap-google 2.4.0', 'google-2.4.0'],
  ['react-native-iap 15.5.0', 'react-native-iap-15.5.0'],
  ['expo-iap 4.5.0', 'expo-iap-4.5.0'],
  ['flutter_inapp_purchase 9.5.0', 'flutter-iap-9.5.0'],
  ['godot-iap 2.5.0', 'godot-iap-2.5.0'],
  ['kmp-iap 2.5.0', 'kmp-iap-2.5.0'],
  ['OpenIap.Maui 1.3.0', 'maui-iap-1.3.0'],
] as const;

const purchaseSafetyReleases = [
  ['openiap-apple 2.3.0', '2.3.0'],
  ['openiap-google 2.3.1', 'google-2.3.1'],
  ['react-native-iap 15.4.1', 'react-native-iap-15.4.1'],
  ['expo-iap 4.4.1', 'expo-iap-4.4.1'],
  ['flutter_inapp_purchase 9.4.1', 'flutter-iap-9.4.1'],
  ['godot-iap 2.4.1', 'godot-iap-2.4.1'],
  ['kmp-iap 2.4.1', 'kmp-iap-2.4.1'],
  ['OpenIap.Maui 1.2.2', 'maui-iap-1.2.2'],
] as const;

const amazonUserDataTrainReleases = [
  ['OpenIAP Spec 3.0.1', 'docs-3.0.1'],
  ['openiap-apple 3.0.1', '3.0.1'],
  ['openiap-google 3.0.1', 'google-3.0.1'],
  ['react-native-iap 16.0.2', 'react-native-iap-16.0.2'],
  ['expo-iap 5.0.1', 'expo-iap-5.0.1'],
  ['flutter_inapp_purchase 10.0.1', 'flutter-iap-10.0.1'],
  ['godot-iap 3.0.2', 'godot-iap-3.0.2'],
  ['kmp-iap 3.0.1', 'kmp-iap-3.0.1'],
  ['OpenIap.Maui 2.0.2', 'maui-iap-2.0.2'],
] as const;

const googlePurchaseRecoveryReleases = [
  ['openiap-google 2.5.2', 'google-2.5.2'],
  ['react-native-iap 15.6.2', 'react-native-iap-15.6.2'],
  ['expo-iap 4.7.2', 'expo-iap-4.7.2'],
  ['flutter_inapp_purchase 9.6.2', 'flutter-iap-9.6.2'],
  ['godot-iap 2.6.2', 'godot-iap-2.6.2'],
  ['kmp-iap 2.7.2', 'kmp-iap-2.7.2'],
  ['OpenIap.Maui 1.4.2', 'maui-iap-1.4.2'],
] as const;

const iapkitSecurityTrainReleases = [
  ['OpenIAP Spec 2.4.4', 'docs-2.4.4'],
  ['openiap-apple 2.4.4', '2.4.4'],
  ['openiap-google 2.5.1', 'google-2.5.1'],
  ['react-native-iap 15.6.1', 'react-native-iap-15.6.1'],
  ['expo-iap 4.7.1', 'expo-iap-4.7.1'],
  ['flutter_inapp_purchase 9.6.1', 'flutter-iap-9.6.1'],
  ['godot-iap 2.6.1', 'godot-iap-2.6.1'],
  ['kmp-iap 2.7.1', 'kmp-iap-2.7.1'],
  ['OpenIap.Maui 1.4.1', 'maui-iap-1.4.1'],
] as const;

const majorApiRemovalReleases = [
  ['OpenIAP Spec 3.0.0', 'docs-3.0.0'],
  ['openiap-apple 3.0.0', '3.0.0'],
  ['openiap-google 3.0.0', 'google-3.0.0'],
  ['react-native-iap 16.0.0', 'react-native-iap-16.0.0'],
  ['expo-iap 5.0.0', 'expo-iap-5.0.0'],
  ['flutter_inapp_purchase 10.0.0', 'flutter-iap-10.0.0'],
  ['godot-iap 3.0.0', 'godot-iap-3.0.0'],
  ['kmp-iap 3.0.0', 'kmp-iap-3.0.0'],
  ['OpenIap.Maui 2.0.0', 'maui-iap-2.0.0'],
] as const;

const majorApiRemovalAliases = [
  'openiap-major-api-cleanup-2026-07-27',
] as const;

const iapkitSecurityTrainAliases = [
  'iapkit-webhook-asc-review-scoped-keys-2026-07-25',
  'iapkit-webhook-dedup-asc-review-automation-2026-07-23',
  'cross-sdk-payload-integrity-migrations-2026-07-25',
  'cross-sdk-payload-integrity-planned-2026-07-24',
  'legacy-migration-warnings-planned-2026-07-24',
  'flutter-purchase-payload-fix-planned-2026-07-24',
] as const;

function Releases() {
  useScrollToHash();

  function getReleaseLabel(release: ReleaseMetadata): string {
    return `${release.name} ${release.version}`;
  }

  const allNotes: Note[] = [
    {
      id: 'godot-4-8-2027-01-01',
      date: new Date('2027-01-01'),
      element: (
        <div key="godot-4-8-2027-01-01" style={noteCardStyle}>
          {GODOT_4_8_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="godot-4-8-2027-01-01" level="h4">
            January 1, 2027 - Godot 4.8 support
          </AnchorLink>
          <p>
            <strong>godot-iap 4.8.1</strong> no longer reports{' '}
            <code>
              Install the Android Gradle build template before exporting
            </code>{' '}
            on Godot 4.8, which installs that template itself during the export.
            The export succeeded despite the message. Godot 4.3 and later stay
            supported.
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <ul>
            <li>
              When you move a project to Godot 4.8, delete the Gradle build
              directory your Android export preset uses (
              <code>android/build</code> by default), or turn on{' '}
              <strong>Automatically Delete Build Directory</strong> in the
              editor settings. Godot 4.8 refuses to export with the template of
              an older version. Both discard your own changes to that template,
              so back them up first and apply them to the new one.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <ul style={{ marginBottom: 0 }}>
            {GODOT_4_8_RELEASES.map((release) => (
              <li key={release.tag}>
                <a
                  href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                >
                  {getReleaseLabel(release)}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ),
    },
    {
      id: 'web-platform-types-2026-12-31',
      date: new Date('2026-12-31'),
      element: (
        <div key="web-platform-types-2026-12-31" style={noteCardStyle}>
          {WEB_PLATFORM_TYPES_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="web-platform-types-2026-12-31" level="h4">
            December 31, 2026 - Hosted-checkout and Microsoft Store types
            (experimental)
          </AnchorLink>
          <p>
            The Client Protocol gains experimental types for two more ways to
            sell: hosted checkout with Stripe or Paddle (the <code>web</code>{' '}
            platform: a browser, Linux, or a desktop app you distribute
            yourself) and Microsoft Store add-ons (the <code>windows</code>{' '}
            platform). Two alpha packages sell that way:{' '}
            <code>@hyodotdev/openiap-web</code> and <code>openiap-win</code>. No
            store call in the native packages or framework libraries returns
            these types yet.
          </p>
          <ClientProtocolChange
            version="2.0.0"
            source={[
              'schema/type.graphql',
              'schema/type-web.graphql',
              'schema/type-windows.graphql',
            ]}
            diff={`  enum IapPlatform {
    IOS
    Android
+   Web
+   Windows
  }
  enum IapStore {
    Unknown
    Apple
    Google
    Horizon
    Amazon
+   Microsoft
+   Stripe
+   Paddle
  }
- union Product = ProductAndroid | ProductIOS
+ union Product = ProductAndroid | ProductIOS | ProductWeb | ProductWindows
- union ProductSubscription = ProductSubscriptionAndroid | ProductSubscriptionIOS
+ union ProductSubscription =
+   | ProductSubscriptionAndroid
+   | ProductSubscriptionIOS
+   | ProductSubscriptionWeb
+   | ProductSubscriptionWindows
- union Purchase = PurchaseAndroid | PurchaseIOS
+ union Purchase = PurchaseAndroid | PurchaseIOS | PurchaseWeb | PurchaseWindows
  type ActiveSubscription {
    ...
+   expirationDateWeb: Float
+   willRenewWeb: Boolean
+   pendingProductIdWeb: String
+   environmentWeb: String
+   expirationDateWindows: Float
  }`}
          >
            Additive, but source-breaking in Swift, Kotlin, and Dart, where an
            exhaustive match with no default stops compiling. So openiap-apple
            and openiap-google go to 5.0.0, while the framework libraries ship
            minors that pin them. The web types are{' '}
            <Link to="/docs/types/product#product-web">
              <code>ProductWeb</code>
            </Link>
            ,{' '}
            <Link to="/docs/types/subscription-product#subscription-product-web">
              <code>ProductSubscriptionWeb</code>
            </Link>
            , and{' '}
            <Link to="/docs/types/purchase#purchase-web">
              <code>PurchaseWeb</code>
            </Link>
            ; the Windows types are{' '}
            <Link to="/docs/types/product#product-windows">
              <code>ProductWindows</code>
            </Link>
            ,{' '}
            <Link to="/docs/types/subscription-product#subscription-product-windows">
              <code>ProductSubscriptionWindows</code>
            </Link>
            , and{' '}
            <Link to="/docs/types/purchase#purchase-windows">
              <code>PurchaseWindows</code>
            </Link>
            .
          </ClientProtocolChange>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Common changes</h5>
          <ul>
            <li>
              <code>StoreIds</code> gains <code>Microsoft</code>,{' '}
              <code>Stripe</code>, and <code>Paddle</code>, experimental entries
              in the{' '}
              <Link to="/docs/guides/store-providers#registry">
                store registry
              </Link>
              .
            </li>
            <li>
              A community provider or <code>openiapStore</code> can no longer
              use those ids or a platform name (<code>ios</code>,{' '}
              <code>android</code>, <code>windows</code>, <code>web</code>).
            </li>
            <li>
              <code>RequestVerifyPurchaseWithIapkitProps</code> gains{' '}
              <code>stripe</code>, <code>paddle</code>, and{' '}
              <code>microsoft</code>, the payloads IAPKit verifies{' '}
              <Link to="/docs/features/validation#hosted-checkout">
                hosted-checkout
              </Link>{' '}
              and{' '}
              <Link to="/docs/features/validation#microsoft-store">
                Microsoft Store
              </Link>{' '}
              purchases with, in alpha (
              <a href="https://kit.openiap.dev/docs/release-notes#week-2026-12-28">
                IAPKit release notes
              </a>
              ).
            </li>
            <li>
              On the Amazon Appstore, <code>verifyPurchaseWithProvider</code>{' '}
              refuses a request that also carries a <code>horizon</code>{' '}
              payload.
            </li>
            <li>
              The step-by-step iOS external purchase calls,{' '}
              <code>ErrorCode.DuplicatePurchase</code>, and the low-level
              purchase confirmation helpers are now{' '}
              <Link to="/docs/updates/migration#next-major">
                scheduled for removal
              </Link>{' '}
              in Client Protocol 3.0.0 instead of 2.0.0.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>New alpha packages</h5>
          <ul>
            <li>
              <strong>@hyodotdev/openiap-web 0.0.1</strong> (npm): the purchase
              client and checkout server for Stripe and Paddle, in{' '}
              <Link to="/docs/setup/platform/web">web and Linux apps</Link> and
              Windows apps you distribute yourself.
            </li>
            <li>
              <strong>openiap-win 0.0.1</strong> (crates.io): the Rust adapter
              for{' '}
              <Link to="/docs/setup/platform/windows">
                Microsoft Store add-ons
              </Link>
              .
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Protocols and native packages
          </h5>
          <ul>
            <li>
              <strong>@hyodotdev/openiap-commerce-protocol 0.4.0</strong>: adds
              alpha{' '}
              <Link to="/protocols/commerce/client#evidence">evidence</Link> for{' '}
              <code>stripe</code>, <code>paddle</code>, and{' '}
              <code>microsoft</code> to <code>verifyPurchase</code>, and for{' '}
              <code>stripe</code> and <code>paddle</code> to{' '}
              <code>bindPurchase</code>.
            </li>
            <li>
              <strong>openiap-google 5.0.0</strong>: moves the removal of the
              legacy Gradle store flags to 6.0.
            </li>
            <li>
              <strong>OpenIAP CLI 0.7.0</strong>:
              <ul>
                <li>
                  <code>openiap kit purchases list</code> and{' '}
                  <code>openiap kit issues list</code> can filter by the three
                  new stores.
                </li>
                <li>
                  <code>openiap doctor</code> reports an{' '}
                  <code>openiapStore</code> set to one of the ids above.
                </li>
              </ul>
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul>
            <li>
              <strong>All seven libraries</strong>:{' '}
              <code>confirmWithIapkit</code> refuses a Stripe, Paddle, or
              Microsoft Store purchase with <code>FeatureNotSupported</code>,
              and <code>verifyPurchaseWithProvider</code> refuses their
              payloads; use <code>@hyodotdev/openiap-web</code> or your server.
            </li>
            <li>
              <strong>
                react-native-iap 17.8.0, expo-iap 6.9.0, crosstive-iap 0.3.0,
                and flutter_inapp_purchase 11.9.0
              </strong>
              : <code>ErrorCodeUtils.fromPlatformCode</code> returns{' '}
              <code>Unknown</code> for a numeric code on <code>web</code> or{' '}
              <code>windows</code>. In Flutter, <code>transactionIdFor</code>{' '}
              also returns the transaction id of a <code>PurchaseWeb</code>.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <ul>
            <li>
              Swift, Kotlin, and Dart:{' '}
              <Link to="/docs/updates/migration#client-protocol-2">
                add the new cases
              </Link>{' '}
              to every exhaustive match, also after a Flutter or KMP minor
              upgrade.
            </li>
            <li>
              Kotlin: name the arguments of a positional{' '}
              <code>ActiveSubscription(...)</code> call, since the constructor
              gains the new fields.
            </li>
            <li>
              TypeScript: give <code>product.platform</code> values{' '}
              <code>&apos;web&apos;</code> and <code>&apos;windows&apos;</code>{' '}
              their own branch where code treats every non-iOS product as
              Android.
            </li>
            <li>
              Community store providers:{' '}
              <Link to="/docs/updates/migration#client-protocol-2-providers">
                rebuild against core 5.0.0 and Client Protocol 2.0.0
              </Link>{' '}
              before an app takes these versions, framework minors included; a
              provider built for core 4.x is refused.
            </li>
            <li>
              To sell this way, start with{' '}
              <Link to="/docs/setup/platform/web">Web and Linux Setup</Link> or{' '}
              <Link to="/docs/setup/platform/windows">Windows Setup</Link>.
              Stripe and Paddle checkout run in sandbox only.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <div
            style={{
              border: '1px solid var(--border-color)',
              borderRadius: '0.5rem',
              padding: '1rem',
            }}
          >
            <ul style={{ marginBottom: 0, paddingLeft: '1.25rem' }}>
              {WEB_PLATFORM_TYPES_RELEASES.map((release) => (
                <li key={release.tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                  >
                    {getReleaseLabel(release)}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },
    {
      id: 'crosstive-0-3-2026-12-31',
      date: new Date('2026-12-31'),
      element: (
        <div key="crosstive-0-3-2026-12-31" style={noteCardStyle}>
          {CROSSTIVE_0_3_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="crosstive-0-3-2026-12-31" level="h4">
            December 31, 2026 - Crosstive 0.3 support
          </AnchorLink>
          <p>
            <code>crosstive-iap</code> now installs in Crosstive 0.3 apps, where
            npm refused it with <code>ERESOLVE</code>. Its API is unchanged.
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <ul>
            <li>
              <strong>crosstive-iap 0.2.0</strong> requires Crosstive 0.3. On
              Crosstive 0.2.1 or a later 0.2 release, stay on{' '}
              <code>crosstive-iap@0.1.1</code>.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <ul style={{ marginBottom: 0 }}>
            {CROSSTIVE_0_3_RELEASES.map((release) => (
              <li key={release.tag}>
                <a
                  href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                >
                  {getReleaseLabel(release)}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ),
    },
    {
      id: 'horizon-default-offer-2026-12-30',
      date: new Date('2026-12-30'),
      element: (
        <div key="horizon-default-offer-2026-12-30" style={noteCardStyle}>
          {HORIZON_DEFAULT_OFFER_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="horizon-default-offer-2026-12-30" level="h4">
            December 30, 2026 - Default subscription offer on Meta Horizon, and
            purchase fixes
          </AnchorLink>
          <p>
            On Meta Horizon, a subscription request without{' '}
            <code>subscriptionOffers</code> now sells the first offer, as Google
            Play does. It used to fail with <code>sku-offer-mismatch</code> when
            the subscription had more than one offer.
          </p>
          <p>
            Check any Quest screen that lets the user pick a plan: a monthly and
            a yearly plan can share one SKU, and a request that names neither
            now opens the checkout for the first.{' '}
            <Link to="/docs/setup/store/horizon#subscription-offers">
              Horizon subscription offers
            </Link>{' '}
            shows how to name one.
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Common changes</h5>
          <p>
            In every framework library, a store delivery repeated from an
            earlier purchase no longer answers a newer purchase request.
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Protocols and native packages
          </h5>
          <ul>
            <li>
              <strong>openiap-google 4.5.4</strong>
              <ul>
                <li>
                  On Meta Horizon, requesting a product the user already owns
                  returns that purchase at once. It used to wait five minutes
                  and refuse every other purchase meanwhile.
                </li>
                <li>
                  On Meta Horizon, a second billing client in one process
                  connects instead of crashing the app when it reads purchases.
                </li>
                <li>
                  <code>OpenIapStore</code> reports a purchase that still awaits
                  payment as <code>Info</code> with &quot;Purchase
                  pending&quot;, not as a success. It reports the success once
                  the payment completes.
                </li>
                <li>
                  <code>getAvailableItems</code> with <code>All</code> returns
                  subscriptions as well as one-time products, on Play and
                  Horizon.
                </li>
                <li>
                  Subscription periods that mix units, such as{' '}
                  <code>P12W6D</code>, are read correctly, and{' '}
                  <code>OpenIapStore.products</code> keeps{' '}
                  <code>productStatusAndroid</code>.
                </li>
              </ul>
            </li>
            <li>
              <strong>openiap-apple 4.5.4</strong>
              <ul>
                <li>
                  A subscriber in billing grace stays active when StoreKit
                  cannot read the subscription status.
                </li>
                <li>
                  <code>OpenIapStore</code> no longer lists refunded or replaced
                  subscriptions as active.
                </li>
                <li>
                  A promoted product is kept for a retry after a network
                  failure, and a failed App Transaction read is reported as a{' '}
                  <code>PurchaseError</code>.
                </li>
                <li>
                  An offer the user cannot use now fails with{' '}
                  <code>sku-offer-mismatch</code>, and an app without the needed
                  entitlement with <code>developer-error</code>.
                </li>
              </ul>
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul>
            <li>
              <strong>
                react-native-iap 17.7.6, expo-iap 6.8.6 and crosstive-iap 0.1.1
              </strong>
              <ul>
                <li>
                  A payload cache without <code>removeItem</code> no longer
                  keeps a payload IAPKit has deleted.
                </li>
                <li>
                  On Vega OS, react-native-iap and expo-iap export the same
                  error helpers as on the other platforms.
                </li>
                <li>
                  On Vega OS, react-native-iap listeners keep working after{' '}
                  <code>endConnection</code> and a new{' '}
                  <code>initConnection</code>, and a cancelled purchase no
                  longer reports other products the user owns.
                </li>
              </ul>
            </li>
            <li>
              <strong>kmp-iap 4.6.5</strong>: on iOS,{' '}
              <code>getReceiptDataIOS</code> throws when StoreKit fails instead
              of returning <code>null</code>.
            </li>
            <li>
              <strong>OpenIap.Maui 3.6.5</strong>: an unexpected IAPKit answer
              throws <code>KitApiError</code>.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <ul style={{ marginBottom: 0 }}>
            {HORIZON_DEFAULT_OFFER_RELEASES.map((release) => (
              <li key={release.tag}>
                <a
                  href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                >
                  {getReleaseLabel(release)}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ),
    },
    {
      id: 'crosstive-iap-2026-12-29',
      date: new Date('2026-12-29'),
      element: (
        <div key="crosstive-iap-2026-12-29" style={noteCardStyle}>
          {CROSSTIVE_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="crosstive-iap-2026-12-29" level="h4">
            December 29, 2026 - In-app purchases for Crosstive apps
          </AnchorLink>
          <p>
            Apps built with Crosstive can now use OpenIAP through{' '}
            <code>crosstive-iap</code>. It has the types, error codes,{' '}
            <code>useIAP</code> hook and functions of react-native-iap and
            expo-iap, for the App Store, Google Play, Meta Horizon, and Amazon
            Appstore on Fire OS and Vega OS.{' '}
            <Link to="/docs/setup/framework/crosstive">Crosstive Setup</Link>{' '}
            shows how to start and lists the differences.
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Other packages</h5>
          <ul>
            <li>
              <strong>react-native-iap 17.7.5 and expo-iap 6.8.5</strong>: a
              consumable you finished in <code>onPurchaseSuccess</code> no
              longer stays in <code>availablePurchases</code>. Return the
              promise of your work from the callback, and <code>useIAP</code>{' '}
              refreshes owned purchases again once it is done, except a list the
              callback read itself. On Vega OS, IAPKit verification now rejects
              a request with both an <code>amazon</code> and a{' '}
              <code>horizon</code> payload.
            </li>
            <li>
              <strong>expo-iap 6.8.5</strong>:{' '}
              <Link to="/docs/events/ios/promoted-product-listener-ios">
                <code>promotedProductListenerIOS</code>
              </Link>{' '}
              reports the product of each tap. Two quick taps could report the
              newer product twice.
            </li>
            <li>
              <strong>@hyodotdev/openiap 0.6.2</strong>:{' '}
              <code>openiap doctor</code> and <code>openiap kit setup</code>{' '}
              recognize Crosstive apps.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <ul>
            {CROSSTIVE_RELEASES.map((release) => (
              <li key={release.tag}>
                <a
                  href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                >
                  {getReleaseLabel(release)}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ),
    },
    {
      id: 'android-all-products-2026-12-28',
      date: new Date('2026-12-28'),
      element: (
        <div key="android-all-products-2026-12-28" style={noteCardStyle}>
          {ANDROID_ALL_PRODUCTS_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="android-all-products-2026-12-28" level="h4">
            December 28, 2026 - Fetching all products on Android
          </AnchorLink>
          <p>
            React Native apps on Android can load products and subscriptions in
            one call again, and checking for a billing program Google Play does
            not offer your app no longer fails.
          </p>
          <ul>
            <li>
              <strong>react-native-iap 17.7.4</strong>:{' '}
              <Link to="/docs/apis/fetch-products">
                <code>fetchProducts</code>
              </Link>{' '}
              with <code>type: 'all'</code> returns every product on Android
              instead of an empty list (
              <a href="https://github.com/hyodotdev/openiap/issues/686">#686</a>
              ).
            </li>
            <li>
              <strong>openiap-google 4.5.3</strong>:{' '}
              <Link to="/docs/apis/android/is-billing-program-available-android">
                <code>isBillingProgramAvailableAndroid</code>
              </Link>{' '}
              returns <code>isAvailable: false</code> when your app is not
              enrolled or the user's country is not eligible, instead of failing
              with <code>billing-unavailable</code>.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <ul style={{ marginBottom: 0 }}>
            {ANDROID_ALL_PRODUCTS_RELEASES.map((release) => (
              <li key={release.tag}>
                <a
                  href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                >
                  {getReleaseLabel(release)}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ),
    },
    {
      id: 'lower-android-requirements-2026-12-27',
      date: new Date('2026-12-27'),
      element: (
        <div key="lower-android-requirements-2026-12-27" style={noteCardStyle}>
          {LOWER_ANDROID_REQUIREMENT_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="lower-android-requirements-2026-12-27" level="h4">
            December 27, 2026 - Lower Android build requirements
          </AnchorLink>
          <p>
            Native Android, React Native, Expo and Godot apps now build with{' '}
            <code>compileSdk 35</code> and Android Gradle Plugin 8.6.0, down
            from 36 and 8.9.1. iOS apps can read a purchase even when the store
            no longer returns its product.
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Protocols and native packages
          </h5>
          <ul>
            <li>
              <strong>openiap-apple 4.5.3</strong>
              <ul>
                <li>
                  <code>currentEntitlementIOS</code>,{' '}
                  <code>latestTransactionIOS</code>,{' '}
                  <code>isTransactionVerifiedIOS</code>,{' '}
                  <code>getTransactionJwsIOS</code> and{' '}
                  <code>beginRefundRequestIOS</code> no longer need the product
                  to load, so they work for products you stopped selling.
                </li>
                <li>
                  <code>getTransactionJwsIOS</code> returns <code>null</code>{' '}
                  when there is no transaction, as documented, instead of{' '}
                  <code>sku-not-found</code>.
                </li>
                <li>
                  On macOS 15.2 and later, the purchase sheet opens in the
                  active window.
                </li>
              </ul>
            </li>
            <li>
              <strong>openiap-google 4.5.2</strong>
              <ul>
                <li>
                  No longer brings in <code>androidx.core</code> 1.18.0, which
                  set the higher build requirements.
                </li>
                <li>
                  <code>showInAppMessages</code> fails with the code Google Play
                  returned, such as <code>feature-not-supported</code>, instead
                  of <code>purchase-error</code>.
                </li>
                <li>
                  Closes the old billing connection when Google Play drops it.
                </li>
              </ul>
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul>
            <li>
              <strong>react-native-iap 17.7.3</strong>: React Native 0.80 needs
              no build changes, and 0.79 needs only{' '}
              <Link to="/docs/setup/framework/react-native#android-setup">
                Kotlin 2.1.20
              </Link>
              .
            </li>
            <li>
              <strong>expo-iap 6.8.3</strong>: the iOS pod declares its real
              minimum, iOS 15.0. Every supported Expo SDK already targets 15.1
              or later.
            </li>
            <li>
              <strong>godot-iap 4.7.3</strong>: the stock Android templates of
              Godot 4.5 and later export without being upgraded.
            </li>
            <li>
              <strong>
                flutter_inapp_purchase 11.8.3, kmp-iap 4.6.3 and OpenIap.Maui
                3.6.3
              </strong>
              : include the fixes from both native packages.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <ul>
            {LOWER_ANDROID_REQUIREMENT_RELEASES.map((release) => (
              <li key={release.tag}>
                <a
                  href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                >
                  {getReleaseLabel(release)}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ),
    },
    {
      id: 'ios-product-load-errors-2026-12-26',
      date: new Date('2026-12-26'),
      element: (
        <div key="ios-product-load-errors-2026-12-26" style={noteCardStyle}>
          {IOS_PRODUCT_LOAD_ERROR_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="ios-product-load-errors-2026-12-26" level="h4">
            December 26, 2026 - A failed iOS product load is no longer a
            purchase error
          </AnchorLink>
          <p>
            When <code>fetchProducts</code> fails on iOS, the call throws, but
            the same error no longer reaches <code>purchaseErrorListener</code>{' '}
            or <code>onPurchaseError</code>, so an app that loads products at
            launch does not show a payment error to someone who never tried to
            buy. The one exception is <code>init-connection</code>: when the
            store connection cannot be opened, the listener still gets that
            error too.
          </p>
          <ul>
            <li>
              <strong>openiap-apple 4.5.2</strong>: <code>OpenIapStore</code>{' '}
              still records the failure in <code>status.lastError</code>, but
              leaves <code>currentPurchaseError</code> alone.
            </li>
            <li>
              The framework libraries below include this fix. In React Native
              and Expo, <code>useIAP</code> still reports a failed load through{' '}
              <code>onError</code>. In Godot, it still arrives through{' '}
              <code>products_fetched</code>.
            </li>
            <li>
              <strong>Check your app</strong> if it watches only{' '}
              <code>purchaseErrorListener</code> for failed product loads on
              iOS: handle the error from{' '}
              <Link to="/docs/apis/fetch-products">
                <code>fetchProducts</code>
              </Link>{' '}
              instead.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <ul>
            {IOS_PRODUCT_LOAD_ERROR_RELEASES.map((release) => (
              <li key={release.tag}>
                <a
                  href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                >
                  {getReleaseLabel(release)}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ),
    },
    {
      id: 'purchase-reliability-2026-12-22',
      date: new Date('2026-12-22'),
      element: (
        <div key="purchase-reliability-2026-12-22" style={noteCardStyle}>
          {PURCHASE_RELIABILITY_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="purchase-reliability-2026-12-22" level="h4">
            December 22, 2026 - Keep access during iOS billing grace, and
            purchase fixes on every store
          </AnchorLink>
          <p>
            An iOS subscriber whose renewal payment failed keeps access until
            the billing grace period ends. This release also fixes purchase
            requests that never finished, lost events and dropped fields.
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Protocols and native packages
          </h5>
          <ul>
            <li>
              <strong>openiap-apple 4.5.1</strong>
              <ul>
                <li>
                  <code>getActiveSubscriptions</code>,{' '}
                  <code>hasActiveSubscriptions</code> and{' '}
                  <code>getAvailablePurchases</code> with{' '}
                  <code>onlyIncludeActiveItemsIOS: true</code> count a
                  subscription in billing grace as active.
                </li>
                <li>
                  Purchase updates keep arriving when two{' '}
                  <code>initConnection</code> calls overlap.
                </li>
                <li>
                  <code>openExternalPurchaseLink</code> refuses an invalid URL
                  or an unsupported token type before it shows Apple&apos;s
                  disclosure sheet, not after.
                </li>
                <li>
                  Buying a promoted product clears it from{' '}
                  <code>getPromotedProductIOS</code>, and a subscriber in Family
                  Sharing gets the renewal info of their own subscription.
                </li>
                <li>The package ships Apple&apos;s privacy manifest.</li>
              </ul>
            </li>
            <li>
              <strong>openiap-google 4.5.1</strong>
              <ul>
                <li>
                  A purchase request ends when the user picks developer billing,
                  so the next request is no longer refused as in progress.
                </li>
                <li>
                  <code>obfuscatedProfileId</code> is sent on subscription
                  upgrades and downgrades too.
                </li>
                <li>
                  A deferred plan change on Play completes the purchase request
                  instead of leaving it in progress.
                </li>
                <li>
                  <code>OpenIapStore</code> can consume a purchase it has
                  already acknowledged.
                </li>
                <li>
                  Amazon delivers a purchase that completes after its request
                  timed out or was cancelled by the app, and{' '}
                  <code>getActiveSubscriptions</code> accepts a term SKU. When
                  Amazon returns no user ID,{' '}
                  <code>verifyPurchaseWithProvider</code> fails with{' '}
                  <code>purchase-verification-failed</code> instead of{' '}
                  <code>developer-error</code>.
                </li>
                <li>
                  Horizon reports the recurring price instead of the free trial
                  price, an empty verification response fails with an error
                  instead of a crash, and a cancelled connection no longer
                  blocks the next one.
                </li>
              </ul>
            </li>
            <li>
              <strong>Client Protocol 1.8.1</strong>: corrects when the{' '}
              <code>WITHOUT_PRORATION</code> and <code>DEFERRED</code>{' '}
              replacement modes take effect and charge.
            </li>
            <li>
              <strong>Commerce Protocol 0.3.5</strong>: the conformance runner
              accepts error messages that vary between identical calls.
            </li>
            <li>
              <strong>OpenIAP CLI 0.6.1</strong>: <code>openiap doctor</code>{' '}
              reads <code>eas.json</code> as JSON5, the way EAS does.{' '}
              <code>openiap kit login</code> works when this computer&apos;s
              clock is wrong, and marking a product <code>Removed</code> with{' '}
              <code>products create</code> or <code>products update</code> now
              needs <code>--yes</code>, because the next push deletes it from
              the store.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul>
            <li>
              <strong>react-native-iap 17.7.1 and expo-iap 6.8.1</strong>: the
              Vega entry loads and sends subscription term SKUs, and{' '}
              <code>useIAP</code> keeps the newest product result. On Vega, a
              listener that throws no longer stops the others. On Android, a
              JavaScript reload closes the store connection it replaces. The
              IAPKit client works on React Native below 0.80.
            </li>
            <li>
              <strong>
                react-native-iap 17.7.1, expo-iap 6.8.1, flutter_inapp_purchase
                11.8.1, kmp-iap 4.6.1 and OpenIap.Maui 3.6.1
              </strong>
              : a tap on a promoted App Store product is kept until the app adds
              its promoted product listener, and is delivered once. A listener
              added after that reads the product with{' '}
              <code>getPromotedProductIOS</code>.
            </li>
            <li>
              <strong>expo-iap 6.8.1</strong>: repeated taps on a promoted App
              Store product all reach the listener. A product StoreKit cannot
              load sends no event, where the listener used to get an incomplete
              one. On Onside, product requests can overlap, an unknown product
              ID no longer fails the whole request, and errors carry OpenIAP
              codes such as <code>user-cancelled</code>. Invalid Android
              purchase arguments reject with <code>developer-error</code>, and
              the config plugin keeps the app&apos;s own Vega dependency
              versions.
            </li>
            <li>
              <strong>flutter_inapp_purchase 11.8.1</strong>: the request
              builder sends subscription offer tokens, Horizon verification
              fields work from iOS and macOS, and a purchase that arrives while{' '}
              <code>purchaseUpdatedListenerWithOptions</code> is being set up is
              no longer missed. <code>endConnection</code> also closes a
              connection the store client reopened by itself.
            </li>
            <li>
              <strong>godot-iap 4.7.1</strong>: failed billing program calls on
              Android emit an error, a purchase flow whose{' '}
              <code>is_consumable</code> callback fails reports a failed status,
              and the iOS framework includes the privacy manifest.
            </li>
            <li>
              <strong>kmp-iap 4.6.1</strong>: iOS returns the{' '}
              <code>externalPurchaseToken</code> from the external purchase
              notice, and delivers transactions that arrive while{' '}
              <code>initConnection</code> runs.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <ul>
            {PURCHASE_RELIABILITY_RELEASES.map((release) => (
              <li key={release.tag}>
                <a
                  href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                >
                  {getReleaseLabel(release)}
                </a>
              </li>
            ))}
          </ul>
          <p>
            Hosted IAPKit changes are in the{' '}
            <a href="https://kit.openiap.dev/docs/release-notes#week-2026-12-21">
              IAPKit release notes
            </a>
            .
          </p>
        </div>
      ),
    },
    {
      id: 'can-make-payments-ios-2026-12-19',
      date: new Date('2026-12-19'),
      element: (
        <div key="can-make-payments-ios-2026-12-19" style={noteCardStyle}>
          {CAN_MAKE_PAYMENTS_IOS_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="can-make-payments-ios-2026-12-19" level="h4">
            December 19, 2026 - Check whether iOS purchases are blocked before
            showing a buy button
          </AnchorLink>
          <p>
            <Link to="/docs/apis/ios/can-make-payments-ios">
              <code>canMakePaymentsIOS</code>
            </Link>{' '}
            tells the app whether Screen Time or MDM blocks purchases on this
            device, so it can hide or disable a purchase button instead of
            failing after the tap (
            <a href="https://github.com/hyodotdev/openiap/issues/670">#670</a>
            ). It needs no connection and reads the current value on every call.
          </p>
          <ClientProtocolChange
            version="1.8.0"
            source="schema/api-ios.graphql"
            diff={`  extend type Query {
    ...
+   canMakePaymentsIOS: Boolean!
  }`}
          >
            Additive: an iOS-only read with no arguments.
          </ClientProtocolChange>
          <ul>
            <li>
              Fixes the Kotlin types exported at <code>/kotlin</code>, which did
              not compile: each enum lacked the semicolon after its last entry.
            </li>
            <li>
              Moves the SDL to <code>schema/</code>, generated types to{' '}
              <code>generated/</code> and the purchase-flow vectors to{' '}
              <code>vectors/</code> inside the npm package; export names and{' '}
              <code>dist/</code> are unchanged.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Protocols and native packages
          </h5>
          <ul>
            <li>
              <strong>openiap-apple 4.5.0</strong>:{' '}
              <code>canMakePaymentsIOS()</code> returns{' '}
              <code>AppStore.canMakePayments</code>. A custom{' '}
              <code>OpenIapModuleProtocol</code> provider throws{' '}
              <code>feature-not-supported</code> until it implements the method.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul>
            <li>
              <strong>
                react-native-iap 17.7.0, expo-iap 6.8.0, flutter_inapp_purchase
                11.8.0, godot-iap 4.7.0, kmp-iap 4.6.0 and OpenIap.Maui 3.6.0
              </strong>
              : expose the read as <code>canMakePaymentsIOS</code> (
              <code>can_make_payments_ios</code> in Godot,{' '}
              <code>CanMakePaymentsIOSAsync</code> in MAUI). On Android it
              checks nothing: <code>expo-iap</code> throws and the others return{' '}
              <code>false</code>.
            </li>
            <li>
              <strong>kmp-iap 4.6.0</strong>: <code>canMakePayments()</code> is
              deprecated in favour of <code>canMakePaymentsIOS()</code> and
              keeps working until kmp-iap 5.0.0.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <ul>
            <li>Rebuild the native app after upgrading.</li>
            <li>
              Remove any local patch that adds the Kotlin enum semicolons, and
              update code that reads Client Protocol files under{' '}
              <code>src/</code> by path.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <ul>
            {CAN_MAKE_PAYMENTS_IOS_RELEASES.map((release) => (
              <li key={release.tag}>
                <a
                  href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                >
                  {getReleaseLabel(release)}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ),
    },
    {
      id: 'iapkit-catalog-file-2026-12-16',
      date: new Date('2026-12-16'),
      element: (
        <div key="iapkit-catalog-file-2026-12-16" style={noteCardStyle}>
          {IAPKIT_CATALOG_FILE_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="iapkit-catalog-file-2026-12-16" level="h4">
            December 16, 2026 - Create every in-app product from one file
          </AnchorLink>
          <p>
            Describe your products to an AI chat, save the file it writes, and
            one command creates them on the App Store and Google Play through
            IAPKit, with prices, listings in each language and the App Review
            screenshot. Each product is listed once with the stores it sells on,
            and the command previews every change before it makes any.
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Tools</h5>
          <ul>
            <li>
              <strong>OpenIAP CLI 0.6.0</strong>:{' '}
              <code>openiap kit catalog prompt</code> prints the prompt to paste
              into an AI chat.
            </li>
            <li>
              <code>openiap kit catalog apply</code> previews what it would
              create or update, with prices and every problem in the file.
            </li>
            <li>
              With <code>--yes</code> it uploads the screenshot, saves the
              products, pushes each store and waits for the result.
            </li>
            <li>
              <code>openiap kit catalog pull</code> prints the current catalog
              as a file to start from.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <ul>
            <li>
              Products on iOS are priced in USD, because IAPKit sets App Store
              prices from a USD price point. Google Play converts any currency.
            </li>
            <li>
              Fields left out of the file keep their stored values, and the
              catalog never removes a product.
            </li>
            <li>
              A product&apos;s optional <code>baseLocale</code> sets the
              language of its title and description, such as <code>ko-KR</code>,
              when the product is created.
            </li>
            <li>
              By default a push sends only the file&apos;s products and deletes
              nothing.
            </li>
            <li>
              <code>--push-pending</code> also sends the waiting rows it names,
              such as <code>delete:IOS:pro.yearly</code>, so a deletion always
              has to be named.
            </li>
            <li>
              <code>catalog pull</code> also prints each product&apos;s store
              status, including App Store review states such as{' '}
              <code>WAITING_FOR_REVIEW</code>.
            </li>
          </ul>
          <p>
            Claude and ChatGPT connections can do the same from a chat with the
            new <code>iapkit_apply_catalog</code> tool, except uploading the App
            Review screenshot, which takes the CLI or the dashboard; see the{' '}
            <a href="https://kit.openiap.dev/docs/products#manage-the-catalog-as-one-file">
              catalog guide
            </a>{' '}
            and the{' '}
            <a href="https://kit.openiap.dev/docs/release-notes#week-2026-12-14">
              IAPKit weekly history
            </a>
            .
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <div
            style={{
              border: '1px solid var(--border-color)',
              borderRadius: '0.5rem',
              padding: '1rem',
            }}
          >
            <ul style={{ marginBottom: 0, paddingLeft: '1.25rem' }}>
              {IAPKIT_CATALOG_FILE_RELEASES.map((release) => (
                <li key={release.tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                  >
                    {getReleaseLabel(release)}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },
    {
      id: 'iapkit-entitlements-cli-2026-12-16',
      date: new Date('2026-12-16'),
      element: (
        <div key="iapkit-entitlements-cli-2026-12-16" style={noteCardStyle}>
          {IAPKIT_ENTITLEMENTS_CLI_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="iapkit-entitlements-cli-2026-12-16" level="h4">
            December 16, 2026 - Entitlements, promotional grants and offerings
            in the CLI
          </AnchorLink>
          <p>
            OpenIAP CLI 0.5.1 adds <code>openiap kit entitlements</code> to name
            access, such as <code>pro</code>, and list the subscription products
            that unlock it; <code>openiap kit grants</code> to give one user an
            entitlement until a chosen date without a purchase; and{' '}
            <code>openiap kit offerings</code> to save the package lists apps
            read from <code>GET /v1/offerings</code>.{' '}
            <code>openiap kit subscriptions entitlements</code> now reports the
            entitlements a user holds and their active grants.
          </p>
          <CodeBlock language="bash">{`npx --yes @hyodotdev/openiap kit entitlements set --project PROJECT_ID \\
  --identifier pro --product-ids '["pro.monthly","pro.yearly"]' --json
npx --yes @hyodotdev/openiap kit grants create --project PROJECT_ID \\
  --user-id user-42 --entitlement pro --expires-at 1798761600000 --json`}</CodeBlock>
          <p>
            The commands need the matching IAPKit server update. See the{' '}
            <a href="https://kit.openiap.dev/docs/api#entitlements-and-grants">
              IAPKit API reference
            </a>{' '}
            for limits and the{' '}
            <a href="https://kit.openiap.dev/docs/release-notes#week-2026-12-14">
              IAPKit weekly history
            </a>{' '}
            for the server changes.
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <ul>
            {IAPKIT_ENTITLEMENTS_CLI_RELEASES.map((release) => (
              <li key={release.tag}>
                <a
                  href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                >
                  {getReleaseLabel(release)}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ),
    },
    {
      id: 'android-setup-error-2026-12-15',
      date: new Date('2026-12-15'),
      element: (
        <div key="android-setup-error-2026-12-15" style={noteCardStyle}>
          {ANDROID_SETUP_ERROR_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="android-setup-error-2026-12-15" level="h4">
            December 15, 2026 - Android initConnection reports why Play Billing
            setup failed
          </AnchorLink>
          <p>
            When Play Billing or Horizon setup fails,{' '}
            <code>initConnection</code> now rejects with the error for the
            store&apos;s response code, such as <code>billing-unavailable</code>{' '}
            on a device without a Google account, instead of a generic{' '}
            <code>init-connection</code> or <code>false</code> (
            <a href="https://github.com/hyodotdev/openiap/issues/665">#665</a>
            ).
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Native packages</h5>
          <ul>
            <li>
              <strong>openiap-google 4.4.2</strong>: <code>initConnection</code>{' '}
              throws the mapped <code>OpenIapError</code> when setup finishes
              with a failure code, and <code>OpenIapStore.isConnected</code>{' '}
              turns <code>false</code>. It now waits for Play&apos;s setup
              answer even when Play Billing&apos;s automatic reconnection
              reports a new client ready, which had made{' '}
              <code>initConnection</code> succeed on a device without billing.{' '}
              <code>DEVELOPER_ERROR</code> still returns <code>false</code>,
              since a thrown <code>developer-error</code> means a refused
              rebuild.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul>
            <li>
              <strong>
                react-native-iap 17.6.3, expo-iap 6.7.4, flutter_inapp_purchase
                11.7.2 and kmp-iap 4.5.3
              </strong>
              : <code>initConnection</code> rejects with that code and the
              library reports itself disconnected.
            </li>
            <li>
              <strong>OpenIap.Maui 3.5.3</strong>:{' '}
              <code>InitConnectionAsync</code> fails with that code.
            </li>
            <li>
              <strong>react-native-iap 17.6.3 and expo-iap 6.7.4</strong>,
              Amazon Vega builds included: <code>purchaseErrorListener</code>{' '}
              and <code>useIAP</code>&apos;s <code>onPurchaseError</code>{' '}
              receive a real <code>Error</code> with every event field, so error
              reporters such as Sentry accept it (
              <a href="https://github.com/hyodotdev/openiap/issues/667">#667</a>
              ).
            </li>
            <li>
              <strong>expo-iap 6.7.4</strong>: <code>useIAP</code>&apos;s{' '}
              <code>reconnect</code> registers the purchase listeners before it
              connects, and when connection attempts overlap the newest one
              decides <code>connected</code> and the listeners, so an older
              failure no longer removes a listener a newer attempt relies on.
            </li>
            <li>
              <strong>kmp-iap 4.5.3</strong>: <code>purchaseErrorListener</code>{' '}
              keeps every field of the native error. On iOS it had dropped{' '}
              <code>productIds</code>, <code>productType</code>,{' '}
              <code>isEmptyProductList</code> and <code>responseCode</code>; on
              Android a failed store verification dropped{' '}
              <code>subResponseCodeAndroid</code>.
            </li>
            <li>
              <strong>godot-iap 4.6.3</strong>: <code>init_connection</code>{' '}
              still returns <code>false</code>; the code reaches{' '}
              <code>purchase_error</code> with <code>method</code> set to{' '}
              <code>initConnection</code>.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <ul>
            <li>
              Native Kotlin, kmp-iap and OpenIap.Maui callers that checked for{' '}
              <code>false</code> catch the error instead. Treat{' '}
              <code>billing-unavailable</code> as a device without billing, not
              a store outage.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <ul>
            {ANDROID_SETUP_ERROR_RELEASES.map((release) => (
              <li key={release.tag}>
                <a
                  href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                >
                  {getReleaseLabel(release)}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ),
    },
    {
      id: 'expo-purchase-settle-2026-12-10',
      date: new Date('2026-12-10'),
      element: (
        <div key="expo-purchase-settle-2026-12-10" style={noteCardStyle}>
          {EXPO_PURCHASE_SETTLE_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="expo-purchase-settle-2026-12-10" level="h4">
            December 10, 2026 - Expo Android release builds no longer close when
            a purchase is cancelled
          </AnchorLink>
          <p>
            On Android, expo-iap 6.7.0 to 6.7.2 rejected a failed{' '}
            <code>requestPurchase</code> promise twice, which closed release
            builds on Expo SDK 56 and earlier, or SDK 57 with expo-modules-core
            before 57.0.10, when the user dismissed the purchase sheet or
            another purchase error arrived. Debug builds only logged it.
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul>
            <li>
              <strong>expo-iap 6.7.3</strong>: each purchase promise settles
              once: <code>requestPurchase</code> rejects with the OpenIAP error
              code of the first failure that reaches it, such as{' '}
              <code>user-cancelled</code>, and{' '}
              <code>purchaseErrorListener</code> still fires.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <ul>
            <li>
              Upgrade and rebuild the Android app; no code changes. Drop any
              local patch to <code>PromiseUtils.kt</code> that widened its{' '}
              <code>catch</code>.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <ul>
            {EXPO_PURCHASE_SETTLE_RELEASES.map((release) => (
              <li key={release.tag}>
                <a
                  href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                >
                  {getReleaseLabel(release)}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ),
    },
    {
      id: 'verify-purchase-revoked-2026-12-01',
      date: new Date('2026-12-01'),
      element: (
        <div key="verify-purchase-revoked-2026-12-01" style={noteCardStyle}>
          {VERIFY_PURCHASE_REVOKED_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="verify-purchase-revoked-2026-12-01" level="h4">
            December 1, 2026 - iOS verifyPurchase rejects refunded and expired
            transactions
          </AnchorLink>
          <p>
            On iOS, <code>verifyPurchase</code> returned{' '}
            <code>isValid: true</code> for any transaction StoreKit had signed,
            so a refunded purchase or a lapsed subscription still unlocked
            content. It now returns <code>false</code> for a revoked
            transaction, for a subscription the user upgraded to another tier,
            and for a subscription past its expiry unless it is in billing
            grace. Android already worked this way.
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Protocols and native packages
          </h5>
          <ul>
            <li>
              <strong>openiap-apple 4.4.1</strong>: <code>verifyPurchase</code>{' '}
              reads the transaction&apos;s revocation, upgrade and expiry, and
              asks StoreKit for billing grace only once a subscription has
              expired, throwing if StoreKit can&apos;t answer rather than
              reporting a lapse. The transaction, its JWS and the receipt are
              still returned.
            </li>
            <li>
              <strong>OpenIAP CLI 0.5.0</strong>:{' '}
              <code>openiap kit members invite</code> accepts the{' '}
              <code>viewer</code> role, and{' '}
              <code>openiap kit members role</code> changes a member&apos;s role
              among <code>admin</code>, <code>member</code> (shown as Editor)
              and <code>viewer</code>.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul>
            <li>
              <strong>
                react-native-iap 17.6.2, expo-iap 6.7.2, flutter_inapp_purchase
                11.7.1, godot-iap 4.6.2, kmp-iap 4.5.2 and OpenIap.Maui 3.5.2
              </strong>
              : use openiap-apple 4.4.1, so iOS <code>verifyPurchase</code> gets
              the same result.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <ul>
            <li>
              Rebuild the iOS app. A user who was refunded or whose subscription
              lapsed now sees <code>isValid: false</code> where they saw{' '}
              <code>true</code>.
            </li>
            <li>
              On Android, <code>verifyPurchase</code> with Google or Horizon
              options calls the store&apos;s server API from the device with a
              server credential. Use it only for local testing; production apps
              verify on their own server or with{' '}
              <Link to="/docs/features/validation#verify-purchase-with-provider">
                verifyPurchaseWithProvider
              </Link>
              .
            </li>
          </ul>
          <p>
            Hosted IAPKit adds a read-only Viewer role for organizations and
            gets security fixes for product sync, webhooks and its replay guard;
            see the{' '}
            <a href="https://kit.openiap.dev/docs/release-notes#week-2026-11-30">
              IAPKit weekly history
            </a>
            .
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <div
            style={{
              border: '1px solid var(--border-color)',
              borderRadius: '0.5rem',
              padding: '1rem',
            }}
          >
            <ul style={{ marginBottom: 0, paddingLeft: '1.25rem' }}>
              {VERIFY_PURCHASE_REVOKED_RELEASES.map((release) => (
                <li key={release.tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                  >
                    {getReleaseLabel(release)}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },
    {
      id: 'flutter-swift-package-only-2026-11-29',
      date: new Date('2026-11-29'),
      element: (
        <div key="flutter-swift-package-only-2026-11-29" style={noteCardStyle}>
          {FLUTTER_SWIFT_PACKAGE_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="flutter-swift-package-only-2026-11-29" level="h4">
            November 29, 2026 - Flutter installs on Apple as a Swift package
            only
          </AnchorLink>
          <p>
            CocoaPods Trunk is read-only from December 2, 2026, so OpenIAP for
            Apple ships through Swift Package Manager and{' '}
            <code>pod &apos;openiap&apos;</code> on Trunk stops at 4.4.0.{' '}
            <code>flutter_inapp_purchase</code> drops its CocoaPods fallback,
            which breaks iOS and macOS builds of apps on Flutter older than
            3.44, with Swift Package Manager turned off, or embedded as a
            Flutter module.
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul>
            <li>
              <strong>flutter_inapp_purchase 11.7.0</strong>: iOS and macOS
              builds need Flutter 3.44 or newer with Swift Package Manager on,
              its default. With it off, <code>pod install</code> stops with a
              message naming the fix instead of installing the 4.4.0 pod next to
              newer Dart code. On Android it uses openiap-google 4.4.1 (see{' '}
              <a href="#purchase-request-scope-2026-11-29">
                the purchase in flight fix
              </a>
              ).
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <ul>
            <li>
              Flutter: upgrade to Flutter 3.44 or newer, remove{' '}
              <code>enable-swift-package-manager: false</code> from{' '}
              <code>pubspec.yaml</code>, and run{' '}
              <code>flutter config --enable-swift-package-manager</code> if you
              turned it off globally. To stay on CocoaPods, pin{' '}
              <code>flutter_inapp_purchase</code> to 11.6.0. See{' '}
              <Link to="/docs/setup/framework/flutter#ios-macos-dependency-manager">
                Flutter setup
              </Link>
              .
            </li>
            <li>
              Add-to-app: Flutter still builds modules and{' '}
              <code>flutter build ios-framework</code> with CocoaPods. Integrate
              a Flutter app built with <code>flutter build swift-package</code>,
              or stay on 11.6.0.
            </li>
            <li>
              Native iOS apps on CocoaPods: add OpenIAP with Swift Package
              Manager to get versions after 4.4.0.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <ul>
            {FLUTTER_SWIFT_PACKAGE_RELEASES.map((release) => (
              <li key={release.tag}>
                <a
                  href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                >
                  {getReleaseLabel(release)}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ),
    },
    {
      id: 'purchase-request-scope-2026-11-29',
      date: new Date('2026-11-29'),
      element: (
        <div key="purchase-request-scope-2026-11-29" style={noteCardStyle}>
          {PURCHASE_REQUEST_SCOPE_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="purchase-request-scope-2026-11-29" level="h4">
            November 29, 2026 - A purchase in flight on Android keeps its state
          </AnchorLink>
          <p>
            A second <code>requestPurchase</code> sent while a purchase was in
            flight on Android could report its own validation error, such as a
            missing offer token, which listeners read as the first
            purchase&apos;s failure. It is now refused with{' '}
            <code>PurchaseInProgress</code> before it is validated.
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Protocols and native packages
          </h5>
          <ul>
            <li>
              <strong>openiap-google 4.4.1</strong>
              <ul>
                <li>
                  Google Play, Meta Horizon, and Amazon check for a purchase in
                  flight first, so a request refused for that reason reports
                  only <code>PurchaseInProgress</code>.
                </li>
                <li>
                  <code>OpenIapStore</code> keeps the purchasing flag and the
                  product id of its next error when a purchase update or error
                  names another product, such as an earlier pending purchase
                  completing in the background.
                </li>
              </ul>
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul>
            <li>
              <strong>
                react-native-iap 17.6.1, expo-iap 6.7.1, godot-iap 4.6.1,
                kmp-iap 4.5.1 and OpenIap.Maui 3.5.1
              </strong>
              : use openiap-google 4.4.1. On Android, a second request refused
              while a purchase is in flight no longer makes the SDK forget the
              first one, and Expo no longer rejects the first purchase&apos;s
              promise. flutter_inapp_purchase gets the same in{' '}
              <a href="#flutter-swift-package-only-2026-11-29">11.7.0</a>.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <div
            style={{
              border: '1px solid var(--border-color)',
              borderRadius: '0.5rem',
              padding: '1rem',
            }}
          >
            <ul style={{ marginBottom: 0, paddingLeft: '1.25rem' }}>
              {PURCHASE_REQUEST_SCOPE_RELEASES.map((release) => (
                <li key={release.tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                  >
                    {getReleaseLabel(release)}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },
    {
      id: 'purchase-in-flight-2026-11-27',
      date: new Date('2026-11-27'),
      element: (
        <div key="purchase-in-flight-2026-11-27" style={noteCardStyle}>
          {PURCHASE_IN_FLIGHT_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="purchase-in-flight-2026-11-27" level="h4">
            November 27, 2026 - A refused double tap reports PurchaseInProgress
          </AnchorLink>
          <p>
            Tapping Buy twice on Android refused the second request with{' '}
            <code>developer-error</code>, and every SDK then forgot the user had
            asked for the first: a rejected verification of it read as a
            redelivery. The refusal now has its own code,{' '}
            <code>PurchaseInProgress</code>.
          </p>
          <ClientProtocolChange
            version="1.7.0"
            source="error.graphql"
            diff={`  enum ErrorCode {
    ...
-   DuplicatePurchase
+   DuplicatePurchase @deprecated(reason: "No store reports it. Scheduled for removal in client protocol 2.0.0.")
+   PurchaseInProgress
  }`}
          >
            Additive: an exhaustive <code>switch</code> or <code>when</code>{' '}
            over <Link to="/docs/errors">error codes</Link> with no default
            needs a case for <code>PurchaseInProgress</code>.
          </ClientProtocolChange>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Protocols and native packages
          </h5>
          <ul>
            <li>
              <strong>openiap-google 4.4.0</strong>
              <ul>
                <li>
                  Google Play, Meta Horizon, and Amazon refuse a second{' '}
                  <code>requestPurchase</code> with{' '}
                  <code>PurchaseInProgress</code>, on purchase error listeners
                  and on the call.
                </li>
                <li>
                  <code>OpenIapStore</code> refuses a second request itself with{' '}
                  <code>PurchaseInProgress</code>, keeps the first
                  purchase&apos;s purchasing flag, and records no error for the
                  refusal.
                </li>
                <li>
                  A prepaid plan Play completes with no cached product and no
                  matching request, such as one paid after an app restart, maps
                  as a subscription by Play&apos;s subscription list.
                </li>
              </ul>
            </li>
            <li>
              <strong>openiap-apple 4.4.0</strong>: carries the new code;
              StoreKit does not refuse a second request, so iOS never reports
              it.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul>
            <li>
              <strong>
                react-native-iap 17.6.0, expo-iap 6.7.0, flutter_inapp_purchase
                11.6.0, godot-iap 4.6.0, kmp-iap 4.5.0, and OpenIap.Maui 3.5.0
              </strong>
              : the purchase flow still treats the purchase in flight as the
              user&apos;s own after a <code>PurchaseInProgress</code> error.
              Each ships openiap-apple and openiap-google 4.4.0.
            </li>
            <li>
              <strong>react-native-iap 17.6.0 and expo-iap 6.7.0</strong>:{' '}
              <code>isDuplicatePurchaseError</code> and{' '}
              <code>DUPLICATE_PURCHASE_CODE</code> are deprecated.
            </li>
            <li>
              <strong>expo-iap 6.7.0</strong>: on Android, a refused double tap
              rejects only its own promise and never settles the promise of the
              purchase still in flight.
            </li>
            <li>
              <strong>expo-iap 6.7.0</strong>: validated on Expo SDK 58 and
              React Native 0.88, which the example now runs. See{' '}
              <Link to="/docs/setup/framework/expo">Expo setup</Link>.
            </li>
            <li>
              <strong>flutter_inapp_purchase 11.6.0 and kmp-iap 4.5.0</strong>:
              the Android error-code utilities read{' '}
              <code>E_PURCHASE_IN_PROGRESS</code> as{' '}
              <code>PurchaseInProgress</code>. Flutter writes it back with the{' '}
              <code>E_</code> prefix and KMP without it.
            </li>
            <li>
              <strong>godot-iap 4.6.0</strong>: the example changes a Google
              Play premium plan in place and adds an Alternative Billing panel.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <ul>
            <li>
              If you matched <code>developer-error</code> to spot a double tap,
              match <code>purchase-in-progress</code>.
            </li>
            <li>
              On Amazon, openiap-google&apos;s <code>requestPurchase</code> now
              throws the refusal instead of returning no purchases, as it does
              on Google Play. expo-iap, flutter_inapp_purchase, kmp-iap, and
              OpenIap.Maui pass that on; react-native-iap and godot-iap report
              it on the purchase error listener only.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <div
            style={{
              border: '1px solid var(--border-color)',
              borderRadius: '0.5rem',
              padding: '1rem',
            }}
          >
            <ul style={{ marginBottom: 0, paddingLeft: '1.25rem' }}>
              {PURCHASE_IN_FLIGHT_RELEASES.map((release) => (
                <li key={release.tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                  >
                    {getReleaseLabel(release)}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },
    {
      id: 'horizon-sandbox-label-2026-11-26',
      date: new Date('2026-11-26'),
      element: (
        <div key="horizon-sandbox-label-2026-11-26" style={noteCardStyle}>
          {HORIZON_SANDBOX_LABEL_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="horizon-sandbox-label-2026-11-26" level="h4">
            November 26, 2026 - Meta Horizon debug-build purchases show as
            Sandbox in IAPKit
          </AnchorLink>
          <p>
            IAPKit shows a Meta Horizon purchase verified from a debuggable
            Android build as Sandbox instead of Not reported. Meta reports no
            environment, so the SDK sends the label; see the{' '}
            <a href="https://kit.openiap.dev/docs/verification/horizon#sandbox-purchases">
              Horizon verification guide
            </a>
            .
          </p>
          <ClientProtocolChange
            version="1.6.0"
            source="type.graphql"
            diff={`  input RequestVerifyPurchaseWithIapkitHorizonProps {
    sku: String!
    userId: String
+   sandbox: Boolean
  }`}
          >
            Additive and optional: it is{' '}
            <Link to="/docs/types/verify-purchase-with-provider-props#request-verify-purchase-with-iapkit-horizon-props">
              the app&apos;s own label, not a store verdict
            </Link>
            .
          </ClientProtocolChange>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Protocols and native packages
          </h5>
          <ul>
            <li>
              <strong>openiap-google 4.3.0</strong>: on Meta Horizon,{' '}
              <code>verifyPurchaseWithProvider</code> sets{' '}
              <code>horizon.sandbox</code> from the app&apos;s debuggable flag
              unless the caller passes <code>true</code> or <code>false</code>.
            </li>
            <li>
              <strong>openiap-apple 4.3.0</strong>: forwards an explicit{' '}
              <code>horizon.sandbox</code> to IAPKit and sets no default.
            </li>
            <li>
              <strong>OpenIAP CLI 0.4.0</strong>:{' '}
              <code>openiap kit purchases verify horizon</code> accepts{' '}
              <code>--sandbox</code>.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul>
            <li>
              <strong>
                react-native-iap 17.5.0, expo-iap 6.6.0, flutter_inapp_purchase
                11.5.0, godot-iap 4.5.0, kmp-iap 4.4.0, and OpenIap.Maui 3.4.0
              </strong>
              : on Android, each accepts <code>horizon.sandbox</code> and gets
              the debuggable-build default from openiap-google 4.3.0.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <ul>
            <li>
              Rebuild the native Android app; a debuggable build&apos;s
              verification then returns{' '}
              <code>environment: &apos;Sandbox&apos;</code>.
            </li>
            <li>
              The label follows the last verify that set it: a release
              build&apos;s <code>false</code> clears an earlier Sandbox, and an
              older SDK that sends nothing leaves it unchanged.
            </li>
          </ul>
          <p>
            Hosted IAPKit accepts and records the flag; see the{' '}
            <a href="https://kit.openiap.dev/docs/release-notes#week-2026-11-23">
              IAPKit weekly history
            </a>
            .
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <div
            style={{
              border: '1px solid var(--border-color)',
              borderRadius: '0.5rem',
              padding: '1rem',
            }}
          >
            <ul style={{ marginBottom: 0, paddingLeft: '1.25rem' }}>
              {HORIZON_SANDBOX_LABEL_RELEASES.map((release) => (
                <li key={release.tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                  >
                    {getReleaseLabel(release)}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },
    {
      id: 'iapkit-connectors-2026-11-26',
      date: new Date('2026-11-26'),
      element: (
        <div key="iapkit-connectors-2026-11-26" style={noteCardStyle}>
          <AnchorLink id="iapkit-connectors-2026-11-26" level="h4">
            November 26, 2026 - Connect Claude and ChatGPT to IAPKit
          </AnchorLink>
          <p>
            Claude and ChatGPT connect to an IAPKit project at{' '}
            <code>https://kit.openiap.dev/mcp</code>. Sign in with GitHub, pick
            a project and approve; no key is copied. A connection reads
            products, subscribers, purchases and revenue, and owners and admins
            can also let it make changes. Then ask about the project in a chat.
          </p>
          <p>
            Follow the{' '}
            <a href="https://kit.openiap.dev/docs/ai-assistants#connect-claude-or-chatgpt">
              step-by-step guide with screenshots
            </a>{' '}
            to set it up, and see the{' '}
            <a href="https://kit.openiap.dev/docs/release-notes#week-2026-11-23">
              IAPKit weekly history
            </a>{' '}
            for the server changes. No package update is needed.
          </p>
        </div>
      ),
    },
    {
      id: 'play-verification-state-2026-11-17',
      date: new Date('2026-11-17'),
      element: (
        <div key="play-verification-state-2026-11-17" style={noteCardStyle}>
          {PLAY_VERIFICATION_STATE_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="play-verification-state-2026-11-17" level="h4">
            November 17, 2026 - Google Play verification reads the purchase
            state
          </AnchorLink>
          <p>
            <code>verifyPurchase</code> with Google Play no longer reports a
            cancelled, pending, or expired purchase as valid. Apps that grant
            access on <code>isValid</code> from this call should update.
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Protocols and native packages
          </h5>
          <ul>
            <li>
              <strong>openiap-google 4.2.1</strong>
              <ul>
                <li>
                  <code>verifyPurchase</code> sets <code>isValid</code> from
                  Play&apos;s purchase state and subscription expiry. Before,
                  any successful Play response read as valid.
                </li>
                <li>
                  The result fills <code>productId</code>,{' '}
                  <code>productType</code>, <code>purchaseDate</code>,{' '}
                  <code>receiptId</code> (the order ID),{' '}
                  <code>renewalDate</code>, <code>cancelDate</code>, and{' '}
                  <code>testTransaction</code> from the Play record, and{' '}
                  <code>cancelReason</code> carries Play&apos;s numeric code as
                  text. They were empty before.
                </li>
                <li>
                  Verification requests fail with <code>network-error</code>{' '}
                  after 15 seconds without a connection or 30 seconds without a
                  response, instead of waiting forever.
                </li>
                <li>
                  On Amazon Appstore, <code>requestPurchase</code> fails with{' '}
                  <code>feature-not-supported</code> for a one-time{' '}
                  <code>offerToken</code>, <code>developerBillingOption</code>,
                  or <code>originalExternalTransactionId</code>, instead of
                  buying at the regular price.
                </li>
                <li>
                  <code>deepLinkToSubscriptions</code> throws{' '}
                  <code>unknown</code> when Google Play or Amazon Appstore
                  cannot open the page; Amazon reported success before.
                </li>
                <li>
                  On Meta Horizon, <code>verifyPurchase</code> without{' '}
                  <code>horizon</code> options throws{' '}
                  <code>developer-error</code> instead of asking Google Play to
                  verify a Quest purchase.
                </li>
              </ul>
            </li>
            <li>
              <strong>openiap-apple 4.2.1</strong>
              <ul>
                <li>
                  <code>getActiveSubscriptions([])</code> and{' '}
                  <code>hasActiveSubscriptions([])</code> check every
                  subscription, as on Android. Before, an empty list matched
                  none.
                </li>
                <li>
                  The Objective-C <code>requestSubscriptionWithSku</code> bridge
                  fails with <code>developer-error</code> when{' '}
                  <code>offer</code> or <code>promotionalOfferJWS</code> is
                  incomplete, instead of buying at full price.
                </li>
                <li>
                  The Objective-C <code>requestPurchaseWithSku</code> bridge
                  sends <code>type: &quot;subs&quot;</code> as a subscription
                  request instead of a one-time purchase request.
                </li>
                <li>
                  On iOS 15 to 16.3, creating the module off the main thread no
                  longer waits for the main thread, which could deadlock at
                  startup.
                </li>
              </ul>
            </li>
            <li>
              <strong>OpenIAP CLI 0.3.1</strong>: <code>openiap kit login</code>{' '}
              opens only an <code>http</code> or <code>https</code> address in
              the browser. <code>openiap kit setup</code> accepts{' '}
              <code>--framework maui</code>, and every setup example finishes
              the transaction after the grant and returns a{' '}
              <code>coverage</code> sentence that links the lifecycle guide.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul>
            <li>
              <strong>react-native-iap 17.4.1</strong>: warnings that linked to
              the retired <code>react-native-iap.hyo.dev</code> site link to{' '}
              <code>openiap.dev</code>.
            </li>
            <li>
              <strong>expo-iap 6.5.1</strong>
              <ul>
                <li>
                  Android errors raised by the store carry{' '}
                  <code>debugMessage</code> and{' '}
                  <code>subResponseCodeAndroid</code> on every operation.
                </li>
                <li>
                  Billing-program, in-app-message, deep-link, and restore
                  failures reject with <code>PurchaseError</code>. A failed iOS
                  restore or <code>getStorefront</code> no longer carries raw{' '}
                  <code>OPENIAP_ERROR_JSON</code> text.
                </li>
                <li>
                  The config plugin fails prebuild on an unexpected error,
                  instead of printing a warning and skipping its setup.
                </li>
                <li>
                  <code>verifyAppOwnership</code> on web returns{' '}
                  <code>unknown</code> with reason <code>unsupported</code>{' '}
                  instead of throwing.
                </li>
              </ul>
            </li>
            <li>
              <strong>flutter_inapp_purchase 11.4.1</strong>
              <ul>
                <li>
                  <code>finishTransaction</code>, the Android billing-program
                  and in-app-message methods, <code>beginRefundRequestIOS</code>
                  , and <code>showManageSubscriptionsIOS</code> throw{' '}
                  <code>PurchaseError</code> instead of a raw{' '}
                  <code>PlatformException</code>.
                </li>
                <li>
                  The iOS podspec requires tvOS 16.0, the version openiap-apple
                  already needs.
                </li>
                <li>
                  The Swift Package Manager manifests require the openiap-apple
                  version the plugin is built against, so a stale lock
                  re-resolves instead of failing to compile.
                </li>
              </ul>
            </li>
            <li>
              <strong>godot-iap 4.4.1</strong>
              <ul>
                <li>
                  A failed <code>fetch_products</code> on Android emits{' '}
                  <code>products_fetched</code> with{' '}
                  <code>success = false</code>, <code>code</code>, and{' '}
                  <code>error</code>, as on Apple platforms.
                </li>
                <li>
                  On iOS and macOS, <code>request_purchase</code> before{' '}
                  <code>init_connection</code> emits <code>purchase_error</code>{' '}
                  with <code>not-prepared</code>, instead of starting a purchase
                  that reported nothing.
                </li>
              </ul>
            </li>
            <li>
              <strong>kmp-iap 4.3.1</strong>
              <ul>
                <li>
                  <code>verifyPurchase</code> with <code>horizon</code> options
                  works on Meta Horizon builds.
                </li>
                <li>
                  On iOS, a stalled <code>initConnection</code> or{' '}
                  <code>endConnection</code> throws{' '}
                  <code>PurchaseException</code> with{' '}
                  <code>ServiceTimeout</code> after 15 seconds, instead of
                  cancelling the calling coroutine without an error.
                </li>
                <li>
                  On iOS, <code>fetchProducts</code> skips a product it cannot
                  decode and logs a warning, instead of returning an empty list.
                </li>
              </ul>
            </li>
            <li>
              <strong>OpenIap.Maui 3.3.1</strong>
              <ul>
                <li>
                  On iOS and Mac Catalyst, a purchase event that cannot be
                  decoded is logged and skipped instead of ending the replayable
                  purchase stream with an error.
                </li>
                <li>
                  <code>FetchProductsAsync</code> with a null <code>Type</code>{' '}
                  returns <code>FetchProductsResultProducts</code> on iOS, as on
                  Android.
                </li>
                <li>
                  <code>FinishTransactionAsync</code> returns the purchase ID on
                  Android, as on iOS, instead of an empty string.
                </li>
              </ul>
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <ul>
            <li>
              expo-iap: rebuild the native Android app to receive the new error
              fields.
            </li>
            <li>
              flutter_inapp_purchase: catch <code>PurchaseError</code> where you
              caught <code>PlatformException</code> from the methods above.
            </li>
          </ul>
          <p>
            Hosted IAPKit and the local IAPKit MCP server also changed; see the{' '}
            <a href="https://kit.openiap.dev/docs/release-notes#week-2026-11-16">
              IAPKit weekly history
            </a>
            .
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <div
            style={{
              border: '1px solid var(--border-color)',
              borderRadius: '0.5rem',
              padding: '1rem',
            }}
          >
            <ul style={{ marginBottom: 0, paddingLeft: '1.25rem' }}>
              {PLAY_VERIFICATION_STATE_RELEASES.map((release) => (
                <li key={release.tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                  >
                    {getReleaseLabel(release)}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },
    {
      id: 'external-purchase-link-2026-11-13',
      date: new Date('2026-11-13'),
      element: (
        <div key="external-purchase-link-2026-11-13" style={noteCardStyle}>
          {EXTERNAL_PURCHASE_LINK_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="external-purchase-link-2026-11-13" level="h4">
            November 13, 2026 - One external purchase link call for iOS and
            Android
          </AnchorLink>
          <p>
            Apps can link out to a web checkout with one call on both stores.{' '}
            <code>openExternalPurchaseLink</code> shows the store&apos;s
            required disclosure, opens the URL only after the user continues,
            and returns the token to report from your server. See the{' '}
            <Link to="/docs/features/external-purchase#external-purchase-link">
              external purchase link guide
            </Link>{' '}
            and{' '}
            <a href="https://github.com/hyodotdev/openiap/issues/611">#611</a>.
          </p>
          <ClientProtocolChange
            version="1.5.0"
            source="api.graphql"
            diff={`+ isExternalPurchaseLinkAvailable: Boolean!
+ openExternalPurchaseLink(request: ExternalPurchaseLinkRequest!): ExternalPurchaseLinkResult!
+ enum ExternalPurchaseLinkStatus { Opened, Cancelled, Unavailable }
  canPresentExternalPurchaseNoticeIOS: Boolean! @deprecated
  isEligibleForExternalPurchaseCustomLinkIOS: Boolean! @deprecated
  presentExternalPurchaseNoticeSheetIOS: ExternalPurchaseNoticeResultIOS! @deprecated
  presentExternalPurchaseLinkIOS(url: String!): ExternalPurchaseLinkResultIOS! @deprecated`}
          >
            Additive. Four iOS calls are deprecated and keep working until
            client protocol 2.0.0 (later moved to 3.0.0); no value or default
            changes.
          </ClientProtocolChange>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Protocols and native packages
          </h5>
          <ul>
            <li>
              <strong>openiap-apple 4.2.0</strong>: uses{' '}
              <code>ExternalPurchaseCustomLink</code> on iOS 18.1 or later and
              the <code>ExternalPurchase</code> notice sheet on iOS 17.4 to
              18.0. macOS and watchOS return <code>unavailable</code>. A custom
              provider gets the same flow from its existing external purchase
              methods.
            </li>
            <li>
              <strong>openiap-google 4.2.0</strong>: uses Play&apos;s external
              offers program (Play Billing 8.2.1 or later). Play shows its
              disclosure before it opens the link. Amazon Appstore and Meta
              Horizon return <code>unavailable</code>.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul>
            <li>
              <strong>
                react-native-iap 17.4.0, expo-iap 6.5.0, flutter_inapp_purchase
                11.4.0, godot-iap 4.4.0, kmp-iap 4.3.0, and OpenIap.Maui 3.3.0
              </strong>
              : each exposes <code>isExternalPurchaseLinkAvailable</code> and{' '}
              <code>openExternalPurchaseLink</code>. On Vega OS both report the
              link as unavailable.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <ul>
            <li>
              The app still needs the store entitlement or program enrollment:
              Apple&apos;s External Purchase Link entitlement for the
              storefront, or Play&apos;s external offers program.
            </li>
            <li>
              <code>cancelled</code> and <code>unavailable</code> are results,
              not errors. Send <code>reportToken</code> to your backend. Apple
              requires every token in the monthly report, even when no purchase
              follows; Play reports it with the external transaction.
            </li>
            <li>
              Deprecated, removed in client protocol 2.0.0 (later moved to
              3.0.0): <code>canPresentExternalPurchaseNoticeIOS</code> and{' '}
              <code>isEligibleForExternalPurchaseCustomLinkIOS</code> (use{' '}
              <code>isExternalPurchaseLinkAvailable</code>), and{' '}
              <code>presentExternalPurchaseNoticeSheetIOS</code> and{' '}
              <code>presentExternalPurchaseLinkIOS</code> (use{' '}
              <code>openExternalPurchaseLink</code>). They still work.
            </li>
            <li>
              <code>showExternalPurchaseCustomLinkNoticeIOS</code>,{' '}
              <code>getExternalPurchaseCustomLinkTokenIOS</code>, the Android
              billing program calls, and Play&apos;s in-app billing choice are
              unchanged. The example apps now use the shared call.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <div
            style={{
              border: '1px solid var(--border-color)',
              borderRadius: '0.5rem',
              padding: '1rem',
            }}
          >
            <ul style={{ marginBottom: 0, paddingLeft: '1.25rem' }}>
              {EXTERNAL_PURCHASE_LINK_RELEASES.map((release) => (
                <li key={release.tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                  >
                    {getReleaseLabel(release)}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },
    {
      id: 'alternative-billing-only-2026-11-11',
      date: new Date('2026-11-11'),
      element: (
        <div key="alternative-billing-only-2026-11-11" style={noteCardStyle}>
          {ALTERNATIVE_BILLING_ONLY_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="alternative-billing-only-2026-11-11" level="h4">
            November 11, 2026 - Google Play Alternative Billing Only
          </AnchorLink>
          <p>
            Android apps enrolled in Google Play Alternative Billing Only can
            show the Play information dialog and get the reporting token from
            every SDK. iOS apps can request the in-app and link-out tokens Apple
            added for Japan and Brazil. See the{' '}
            <Link to="/docs/features/external-purchase#alternative-billing-only">
              Alternative Billing Only guide
            </Link>
            .
          </p>
          <ClientProtocolChange
            version="1.4.0"
            source={[
              'type-android.graphql#L636',
              'api-android.graphql#L94-L101',
              'type-ios.graphql#L667-L686',
            ]}
            diff={`+ enum BillingProgramAndroid { ALTERNATIVE_BILLING_ONLY }
+ showAlternativeBillingOnlyInformationDialogAndroid: BillingResultAndroid!
+ enum ExternalPurchaseCustomLinkTokenTypeIOS { InApp, LinkOut }`}
          >
            The new program&apos;s wire value is{' '}
            <code>alternative-billing-only</code>; the new iOS token types are{' '}
            <code>in-app</code> and <code>link-out</code>. Existing values and
            defaults are unchanged.
          </ClientProtocolChange>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Protocols and native packages
          </h5>
          <ul>
            <li>
              <strong>openiap-google 4.1.0</strong>
              <ul>
                <li>
                  <code>initConnection</code> with{' '}
                  <code>enableBillingProgramAndroid</code> set to{' '}
                  <code>alternative-billing-only</code> opens a dedicated Play
                  connection. On it,{' '}
                  <code>isBillingProgramAvailableAndroid</code>,{' '}
                  <code>
                    showAlternativeBillingOnlyInformationDialogAndroid
                  </code>
                  , and <code>createBillingProgramReportingDetailsAndroid</code>{' '}
                  use Play&apos;s Alternative Billing Only APIs.
                </li>
                <li>
                  That connection rejects <code>requestPurchase</code> with a
                  developer error, because Play Billing is not offered in this
                  program. On a standard connection the three calls above fail
                  with a developer error for this program.
                </li>
              </ul>
            </li>
            <li>
              <strong>openiap-apple 4.1.0</strong>:{' '}
              <code>getExternalPurchaseCustomLinkTokenIOS</code> accepts{' '}
              <code>in-app</code> and <code>link-out</code> for Japan (iOS 26.4
              or later) and Brazil (iOS 26.5 or later).
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul>
            <li>
              <strong>
                react-native-iap 17.3.6, expo-iap 6.4.4, flutter_inapp_purchase
                11.3.3, godot-iap 4.3.4, kmp-iap 4.2.4, and OpenIap.Maui 3.2.4
              </strong>
              : each exposes the Alternative Billing Only program value and the
              information dialog call. The React Native and Expo{' '}
              <code>useIAP</code> hook returns{' '}
              <code>showAlternativeBillingOnlyInformationDialogAndroid</code>.
              Each also accepts the two new iOS token types.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <ul>
            <li>
              The app must be enrolled in the program with Google. Show the
              dialog before each checkout, continue only on response code{' '}
              <code>0</code>, and report the transaction token from your backend
              within 24 hours.
            </li>
            <li>
              Existing Billing Choice, External Offer, External Content Link,
              and External Payments flows are unchanged.
            </li>
            <li>
              godot-iap: a failed{' '}
              <code>is_billing_program_available_android</code> or{' '}
              <code>create_billing_program_reporting_details_android</code> call
              now also emits <code>purchase_error</code>, for every program. The
              typed default result is still returned.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <div
            style={{
              border: '1px solid var(--border-color)',
              borderRadius: '0.5rem',
              padding: '1rem',
            }}
          >
            <ul style={{ marginBottom: 0, paddingLeft: '1.25rem' }}>
              {ALTERNATIVE_BILLING_ONLY_RELEASES.map((release) => (
                <li key={release.tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                  >
                    {getReleaseLabel(release)}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },
    {
      id: 'react-native-strict-types-2026-11-09',
      date: new Date('2026-11-09'),
      element: (
        <div key="react-native-strict-types-2026-11-09" style={noteCardStyle}>
          {REACT_NATIVE_STRICT_TYPES_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="react-native-strict-types-2026-11-09" level="h4">
            November 9, 2026 - Strict TypeScript imports in React Native
          </AnchorLink>
          <p>
            TypeScript now uses the published declarations for{' '}
            <code>react-native-iap</code> when the <code>react-native</code>{' '}
            condition is enabled. Imports pass with{' '}
            <code>exactOptionalPropertyTypes</code>, and Metro still loads the
            same runtime entry. See{' '}
            <a href="https://github.com/hyodotdev/openiap/issues/595">#595</a>.
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <ul>
            {REACT_NATIVE_STRICT_TYPES_RELEASES.map((release) => (
              <li key={release.tag}>
                <a
                  href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                >
                  {getReleaseLabel(release)}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ),
    },
    {
      id: 'commerce-conformance-clock-2026-11-08',
      date: new Date('2026-11-08'),
      element: (
        <div key="commerce-conformance-clock-2026-11-08" style={noteCardStyle}>
          {COMMERCE_CONFORMANCE_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="commerce-conformance-clock-2026-11-08" level="h4">
            November 8, 2026 - Commerce webhook conformance checks
          </AnchorLink>
          <p>
            The conformance runner takes its webhook timestamp cases from the
            spec, and the test suite checks that retry expectations match the
            spec’s response table.
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <ul>
            {COMMERCE_CONFORMANCE_RELEASES.map((release) => (
              <li key={release.tag}>
                <a
                  href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                >
                  {getReleaseLabel(release)}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ),
    },
    {
      id: 'react-native-nitro-cause-2026-11-05',
      date: new Date('2026-11-05'),
      element: (
        <div key="react-native-nitro-cause-2026-11-05" style={noteCardStyle}>
          {REACT_NATIVE_NITRO_CAUSE_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="react-native-nitro-cause-2026-11-05" level="h4">
            November 5, 2026 - See why Nitro failed to load
          </AnchorLink>
          <p>
            react-native-iap 17.3.4 adds the native error to{' '}
            <code>Nitro runtime not installed yet</code>. A cause such as{' '}
            <code>ClassNotFoundException</code> means the app needs a native
            rebuild, which a restart or Metro reset does not replace. The
            message still starts with the same text. See{' '}
            <a href="https://github.com/hyodotdev/openiap/pull/590">#590</a>.
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <ul style={{ marginBottom: '1rem', paddingLeft: '1.25rem' }}>
            {REACT_NATIVE_NITRO_CAUSE_RELEASES.map((release) => (
              <li key={release.tag}>
                <a
                  href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                >
                  {getReleaseLabel(release)}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ),
    },
    {
      id: 'restore-without-store-sync-2026-11-04',
      date: new Date('2026-11-04'),
      element: (
        <div key="restore-without-store-sync-2026-11-04" style={noteCardStyle}>
          {RESTORE_WITHOUT_STORE_SYNC_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="restore-without-store-sync-2026-11-04" level="h4">
            November 4, 2026 - Restore through the purchase flow alone
          </AnchorLink>
          <p>
            Restore through the purchase flow now reports confirmation failures.
          </p>
          <ClientProtocolChange
            version="1.3.3"
            source="purchase-flow-confirmers.ts#L141-L170"
          >
            <strong>Before:</strong> <code>confirmOnDeviceIOS</code> could only
            confirm unfinished purchases.
            <br />
            <strong>Now:</strong> It also checks verified StoreKit history, so
            restore can recover access from finished purchases without crediting
            consumables twice.
          </ClientProtocolChange>
          <p>
            <strong>openiap-apple 4.0.9</strong> only updates the reported
            Client Protocol version, and each framework SDK implements the new
            restore behavior.
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul>
            <li>
              <strong>react-native-iap 17.3.3 and expo-iap 6.4.3</strong>: with{' '}
              <code>purchaseFlow</code> set, the hook&apos;s{' '}
              <code>restorePurchases</code> confirms every owned purchase
              through the flow and skips the provider&apos;s restore. iOS asks
              for no App Store sign-in, and nothing that restore would redeliver
              to the listener is confirmed a second time. It also rejects when a
              confirmation fails instead of reporting success; that purchase
              stays unfinished for the next restore. Without a flow, it still
              calls the provider&apos;s restore.
            </li>
            <li>
              <strong>flutter_inapp_purchase 11.3.2</strong>: a restore reads
              the full history, once per purchase, so it also confirms a
              subscription in billing grace. A purchase the listener finishes or
              finally rejects during a restore&apos;s recovery pass is not
              confirmed a second time.
            </li>
          </ul>
          <p>
            IAPKit answers a receipt it finally rejected in the last five
            minutes with that rejection again instead of <code>429</code>, so a
            restore right after launch succeeds; see the{' '}
            <a href="https://kit.openiap.dev/docs/release-notes#week-2026-11-02">
              hosted release notes
            </a>
            .
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <div
            style={{
              border: '1px solid var(--border-color)',
              borderRadius: '0.5rem',
              padding: '1rem',
            }}
          >
            <ul style={{ marginBottom: 0, paddingLeft: '1.25rem' }}>
              {RESTORE_WITHOUT_STORE_SYNC_RELEASES.map((release) => (
                <li key={release.tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                  >
                    {getReleaseLabel(release)}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },
    {
      id: 'ios-restore-newest-transaction-2026-11-03',
      date: new Date('2026-11-03'),
      element: (
        <div
          key="ios-restore-newest-transaction-2026-11-03"
          style={noteCardStyle}
        >
          {RESTORE_NEWEST_TRANSACTION_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="ios-restore-newest-transaction-2026-11-03" level="h4">
            November 3, 2026 - One check per purchase on an iOS restore
          </AnchorLink>
          <p>
            On iOS, the purchase flow restores access from transaction history
            across the frameworks below.
          </p>
          <ClientProtocolChange
            version="1.3.2"
            source="purchase-flow-core.ts"
            diff={` export interface PurchaseFlowPurchase {
+  originalTransactionIdentifierIOS?: string | null;
+  transactionDate?: number;
 }`}
          >
            iOS restore confirms the newest transaction per Apple purchase chain
            plus unfinished transactions. It reuses outcomes the listener
            settles during that restore.
          </ClientProtocolChange>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Protocols and native packages
          </h5>
          <ul>
            <li>
              <strong>Commerce Protocol 0.3.3</strong>: updated contribution
              rules in <code>CONVENTION.md</code>; the contract is unchanged.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul>
            <li>
              <strong>godot-iap 4.3.2 and kmp-iap 4.2.2</strong>:{' '}
              <code>recoverPurchases</code> with <code>includeFinished</code> no
              longer verifies every past subscription renewal.
            </li>
            <li>
              <strong>
                react-native-iap 17.3.2, expo-iap 6.4.2 and OpenIap.Maui 3.2.2
              </strong>
              : a restore now reads the full history, once per purchase, so it
              also confirms a subscription in billing grace.
            </li>
            <li>
              <strong>react-native-iap 17.3.2 and expo-iap 6.4.2</strong>: iOS
              adds OpenIAP as a Swift package at the pinned version, since
              CocoaPods Trunk turns read-only on December 2, 2026; remove any{' '}
              <code>pod &apos;openiap&apos;</code> line from your Podfile.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <div
            style={{
              border: '1px solid var(--border-color)',
              borderRadius: '0.5rem',
              padding: '1rem',
            }}
          >
            <ul style={{ marginBottom: 0, paddingLeft: '1.25rem' }}>
              {RESTORE_NEWEST_TRANSACTION_RELEASES.map((release) => (
                <li key={release.tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                  >
                    {getReleaseLabel(release)}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },
    {
      id: 'ios-receipt-recovery-2026-10-31',
      date: new Date('2026-10-31'),
      element: (
        <div key="ios-receipt-recovery-2026-10-31" style={noteCardStyle}>
          {PURCHASE_RECOVERY_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="ios-receipt-recovery-2026-10-31" level="h4">
            October 31, 2026 - Receipt recovery and purchase completion
          </AnchorLink>
          <p>
            iOS apps can recover unfinished receipts and, with opt-in event
            recovery, verified purchases from a failed inventory query. Native
            Android apps that collect <code>OpenIapStore.currentPurchase</code>{' '}
            no longer replay finished purchases when a screen opens again. React
            Native and Expo also expose their existing recoverable-error helper.
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Protocols and native packages
          </h5>
          <ul>
            <li>
              <strong>openiap-apple 4.0.7</strong>:
              <ul>
                <li>
                  Preserves expired, upgraded and revoked subscription receipts
                  for explicit app reconciliation (
                  <a href="https://github.com/hyodotdev/openiap/issues/572">
                    #572
                  </a>
                  ).
                </li>
                <li>
                  <Link to="/docs/apis/get-available-purchases#failure-semantics">
                    Opt-in event recovery
                  </Link>{' '}
                  publishes verified purchases while failed queries still
                  reject; default and return-only restore paths remain strict (
                  <a href="https://github.com/hyodotdev/openiap/issues/573">
                    #573
                  </a>
                  ).
                </li>
              </ul>
            </li>
            <li>
              <strong>openiap-google 4.0.8</strong>:{' '}
              <code>OpenIapStore.finishTransaction</code> clears{' '}
              <code>currentPurchase</code> when it holds that finished purchase,
              as the Apple store does. A collector that starts later, such as a
              screen opened again, no longer handles it again. Failed finishes
              retain the purchase for retry. The native example screens skip
              settled purchases and show matching consumed receipts as already
              granted, without granting or consuming them again.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul>
            <li>
              <strong>react-native-iap 17.3.1 and expo-iap 6.4.1</strong>:
              export the unchanged <code>isRecoverableError</code> classifier
              from default and Vega entry points without automatic purchase
              retries (
              <a href="https://github.com/hyodotdev/openiap/issues/563">#563</a>
              ).
            </li>
            <li>
              <strong>kmp-iap 4.2.1 and OpenIap.Maui 3.2.1</strong>: add the{' '}
              <a href="#amazon-lat-confirmation-2026-10-30">
                Amazon LAT confirmation update
              </a>{' '}
              shipped in the other four SDKs on October 30.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <p>
            Rebuild apps with the framework patches below to include Apple 4.0.7
            and Google 4.0.8. Recover unfinished iOS receipts with{' '}
            <Link to="/docs/apis/ios/get-pending-transactions-ios">
              <code>getPendingTransactionsIOS</code>
            </Link>{' '}
            and record your app&apos;s entitlement decision before finishing
            them. A receipt or event alone does not establish active access.
            Keep handlers idempotent and never clear ownership after a failed
            restore.
          </p>
          <p>
            <code>confirmOnDeviceIOS</code> can report <code>failed</code> for a
            past-expiry receipt even during billing grace; this is not a final
            no-access verdict. Check current subscription status before cleanup,
            following the{' '}
            <Link to="/docs/features/validation">
              device-only cleanup guidance
            </Link>
            .
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <div
            style={{
              border: '1px solid var(--border-color)',
              borderRadius: '0.5rem',
              padding: '1rem',
            }}
          >
            <ul style={{ marginBottom: 0, paddingLeft: '1.25rem' }}>
              {PURCHASE_RECOVERY_RELEASES.map((release) => (
                <li key={release.tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                  >
                    {getReleaseLabel(release)}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },
    {
      id: 'amazon-lat-confirmation-2026-10-30',
      date: new Date('2026-10-30'),
      element: (
        <div key="amazon-lat-confirmation-2026-10-30" style={noteCardStyle}>
          <span id="react-native-errors-2026-10-26" aria-hidden="true" />
          <span
            id="react-native-android-errors-2026-10-26"
            aria-hidden="true"
          />
          {PURCHASE_ENVIRONMENT_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="amazon-lat-confirmation-2026-10-30" level="h4">
            October 30, 2026 - Amazon LAT verification and native errors
          </AnchorLink>
          <p>
            React Native, Expo, Flutter and Godot can confirm Amazon LAT
            receipts through real RVS while accepting only Sandbox verdicts in a
            test build. React Native also exposes structured native purchase
            errors across calls and listeners.
          </p>
          <ClientProtocolChange
            version="1.3.1"
            source="purchase-flow-confirmers.ts#L23-L29"
            diff={`   amazon?: {
     sandbox?: boolean;
+    expectedEnvironment?: "Sandbox" | "Production";
   };`}
          >
            The default verdict environment is <code>Sandbox</code> when{' '}
            <code>amazon.sandbox</code> is true and <code>Production</code>{' '}
            otherwise.
          </ClientProtocolChange>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul>
            <li>
              <strong>react-native-iap 17.3.0</strong> preserves native error
              codes and diagnostics across queries, purchases, completion and
              restore; iOS failures no longer hide later errors for the same
              product.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <p>
            In a LAT build, use{' '}
            <code>amazon.expectedEnvironment: &apos;Sandbox&apos;</code> with{' '}
            <code>amazon.sandbox: false</code>. Godot names the option{' '}
            <code>expected_environment</code>. Rebuild without the Sandbox
            setting before submitting to production: promoting the LAT binary
            unchanged would reject real purchases after payment. See the{' '}
            <Link to="/docs/features/validation">verification guide</Link>.
          </p>
          <p>
            Rebuild React Native apps for structured error transport, then read
            error codes and diagnostics directly from their properties. Older
            native binaries remain supported through 17.x. The legacy string
            parser and cancellation detection from strings or code-less
            Error.message are deprecated for removal in 18.0.0. See{' '}
            <a href="https://github.com/hyodotdev/openiap/issues/569">#569</a>.
          </p>
          <p>
            IAPKit also updates its runtime image for an OpenSSL security fix.
            Self-hosted deployments should rebuild; see the{' '}
            <a href="https://kit.openiap.dev/docs/release-notes#week-2026-10-26">
              hosted release notes
            </a>
            .
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <div
            style={{
              border: '1px solid var(--border-color)',
              borderRadius: '0.5rem',
              padding: '1rem',
            }}
          >
            <ul style={{ marginBottom: 0, paddingLeft: '1.25rem' }}>
              {PURCHASE_ENVIRONMENT_RELEASES.map((release) => (
                <li key={release.tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                  >
                    {getReleaseLabel(release)}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },
    {
      id: 'iapkit-cli-2026-10-26',
      date: new Date('2026-10-26'),
      element: (
        <div key="iapkit-cli-2026-10-26" style={noteCardStyle}>
          <span id="iapkit-cli-2026-10-25" aria-hidden="true" />
          {IAPKIT_CLI_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="iapkit-cli-2026-10-26" level="h4">
            October 26, 2026 - Operate IAPKit from the terminal
          </AnchorLink>
          <p>
            OpenIAP CLI 0.3.0 adds <code>openiap kit</code> for browser login,
            organization and project administration, API keys, store
            credentials, catalog sync, payloads, purchases, subscriptions,
            webhooks and revenue analytics. Existing <code>init</code> and{' '}
            <code>doctor</code> commands keep their local behavior.
          </p>
          <CodeBlock language="bash">{`npx @hyodotdev/openiap kit login
npx --yes @hyodotdev/openiap kit projects list --json
npx --yes @hyodotdev/openiap kit schema keys create --json`}</CodeBlock>
          <p>
            Coding agents discover inputs through JSON Schemas and receive
            structured results without an MCP connection. Invalid inputs are
            rejected locally with schema guidance. Automation tokens have
            scopes, expiry and revocation. Store synchronization previews
            changes by default; applying changes requires{' '}
            <code>--apply --yes</code>. Key regeneration immediately disables
            the old key. Commands that return secrets and key deactivation
            require <code>--yes</code>; use <code>--output</code> to save
            secrets in a private file. Purchase tokens and raw store evidence
            stay hidden on reads unless explicitly confirmed. A waiting sync
            exits with an error if any product failed, even when its worker
            completed.
          </p>
          <p>
            The CLI requires the matching IAPKit server update, including its
            browser authorization page and <code>/cli/v1</code> endpoints.
            Self-hosted operators deploy the server and Convex functions
            together. See the{' '}
            <a href="https://github.com/hyodotdev/openiap/tree/main/packages/cli#operate-iapkit">
              CLI guide
            </a>{' '}
            for authentication, credential uploads and automation examples, and
            the{' '}
            <a href="https://kit.openiap.dev/docs/release-notes#week-2026-10-26">
              IAPKit weekly history
            </a>{' '}
            for the server changes.
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <ul style={{ marginBottom: '1rem', paddingLeft: '1.25rem' }}>
            {IAPKIT_CLI_RELEASES.map((release) => (
              <li key={release.tag}>
                <a
                  href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                >
                  {getReleaseLabel(release)}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ),
    },
    {
      id: 'react-native-expo-go-2026-10-25',
      date: new Date('2026-10-25'),
      element: (
        <div key="react-native-expo-go-2026-10-25" style={noteCardStyle}>
          {REACT_NATIVE_EXPO_GO_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="react-native-expo-go-2026-10-25" level="h4">
            October 25, 2026 - Clear Expo Go setup errors
          </AnchorLink>
          <p>
            react-native-iap 17.2.2 reports that Expo Go is unsupported when
            initializing purchases, instead of failing while importing Nitro.
            Registering purchase listeners before initialization remains safe.
          </p>
          <p>
            For Expo projects, use{' '}
            <Link to="/docs/setup/framework/expo">expo-iap</Link> in a native
            development build. Neither library runs in Expo Go; react-native-iap
            continues to support bare React Native apps. See{' '}
            <a href="https://github.com/hyodotdev/openiap/pull/561">#561</a>.
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <ul style={{ marginBottom: '1rem', paddingLeft: '1.25rem' }}>
            {REACT_NATIVE_EXPO_GO_RELEASES.map((release) => (
              <li key={release.tag}>
                <a
                  href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                >
                  {getReleaseLabel(release)}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ),
    },
    {
      id: 'purchase-confirmers-2026-10-25',
      date: new Date('2026-10-25'),
      element: (
        <div key="purchase-confirmers-2026-10-25" style={noteCardStyle}>
          {PURCHASE_CONFIRMER_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="purchase-confirmers-2026-10-25" level="h4">
            October 25, 2026 - Keep purchase verification open to any service
          </AnchorLink>
          <p>
            The purchase flow now keeps verification services separate from
            purchase processing. Keep using the SDK&apos;s{' '}
            <code>confirmWithIapkit</code> or <code>confirmOnDeviceIOS</code>,
            or supply another verifier through the existing{' '}
            <code>confirmWithBackend</code> callback.
          </p>
          <ClientProtocolChange
            version="1.3.0"
            source="purchase-flow.ts#L18-L61"
          >
            The low-level confirmers and IAPKit verification types in{' '}
            <code>/purchase-flow</code> are deprecated for removal in 2.0 (later
            moved to 3.0).
          </ClientProtocolChange>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Common changes</h5>
          <Callout kind="important" title="Correcting our API design">
            <p>
              In the previous release, we put IAPKit-specific helpers and
              response types into the shared purchase-flow module. That was our
              design mistake: we treated one verification service as part of the
              shared API.
            </p>
            <p>
              The shared flow now decides how to process, recover and finish
              purchases. Each verifier translates its answer into the same
              public confirmation result, so another service can implement it
              without adopting IAPKit&apos;s response model.
            </p>
          </Callout>
          <p>
            On Vega, react-native-iap and expo-iap no longer infer renewal from
            access; active paid terms remain listed with renewal unknown.
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Protocols and native packages
          </h5>
          <ul style={{ marginBottom: '1rem', paddingLeft: '1.25rem' }}>
            <li>
              <strong>openiap-apple 4.0.5</strong>: the SwiftUI example now
              displays subscription prices and purchase options correctly.
            </li>
            <li>
              <strong>openiap-google 4.0.6</strong>: Amazon reports unknown
              renewal preferences without dropping active paid subscriptions.
              The legacy <code>isAutoRenewing</code> hint is false when renewal
              is unknown; <code>autoRenewingAndroid</code> is null.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul style={{ marginBottom: '1rem', paddingLeft: '1.25rem' }}>
            <li>
              <strong>react-native-iap 17.2.1</strong>: corrects plan and
              renewal labels and Google Play prepaid plan changes in the
              subscription example.
            </li>
            <li>
              <strong>expo-iap 6.3.0</strong>: deprecates the low-level helpers
              and verification types in{' '}
              <code>expo-iap/build/purchase-flow</code> and{' '}
              <code>expo-iap/src/purchase-flow</code> until Expo 7.0. Imports
              from <code>expo-iap</code> remain supported.
            </li>
            <li>
              <strong>flutter_inapp_purchase 11.2.0</strong>: deprecates the
              low-level confirmation helpers. Example purchase cards use
              reported renewal preferences and preserve unknown values.
            </li>
            <li>
              <strong>godot-iap 4.2.0</strong>: deprecates the low-level
              confirmation helpers on <code>PurchaseFlow</code>.
            </li>
            <li>
              <strong>kmp-iap 4.2.0</strong>: marks the low-level confirmation
              helpers deprecated while preserving their public function types.
            </li>
            <li>
              <strong>OpenIap.Maui 3.2.0</strong>: marks{' '}
              <code>IapkitConfirmation</code> and{' '}
              <code>DeviceConfirmationIOS</code> obsolete with their existing
              signatures. The example purchase list now shows active Amazon
              subscriptions.
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Migration notes</h5>
          <p>
            Use the SDK&apos;s <code>confirmWithIapkit</code> or{' '}
            <code>confirmOnDeviceIOS</code>. Godot names these{' '}
            <code>confirm_with_iapkit</code> and{' '}
            <code>confirm_on_device_ios</code>; MAUI exposes{' '}
            <code>OpenIapClient.ConfirmWithIapkit</code> and{' '}
            <code>ConfirmOnDeviceIOS</code>. Custom{' '}
            <code>confirmWithBackend</code> callbacks keep their existing
            contract. See the{' '}
            <Link to="/docs/features/validation">validation guide</Link> for
            examples with IAPKit or your own verifier.
          </p>
          <details style={{ marginBottom: '1rem' }}>
            <summary>Deprecated names and scheduled removal versions</summary>
            <p>
              Replace <code>createIapkitConfirmation</code>,{' '}
              <code>toIapkitVerificationProps</code> and{' '}
              <code>readIapkitVerification</code> with the SDK&apos;s IAPKit
              confirmer. Replace <code>createDeviceConfirmationIOS</code> with
              its on-device confirmer. Godot uses the corresponding snake_case
              names on <code>PurchaseFlow</code>.
            </p>
            <p>
              Removal is scheduled for Client Protocol 2.0 (later moved to 3.0),
              Expo 7.0, Flutter 12.0, Godot 5.0, KMP 5.0 and MAUI 4.0. The{' '}
              <Link to="/docs/updates/migration#next-major">
                migration table
              </Link>{' '}
              lists each import path, type and replacement.
            </p>
          </details>
          <p>
            Rebuild native apps after updating the framework SDKs to link the
            matching native packages. Use{' '}
            <Link to="/docs/apis/get-active-subscriptions">
              active subscription status
            </Link>{' '}
            to determine access on Amazon. A null renewal preference does not
            expire a paid term.
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <ul style={{ marginBottom: '1rem', paddingLeft: '1.25rem' }}>
            {PURCHASE_CONFIRMER_RELEASES.map((release) => (
              <li key={release.tag}>
                <a
                  href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                >
                  {getReleaseLabel(release)}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ),
    },
    {
      id: 'framework-prepaid-pending-2026-10-23',
      date: new Date('2026-10-24'),
      element: (
        <div key="framework-prepaid-pending-2026-10-23" style={noteCardStyle}>
          {FRAMEWORK_PREPAID_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="framework-prepaid-pending-2026-10-23" level="h4">
            October 24, 2026 - One purchase flow in every framework
          </AnchorLink>
          <p>
            Every framework now provides a purchase flow that confirms
            purchases, finishes transactions and recovers unfinished work.
            Supply a confirmation callback and identify your consumable
            products; the SDK handles store deliveries and reports the outcome.
          </p>
          <Callout kind="note" title="Use the current confirmation APIs">
            <p>
              This release also introduced low-level IAPKit helpers in the
              shared module. We separated service-specific confirmation from the
              shared flow in the{' '}
              <Link to="/docs/updates/releases#purchase-confirmers-2026-10-25">
                October 25 release
              </Link>{' '}
              and explain the quick deprecation there. For new integrations, use
              the SDK&apos;s <code>confirmWithIapkit</code>,{' '}
              <code>confirmOnDeviceIOS</code>, or your own{' '}
              <code>confirmWithBackend</code> callback.
            </p>
          </Callout>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Common changes</h5>
          <p>
            Google Play prepaid plans now accept payment methods that complete
            later, including top-ups and plan changes. Access stays on the
            current paid plan until the change takes effect; see the{' '}
            <Link to="/docs/updates/releases#play-prepaid-pending-2026-10-22">
              October 22 release
            </Link>
            .
          </p>
          <p>
            Request parsing and showcase validation use patched dependencies
            that prevent excessive memory use on malformed input. Development
            tooling includes the related security fixes.
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Protocols and native packages
          </h5>
          <ul style={{ marginBottom: '1rem', paddingLeft: '1.25rem' }}>
            <li>
              <strong>Client Protocol 1.2.0</strong>
              <ul style={{ marginTop: '0.5rem', paddingLeft: '1.25rem' }}>
                <li>
                  Accepts App Store, Google Play, Amazon Appstore and Meta
                  Horizon purchases, including recovery of unfinished
                  consumables and purchases without acknowledgment metadata.
                </li>
                <li>
                  Listens for deliveries, including iOS redeliveries, and emits
                  outcomes through <code>subscribe</code> until{' '}
                  <code>dispose</code> stops the flow and any recovery in
                  progress.
                </li>
                <li>
                  Passes <code>{'{ isConsumable }'}</code> to{' '}
                  <code>confirmWithBackend</code> and skips finishing an
                  already-acknowledged Google Play non-consumable during
                  restore.
                </li>
                <li>
                  Reports an entitled purchase with an unapplied plan change as{' '}
                  <code>changePending</code>; guidance copy maps need the new{' '}
                  <code>change_pending</code> key.
                </li>
              </ul>
              <details style={{ marginTop: '0.5rem' }}>
                <summary>Retry, request-matching and confirmer details</summary>
                <ul style={{ paddingLeft: '1.25rem' }}>
                  <li>
                    A settled redelivery emits another outcome without
                    confirming again; a failed confirmation is retried on the
                    next delivery or recovery.
                  </li>
                  <li>
                    <code>wasRequested</code> matches SDK purchase requests
                    using purchase time with ten minutes of clock tolerance (
                    <code>PURCHASE_REQUEST_CLOCK_SKEW_MS</code>), or the
                    requested plan change; purchase errors and disposal clear
                    the requests.
                  </li>
                  <li>
                    Only the user&apos;s own purchase offers buying again after
                    an <code>invalid</code> verdict.
                  </li>
                  <li>
                    The IAPKit confirmer calls <code>grant</code> before
                    consuming a consumable and leaves a purchase unfinished when
                    an answer may indicate a configuration error.
                  </li>
                  <li>
                    On-device iOS confirmation checks purchases StoreKit still
                    reports as unfinished and valid.
                  </li>
                  <li>
                    The protocol exports the shared test cases as{' '}
                    <code>purchase-flow-vectors</code> for SDK implementers.
                  </li>
                </ul>
              </details>
            </li>
            <li>
              <strong>openiap-google 4.0.5</strong>: explicit{' '}
              <code>initConnection</code> configuration now reconfigures a
              connected Google Play client instead of being ignored.
              <details style={{ marginTop: '0.5rem' }}>
                <summary>Billing configuration and error handling</summary>
                <ul style={{ paddingLeft: '1.25rem' }}>
                  <li>
                    A changed billing program or Billing Choice renderer
                    rebuilds the client; an empty config restores the standard
                    client, preserving programs queued with{' '}
                    <code>enableBillingProgramAndroid</code>.
                  </li>
                  <li>
                    A call without a config keeps the connection; reconnects
                    reuse the last chosen program until{' '}
                    <code>endConnection</code> clears it.
                  </li>
                  <li>
                    Reconfiguration during a purchase returns{' '}
                    <code>developer-error</code>, and the framework SDK remains
                    connected.
                  </li>
                  <li>
                    A purchase requested while rebuilding returns{' '}
                    <code>service-disconnected</code>; a failed rebuild leaves
                    the store disconnected.
                  </li>
                </ul>
              </details>
            </li>
          </ul>
          <p>
            Both native packages now report Client Protocol 1.2.0. Their
            previous builds reported 1.0.3 and rejected community store
            providers targeting Client Protocol 1.1; this mismatch is fixed.
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul style={{ marginBottom: '1rem', paddingLeft: '1.25rem' }}>
            <li>
              <strong>react-native-iap 17.2.0</strong> and{' '}
              <strong>expo-iap 6.2.0</strong>
              <ul style={{ marginTop: '0.5rem', paddingLeft: '1.25rem' }}>
                <li>
                  <code>createPurchaseFlow</code> needs only{' '}
                  <code>confirmWithBackend</code> and <code>isConsumable</code>,
                  including on Amazon Vega.
                </li>
                <li>
                  <code>
                    useIAP({'{ purchaseFlow, onPurchaseFlowOutcome }'})
                  </code>{' '}
                  recovers unfinished purchases on connection or flow changes,
                  reports outcomes and refreshes ownership;{' '}
                  <code>restorePurchases</code> confirms every owned purchase.
                </li>
                <li>
                  Late store reads no longer overwrite newer{' '}
                  <code>availablePurchases</code> or{' '}
                  <code>activeSubscriptions</code>; Expo now refreshes both
                  after every purchase.
                </li>
                <li>
                  Expo refreshes fetched product details instead of keeping
                  stale entries, and reports a missing <code>iapkitApiKey</code>{' '}
                  configuration with the original error as <code>cause</code>.
                </li>
              </ul>
            </li>
            <li>
              <strong>flutter_inapp_purchase 11.1.0</strong>
              <ul style={{ marginTop: '0.5rem', paddingLeft: '1.25rem' }}>
                <li>
                  Adds <code>createPurchaseFlow</code>, an <code>outcomes</code>{' '}
                  stream, confirmation helpers and{' '}
                  <code>PurchaseConfirmation.fromJson</code>.
                </li>
                <li>
                  Android forwards explicit billing config while connected;
                  connection calls run in order, failed attempts disconnect, and{' '}
                  <code>endConnection</code> clears the billing program even
                  after a drop or failure.
                </li>
                <li>
                  New names such as <code>PurchaseFlow</code> and{' '}
                  <code>PurchaseEntitled</code> may conflict with app types;
                  hide those names on import when needed.
                </li>
              </ul>
            </li>
            <li>
              <strong>godot-iap 4.1.0</strong>
              <ul style={{ marginTop: '0.5rem', paddingLeft: '1.25rem' }}>
                <li>
                  Adds <code>create_purchase_flow</code>, confirmation helpers
                  and a typed <code>purchase_received</code> signal;{' '}
                  <code>grant</code> must return <code>true</code>.
                </li>
                <li>
                  iOS delivers StoreKit replays to the flow and your{' '}
                  <code>purchase_updated</code> handlers; Android verification
                  no longer blocks the frame and fills in{' '}
                  <code>isAcknowledgedAndroid</code> on updates.
                </li>
                <li>
                  Android subscription requests without an offer token,
                  including Amazon subscriptions, no longer fail.
                </li>
                <li>
                  Changed or empty billing config reconfigures the connection;
                  non-purchase errors include <code>method</code>, and trace
                  logs require <code>debug_logging</code>.
                </li>
              </ul>
            </li>
            <li>
              <strong>kmp-iap 4.1.0</strong>
              <ul style={{ marginTop: '0.5rem', paddingLeft: '1.25rem' }}>
                <li>
                  Adds <code>KmpIAP.createPurchaseFlow</code> on the existing
                  instance, confirmation helpers and an <code>outcomes</code>{' '}
                  flow that ends on <code>dispose</code>.
                </li>
                <li>
                  Android forwards explicit billing config while connected;
                  omitting it preserves the connection.
                </li>
                <li>
                  iOS <code>getAvailablePurchases</code> and{' '}
                  <code>verifyAppOwnership</code> accept boolean options such as{' '}
                  <code>onlyIncludeActiveItemsIOS</code> and{' '}
                  <code>refresh</code> without decoding errors.
                </li>
              </ul>
            </li>
            <li>
              <strong>OpenIap.Maui 3.1.0</strong>
              <ul style={{ marginTop: '0.5rem', paddingLeft: '1.25rem' }}>
                <li>
                  Adds <code>OpenIapClient.CreatePurchaseFlow</code>,
                  confirmation helpers and{' '}
                  <code>PurchaseConfirmationRequest.FromPurchase</code>.
                </li>
                <li>
                  Connection calls run in order; purchase requests record their
                  products so the flow can distinguish new purchases from
                  redeliveries.
                </li>
                <li>
                  <code>OpenIapClient.Query</code> and{' '}
                  <code>OpenIapClient.Mutation</code> replace resolver casts,
                  which still work; <code>ObserveOnCurrentContext()</code>{' '}
                  delivers listener streams on the UI thread.
                </li>
                <li>
                  iOS and Mac Catalyst traces require{' '}
                  <code>OpenIapClient.DebugLogging</code>.
                </li>
              </ul>
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <p>
            Upgrading from react-native-iap 17.1 or expo-iap 6.1: flows given
            your own <code>finishTransaction</code> keep manual delivery through{' '}
            <code>processPurchase</code>. Flows created without store functions
            listen automatically; remove the extra <code>processPurchase</code>{' '}
            call from your listener, keep one live flow, and{' '}
            <code>dispose()</code> it when the account changes.
          </p>
          <p>
            Apps without a backend can use <code>confirmWithIapkit</code> with a
            publishable key, or <code>confirmOnDeviceIOS</code> for on-device
            App Store checks. Rebuild native apps after updating the SDKs. The{' '}
            <Link to="/docs/features/validation">validation guide</Link>{' '}
            explains confirmation and recovery; the{' '}
            <a href="https://kit.openiap.dev/docs/purchase-flow">
              IAPKit guide
            </a>{' '}
            covers direct IAPKit use, and its{' '}
            <a href="https://kit.openiap.dev/docs/release-notes#week-2026-10-19">
              weekly history
            </a>{' '}
            records the hosted changes.
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <ul style={{ marginBottom: '1rem', paddingLeft: '1.25rem' }}>
            {FRAMEWORK_PREPAID_RELEASES.map((release) => (
              <li key={release.tag}>
                <a
                  href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                >
                  {getReleaseLabel(release)}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ),
    },
    {
      id: 'play-prepaid-pending-2026-10-22',
      date: new Date('2026-10-22'),
      element: (
        <div key="play-prepaid-pending-2026-10-22" style={noteCardStyle}>
          {PREPAID_PENDING_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="play-prepaid-pending-2026-10-22" level="h4">
            October 22, 2026 - Pending payments for Google Play prepaid plans
          </AnchorLink>
          <p>
            Google Play prepaid plans now accept payment methods that complete
            later, for new plans, top-ups, upgrades, and downgrades. The
            purchase request resolves while payment is pending.
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Protocols and native packages
          </h5>
          <ul style={{ marginBottom: '1rem', paddingLeft: '1.25rem' }}>
            <li>
              <strong>openiap-google 4.0.4</strong>
              <ul style={{ marginTop: '0.5rem', paddingLeft: '1.25rem' }}>
                <li>
                  A new prepaid plan waiting for payment arrives as{' '}
                  <code>pending</code>.
                </li>
                <li>
                  A pending prepaid top-up, upgrade, or downgrade resolves the
                  request with the existing <code>purchased</code> purchase and
                  its <code>pendingPurchaseUpdateAndroid</code>, also after a
                  network error, the purchase flow timeout, or an already-owned
                  rejection.
                </li>
                <li>
                  Purchase-update listeners get each new pending update, even on
                  a purchase they already received.
                </li>
                <li>
                  A <code>purchased</code> purchase with a pending update no
                  longer reports the requested plan in{' '}
                  <code>currentPlanId</code>.
                </li>
                <li>
                  A pending update left from an earlier session does not resolve
                  a new request unless Play rejects it as already owned.
                </li>
              </ul>
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <p>
            On Google Play, a <code>purchased</code> purchase with{' '}
            <code>pendingPurchaseUpdateAndroid</code> means the requested change
            is still unpaid. Keep the current plan&apos;s access only while it
            stays active, and start the change only when Play reports its own
            token as <code>purchased</code> (
            <a href="https://github.com/hyodotdev/openiap/pull/552">#552</a>
            ).
          </p>
          <div
            style={{
              borderTop: '1px solid var(--border-color)',
              paddingTop: '1rem',
              marginTop: '1rem',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul style={{ margin: 0, paddingLeft: '1.25rem' }}>
              {PREPAID_PENDING_RELEASES.map((release) => (
                <li key={release.tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <strong>{getReleaseLabel(release)}</strong>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },
    {
      id: 'horizon-verification-2026-10-21',
      date: new Date('2026-10-21'),
      element: (
        <div key="horizon-verification-2026-10-21" style={noteCardStyle}>
          {HORIZON_VERIFICATION_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="horizon-verification-2026-10-21" level="h4">
            October 21, 2026 - KMP and MAUI purchase verification fixes
          </AnchorLink>
          <p>
            kmp-iap and OpenIap.Maui now finish IAPKit verification when the
            request omits the store user id. Before, it failed after the store
            purchase succeeded, so apps that finish only after verification left
            the purchase unfinished.
          </p>
          <p>
            Hosted changes in this train are recorded in the{' '}
            <a href="https://kit.openiap.dev/docs/release-notes#week-2026-10-19">
              IAPKit weekly history
            </a>
            .
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul style={{ marginBottom: '1rem', paddingLeft: '1.25rem' }}>
            <li>
              <strong>kmp-iap 4.0.4</strong>
              <ul style={{ marginTop: '0.5rem', paddingLeft: '1.25rem' }}>
                <li>
                  Fills in the signed-in user when{' '}
                  <code>verifyPurchaseWithProvider</code> gets only the Horizon
                  SKU or Amazon receipt id, as the other SDKs do.
                </li>
                <li>
                  Verification errors report the specific cause, such as an
                  invalid <code>baseUrl</code>, instead of &quot;Invalid
                  arguments provided to the API&quot;.
                </li>
                <li>
                  A Play subscription replacement rejected with{' '}
                  <code>DEVELOPER_ERROR</code> shows openiap-google&apos;s
                  replacement-mode guidance instead of only Play&apos;s debug
                  message.
                </li>
              </ul>
            </li>
            <li>
              <strong>OpenIap.Maui 3.0.4</strong>
              <ul style={{ marginTop: '0.5rem', paddingLeft: '1.25rem' }}>
                <li>
                  Links Meta&apos;s <code>users-kotlin</code> platform module
                  and its <code>abuse-report-kotlin</code> dependency in Horizon
                  builds, so verification without <code>horizon.userId</code> no
                  longer throws <code>NoClassDefFoundError</code>.
                </li>
                <li>
                  <code>StatusAsync</code>, <code>EntitlementsAsync</code> and{' '}
                  <code>BindUserAsync</code> are documented as retired: they
                  throw <code>KitApiError</code> with status 410 (see the{' '}
                  <Link to="/docs/updates/releases#backend-purchase-flow-2026-10-15">
                    October 15 purchase-flow release
                  </Link>
                  ); move binding and v2 reads to your authenticated backend.
                </li>
              </ul>
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <ul style={{ marginBottom: '1rem', paddingLeft: '1.25rem' }}>
            {HORIZON_VERIFICATION_RELEASES.map((release) => (
              <li key={release.tag}>
                <a
                  href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                >
                  {getReleaseLabel(release)}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ),
    },
    {
      id: 'expo-subscription-refresh-2026-10-18',
      date: new Date('2026-10-18'),
      element: (
        <div key="expo-subscription-refresh-2026-10-18" style={noteCardStyle}>
          {EXPO_REFRESH_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="expo-subscription-refresh-2026-10-18" level="h4">
            October 18, 2026 - Expo subscription refresh recovery
          </AnchorLink>
          <p>
            Expo IAP keeps post-purchase ownership queries running when another
            store query fails. Background refresh stops when its hook unmounts,
            while purchase delivery and transaction settlement stay independent.
            The Expo example also lets you reload a failed product catalog
            without another purchase or restore.
          </p>
          <p>
            Hosted changes in this train are recorded in the{' '}
            <a href="https://kit.openiap.dev/docs/release-notes#week-2026-10-12">
              IAPKit weekly history
            </a>
            .
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <ul style={{ marginBottom: '1rem', paddingLeft: '1.25rem' }}>
            {EXPO_REFRESH_RELEASES.map((release) => (
              <li key={release.tag}>
                <a
                  href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                >
                  {getReleaseLabel(release)}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ),
    },
    {
      id: 'backend-purchase-flow-2026-10-15',
      date: new Date('2026-10-15'),
      element: (
        <div key="backend-purchase-flow-2026-10-15" style={noteCardStyle}>
          {PURCHASE_FLOW_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="backend-purchase-flow-2026-10-15" level="h4">
            October 15, 2026 - Backend-confirmed purchase flow
          </AnchorLink>
          <p>
            A new purchase flow for App Store and Google Play purchases finishes
            a transaction only after your backend grants access or rejects it
            for good, resumes unfinished purchases at launch, and never moves a
            purchase to another account.
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Protocols and native packages
          </h5>
          <ul style={{ marginBottom: '1rem', paddingLeft: '1.25rem' }}>
            <li>
              <strong>Client Protocol 1.1.0</strong>
              <ul style={{ marginTop: '0.5rem', paddingLeft: '1.25rem' }}>
                <li>
                  Leaves multi-product Google Play carts and bulk quantities
                  unfinished because the reference backend confirms one product
                  and one unit.
                </li>
                <li>
                  Adds the <code>/purchase-flow</code> export:{' '}
                  <code>createPurchaseFlow</code>,{' '}
                  <code>describePurchaseFlowStatus</code>,{' '}
                  <code>toPurchaseConfirmationRequest</code> and the{' '}
                  <code>PurchaseConfirmation</code> types for backend-confirmed
                  purchases.
                </li>
                <li>
                  Payment pending, delayed verification, another account&apos;s
                  purchase and delayed access are separate states, and none of
                  them asks the user to buy again.
                </li>
                <li>
                  A purchase already granted to another account is finished
                  without granting access to the signed-in account.
                </li>
                <li>
                  A backend call that runs past <code>confirmTimeoutMs</code>{' '}
                  (30 seconds by default) ends as failed, and iOS recovery falls
                  back to <code>getAvailablePurchases</code> when{' '}
                  <code>getPendingTransactionsIOS</code> fails.
                </li>
                <li>
                  Client payload reads return the cached copy with{' '}
                  <code>stale: true</code> on a network error, 429, 5xx or a
                  response that isn&apos;t a payload.
                </li>
                <li>
                  <code>localizedClientPayload</code> picks a locale or returns{' '}
                  <code>null</code> so the app keeps its built-in text.
                </li>
              </ul>
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul style={{ marginBottom: '1rem', paddingLeft: '1.25rem' }}>
            <li>
              <strong>react-native-iap 17.1.0</strong> exports{' '}
              <code>createPurchaseFlow</code> and the client payload helpers;
              its Vega entry point leaves the flow out because Vega purchases go
              through Amazon.
            </li>
            <li>
              <strong>expo-iap 6.1.0</strong>
              <ul style={{ marginTop: '0.5rem', paddingLeft: '1.25rem' }}>
                <li>
                  Exports the same purchase-flow and client payload helpers
                  outside Vega.
                </li>
                <li>
                  Adds backend confirmation for one-time products and
                  subscriptions, keeping each account's pending results
                  separate. Play subscription prices, billing periods, and
                  renewal terms match the selected offer.
                </li>
                <li>
                  Improves the example app UX with matching receipt-check and
                  app-backend choices on Purchase and Subscription screens.
                  Expandable purchase steps visualize live store, confirmation
                  and transaction-finishing callbacks. With the panel open, a
                  purchase brings progress into view and returns to the product
                  after finishing; a closed panel leaves scrolling alone.
                  Product cards separate prices from purchase and details
                  buttons, and zero-valued offer fields render as text without
                  native view warnings.
                </li>
              </ul>
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <p>
            Your backend verifies with its secret key and{' '}
            <code>includeTransactionDetails</code>, links the purchase with
            bind-user, grants a one-time purchase once, and reads subscription
            access from IAPKit, which follows renewals through store
            notifications; the{' '}
            <a href="https://kit.openiap.dev/docs/purchase-flow">
              Purchase flow guide
            </a>{' '}
            includes a tested reference handler. Allow Sandbox for authenticated
            App Review and approved test accounts on your production backend.
            The same policy filters later access refresh. Mobile account helpers
            now return 410; migrate them to authenticated backend v2 reads.
            Never put a secret key in the app. Self-hosted IAPKit also requires
            a shared private verification source credential and coordinated
            server rollout. Subscription metrics include freshness and
            scan-limit flags, exposed by the JavaScript IAPKit API types. Live
            dashboard updates keep a stable query range as those metrics
            refresh. The IAPKit changes this flow relies on are in the{' '}
            <a href="https://kit.openiap.dev/docs/release-notes#week-2026-10-12">
              hosted history
            </a>
            .
          </p>
          <div
            style={{
              borderTop: '1px solid var(--border-color)',
              paddingTop: '1rem',
              marginTop: '1rem',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul style={{ margin: 0, paddingLeft: '1.25rem' }}>
              {PURCHASE_FLOW_RELEASES.map((release) => (
                <li key={release.tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <strong>{getReleaseLabel(release)}</strong>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },
    {
      id: 'app-ownership-recovery-2026-10-15',
      date: new Date('2026-10-15'),
      element: (
        <div key="app-ownership-recovery-2026-10-15" style={noteCardStyle}>
          <span id="kmp-swiftpm-2026-10-15" aria-hidden="true" />
          {APP_OWNERSHIP_RECOVERY_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="app-ownership-recovery-2026-10-15" level="h4">
            October 15, 2026 - Apple ownership retries and KMP SwiftPM
          </AnchorLink>
          <p>
            Apps can offer a Retry action after StoreKit&apos;s normal app
            transaction lookup fails.
          </p>
          <h5>Protocols and native packages</h5>
          <ul>
            <li>
              <strong>Client Protocol 1.0.3</strong> adds optional Apple
              settings to <code>verifyAppOwnership</code>.
            </li>
            <li>
              <strong>openiap-apple 4.0.3</strong> requests fresh signed
              evidence when <code>apple.refresh</code> is enabled and may prompt
              for App Store authentication (
              <a href="https://github.com/hyodotdev/openiap/pull/535">#535</a>
              ).
            </li>
          </ul>
          <h5>Framework libraries</h5>
          <p>All six framework SDKs expose the Apple refresh option.</p>
          <ul>
            <li>
              <strong>godot-iap 4.0.3</strong> allows five minutes for the
              system authentication sheet during a refresh.
            </li>
            <li>
              <strong>kmp-iap 4.0.3</strong> resolves its Apple dependency
              through Swift Package Manager, including when consumed from Maven,
              so iOS integration no longer requires CocoaPods (
              <a href="https://github.com/hyodotdev/openiap/issues/534">#534</a>
              ).
            </li>
          </ul>
          <h5>Integration notes</h5>
          <ul>
            <li>Rebuild native apps after upgrading.</li>
            <li>
              Enable <code>apple.refresh</code> only from a user action; leave
              automatic startup and resume checks unset, as described in the{' '}
              <Link to="/docs/apis/verify-app-ownership">
                app ownership guide
              </Link>
              .
            </li>
            <li>
              For <strong>flutter_inapp_purchase 11.0.3</strong>, custom
              ownership resolvers and handler functions must accept the optional
              named <code>VerifyAppOwnershipOptionsIOS? apple</code> parameter,
              even if they ignore it.
            </li>
            <li>
              For KMP, use Kotlin 2.4.20 or newer, a static shared framework,
              and the generated <code>KotlinMultiplatformLinkedPackage</code> in
              Xcode.
            </li>
            <li>
              Replace the shared module&apos;s CocoaPods integration and manual
              OpenIAP embed scripts using the{' '}
              <Link to="/docs/setup/framework/kmp#ios-config">
                KMP setup guide
              </Link>
              .
            </li>
            <li>
              Older KMP Android toolchains need Kotlin 2.4-compatible Lint and
              R8; follow the{' '}
              <Link to="/docs/setup/framework/kmp#android-kotlin-metadata">
                Android toolchain requirements
              </Link>
              .
            </li>
          </ul>
          <div
            style={{
              borderTop: '1px solid var(--border-color)',
              paddingTop: '1rem',
              marginTop: '1rem',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul style={{ margin: 0, paddingLeft: '1.25rem' }}>
              {APP_OWNERSHIP_RECOVERY_RELEASES.map((release) => (
                <li key={release.tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <strong>{getReleaseLabel(release)}</strong>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },
    {
      id: 'purchase-accuracy-2026-10-13',
      date: new Date('2026-10-13'),
      element: (
        <div key="purchase-accuracy-2026-10-13" style={noteCardStyle}>
          {PURCHASE_ACCURACY_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="purchase-accuracy-2026-10-13" level="h4">
            October 13, 2026 - Purchase result and error accuracy
          </AnchorLink>
          <p>
            Fixes purchase results that apps could misread, such as a refused
            Android acknowledgement reported as success and iOS subscription
            states returned as Swift debug text. Several values and error paths
            now match the documented contract, so check the integration notes
            before upgrading.
          </p>
          <h5>Common changes</h5>
          <ul>
            <li>
              A refused Android acknowledge or consume no longer reads as
              finished: React Native, Expo, and Flutter{' '}
              <code>finishTransaction</code> reject with the store&apos;s error
              code.
            </li>
            <li>
              Direct{' '}
              <Link to="/docs/apis/android/acknowledge-purchase-android#returns">
                acknowledgePurchaseAndroid
              </Link>{' '}
              and <code>consumePurchaseAndroid</code> calls reject with the
              store&apos;s error code in React Native, Expo, and KMP, and return{' '}
              <code>false</code> in Flutter and Godot instead of{' '}
              <code>true</code>.
            </li>
            <li>
              Swift encodes union results flat with <code>__typename</code>, as
              Kotlin, Dart, and C# read them.
            </li>
            <li>
              Expo iOS <code>verifyPurchase</code> returns <code>isValid</code>,
              and KMP and MAUI iOS <code>verifyPurchase</code> no longer fail
              when <code>latestTransaction</code> is present.
            </li>
            <li>
              JSON stored by earlier releases still decodes, and Godot iOS{' '}
              <code>verify_purchase().latest_transaction</code> is now a flat
              dictionary.
            </li>
            <li>
              openiap-apple and openiap-google{' '}
              <Link to="/docs/apis/get-storefront">getStorefront</Link> failures
              reject without firing <code>purchaseError</code> listeners, except
              when the call&apos;s automatic iOS connection fails with{' '}
              <code>init-connection</code>.
            </li>
            <li>
              Hosted IAPKit and MCP fixes deployed the week of October 12, 2026
              are in the{' '}
              <a href="https://kit.openiap.dev/docs/release-notes#week-2026-10-12">
                hosted history
              </a>
              .
            </li>
          </ul>
          <h5>Protocols and native packages</h5>
          <ul>
            <li>
              <strong>Client Protocol 1.0.2</strong>
              <ul>
                <li>
                  Swift output enums with an <code>unknown</code> case decode
                  unrecognized values as <code>unknown</code>, and Swift inputs
                  apply schema defaults to omitted fields.
                </li>
                <li>
                  Swift and GDScript enum decoders accept SCREAMING_SNAKE and
                  PascalCase spellings, and Dart adds PascalCase, as Kotlin
                  already does.
                </li>
                <li>
                  Dart deprecates <code>isAlternativeBilling</code> on{' '}
                  <code>PurchaseAndroid</code> and <code>PurchaseIOS</code>,
                  which native code never sets, for removal in the next major
                  release.
                </li>
              </ul>
            </li>
            <li>
              <strong>Commerce Protocol 0.3.2</strong>
              <ul>
                <li>
                  The REST binding leaves an omitted result member out of the
                  JSON body; the runner checks results as served, so a provider
                  that sends <code>&quot;subscription&quot;: null</code> fails.
                </li>
                <li>
                  The conformance runner runs unknown-evidence{' '}
                  <code>bindPurchase</code> vectors for every store and rejects
                  a binding other than <code>rest</code> or <code>graphql</code>
                  .
                </li>
                <li>
                  It checks every string and member name in an error, including{' '}
                  <code>path</code> and <code>extensions</code>, for leaked
                  evidence, credentials, source paths, or stack frames, as the
                  specification now states.
                </li>
                <li>
                  For adapter authors, each <code>GraphqlErrorOutcome</code>{' '}
                  error carries the served error as <code>raw</code>, and REST
                  result data is no longer null-stripped; compare it through{' '}
                  <code>normalizeResultData</code>.
                </li>
                <li>
                  Events-only providers can pass the GraphQL executor probe.
                </li>
              </ul>
            </li>
            <li>
              <strong>CLI 0.2.1</strong> makes <code>openiap doctor</code>{' '}
              report a snapshot <code>openiapProvider</code> version as an
              error, matching Gradle&apos;s refusal.
            </li>
            <li>
              <strong>openiap-apple 4.0.2</strong>
              <ul>
                <li>
                  <Link to="/docs/apis/init-connection">initConnection</Link>{' '}
                  succeeds when Screen Time or MDM blocks purchases; reads and
                  restore work, and <code>requestPurchase</code> rejects with{' '}
                  <code>iap-not-available</code>.
                </li>
                <li>
                  <Link to="/docs/types/ios/subscription-status-ios">
                    subscriptionStatusIOS
                  </Link>{' '}
                  returns <code>state</code> names such as{' '}
                  <code>subscribed</code> or <code>unknown</code> and the full
                  verified renewal info, instead of text like{' '}
                  <code>RenewalState(rawValue: 1)</code>.
                </li>
                <li>
                  <code>priceIncreaseStatus</code> returns <code>AGREED</code>,{' '}
                  <code>PENDING</code>, or <code>null</code>;{' '}
                  <Link to="/docs/types/ios/renewal-info-ios">
                    renewalOfferType
                  </Link>{' '}
                  and <code>offerIOS.type</code> return their documented names,
                  including introductory, offer-code, and unknown offers.
                </li>
                <li>
                  A transaction&apos;s <code>renewalInfoIOS</code> describes
                  only its own product, so a transaction replaced by an upgrade
                  has none.
                </li>
                <li>
                  StoreKit purchase and lookup errors, promotional-offer
                  failures included, map to specific codes such as{' '}
                  <code>sku-offer-mismatch</code> and{' '}
                  <code>item-unavailable</code> instead of{' '}
                  <code>purchase-error</code>.
                </li>
                <li>
                  The refund and subscription-management sheets reject with a{' '}
                  <code>PurchaseError</code>, and{' '}
                  <code>getPromotedProductIOS</code> reports a network failure
                  as <code>network-error</code>.
                </li>
                <li>
                  <code>verifyPurchase</code> reads the on-device transaction,
                  so a network failure no longer returns{' '}
                  <code>isValid: false</code> and an unknown SKU no longer fires{' '}
                  <code>sku-not-found</code>.
                </li>
                <li>
                  Verification-failure events are no longer lost after{' '}
                  <code>requestPurchase</code> opens the connection, and the
                  refund and subscription sheets open on the active window
                  scene.
                </li>
                <li>
                  Logging stays off unless enabled, including for purchase
                  decoding.
                </li>
                <li>
                  Deprecates the two unused{' '}
                  <code>SKPaymentTransactionObserver</code> methods on{' '}
                  <code>OpenIapModule</code> and the <code>IapStatus</code>{' '}
                  operation fields for removal in the next major release.
                </li>
              </ul>
            </li>
            <li>
              <strong>openiap-google 4.0.2</strong>
              <ul>
                <li>
                  Play and Horizon match a purchase to{' '}
                  <code>requestPurchase</code> by its token instead of its
                  purchase time, so a wrong device clock no longer stalls
                  purchases.
                </li>
                <li>
                  An already-owned rejection resolves with the owned purchase,
                  now on Horizon too, and Horizon maps other launch errors to
                  specific codes.
                </li>
                <li>
                  Horizon treats a subscription it reports under a per-term SKU,
                  such as <code>premium:SUBSCRIPTION__MONTHLY</code>, as the
                  base SKU, so <code>requestPurchase</code> and already-owned
                  recovery resolve with it.
                </li>
                <li>
                  <code>getActiveSubscriptions([&apos;premium&apos;])</code>{' '}
                  returns it with <code>basePlanIdAndroid</code> and{' '}
                  <code>currentPlanId</code> filled in; its{' '}
                  <code>productId</code> still shows the SKU Horizon reports.
                </li>
                <li>
                  Stale pending, unconsumed, or already-delivered purchases,
                  such as a late Horizon callback, no longer resolve a new
                  request.
                </li>
                <li>
                  If the ownership read before launch fails, the request reports
                  the store error to <code>purchaseError</code> listeners and
                  returns no purchase.
                </li>
                <li>
                  A launched Play purchase with no result is recovered by an
                  ownership query after 15 minutes, or reports{' '}
                  <Link to="/docs/errors">service-timeout</Link> to{' '}
                  <code>purchaseError</code> listeners and returns no purchase.
                </li>
                <li>
                  Play and Horizon deliver each purchase state to{' '}
                  <code>purchaseUpdated</code> once per module, however many
                  paths report it; already-owned recovery delivers the owned
                  purchase again.
                </li>
                <li>
                  Amazon delivers a success that arrives after its cancel
                  fallback through <code>purchaseUpdated</code>, and arms that
                  fallback only when the app resumes.
                </li>
                <li>
                  Amazon <code>fetchProducts</code> without <code>type</code>{' '}
                  returns in-app products, as on the other stores, and{' '}
                  <code>finishTransaction</code> reports a failed fulfillment as{' '}
                  <code>purchase-error</code>.
                </li>
                <li>
                  <code>OpenIapStore</code> refreshes products it already holds,
                  so prices and offers stay current.
                </li>
                <li>
                  <code>openiap-core</code> adds{' '}
                  <code>finishPurchaseToken</code>, which throws the
                  store&apos;s error for a refused token, or{' '}
                  <code>service-error</code> when a provider reports only{' '}
                  <code>false</code>.
                </li>
                <li>
                  <code>openiap-core</code> also adds public helpers (
                  <code>PurchaseTokenSettler</code>,{' '}
                  <code>PurchaseDeliveryClaims</code>,{' '}
                  <code>claimPendingPurchaseIfOwned</code>,{' '}
                  <code>collectAllProductQueryResults</code>,{' '}
                  <code>PLAY_REDEEM_OFFER_CODE_URL</code>) and deprecates unused
                  helpers and <code>IapStatus</code> operation fields for
                  removal in the next major release.
                </li>
              </ul>
            </li>
          </ul>
          <h5>Framework libraries</h5>
          <ul>
            <li>
              React Native and Expo share one error-code mapping, so Play
              response codes and legacy cancel spellings such as{' '}
              <code>USER_CANCELED</code> and <code>CANCELLED</code> map to the
              same codes in both.
            </li>
            <li>
              <code>getUserFriendlyErrorMessage</code> reads &quot;Purchase
              verification already finished&quot; in React Native and
              &quot;Purchase cancelled&quot; in Expo, which also gains messages
              for three more codes.
            </li>
            <li>
              <strong>react-native-iap 17.0.2</strong>
              <ul>
                <li>
                  <code>subscriptionStatusIOS</code> returns <code>state</code>{' '}
                  names such as <code>subscribed</code> instead of{' '}
                  <code>&quot;0&quot;</code>.
                </li>
                <li>
                  Listeners stay registered after <code>endConnection</code> and
                  reattach on the next <code>initConnection</code>.
                </li>
                <li>
                  <code>getActiveSubscriptions</code> before connecting rejects
                  with a <code>PurchaseError</code>, and Android finish,
                  acknowledge, and consume errors carry the store&apos;s debug
                  message.
                </li>
              </ul>
            </li>
            <li>
              <strong>expo-iap 6.0.2</strong>
              <ul>
                <li>
                  <code>useIAP</code> hooks share one connection, which ends
                  when the last mounted hook unmounts instead of when any one
                  does.
                </li>
                <li>
                  <code>onPurchaseSuccess</code> runs once per{' '}
                  <code>purchaseUpdated</code> event, before the subscription
                  refresh and without being awaited; its errors are logged.
                </li>
                <li>
                  <code>requestPurchase</code> results no longer call{' '}
                  <code>onPurchaseSuccess</code>, and the 30-second duplicate
                  filter is gone.
                </li>
                <li>
                  Billing choice callbacks work when set after mount or after{' '}
                  <code>reconnect</code>.
                </li>
                <li>
                  Every iOS call and the calls listed in the integration notes
                  reject with a <code>PurchaseError</code> carrying an OpenIAP
                  code.
                </li>
                <li>
                  <code>purchaseErrorListener</code> delivers canonical codes,
                  and <code>unknown</code> for a billing event that cannot reach
                  JavaScript.
                </li>
                <li>
                  On iOS, <code>deepLinkToSubscriptions</code> and{' '}
                  <code>deepLinkToSubscriptionsIOS</code> open the native
                  subscription sheet; <code>deepLinkToSubscriptionsIOS</code>{' '}
                  throws on Android.
                </li>
              </ul>
            </li>
            <li>
              <strong>flutter_inapp_purchase 11.0.2</strong>
              <ul>
                <li>
                  Instances share the purchase event streams, so a second{' '}
                  <code>FlutterInappPurchase()</code> no longer takes events
                  away from the first.
                </li>
                <li>
                  Android <code>finishTransaction</code> reconnects a dropped
                  billing service and caches a token as acknowledged only after
                  the store confirms.
                </li>
                <li>
                  iOS and macOS attach purchase listeners at{' '}
                  <code>initConnection</code>, and a promoted product tapped
                  before then waits until you listen to{' '}
                  <code>purchasePromoted</code>.
                </li>
                <li>
                  Swift Package Manager builds require openiap-apple 4.0.1 or
                  later, fixing{' '}
                  <code>Cannot find &apos;VerifyAppOwnershipProps&apos;</code>{' '}
                  in apps still resolved to 4.0.0.
                </li>
                <li>
                  Android engines in one process share a billing client; an
                  engine that joins later uses the existing connection&apos;s
                  billing program.
                </li>
                <li>
                  A dropped billing connection lets the next{' '}
                  <code>initConnection</code> reconnect.
                </li>
                <li>
                  macOS <code>beginRefundRequestIOS</code> opens Apple&apos;s
                  Report a Problem page and returns <code>null</code>.
                </li>
              </ul>
            </li>
            <li>
              <strong>godot-iap 4.0.2</strong>
              <ul>
                <li>
                  Wrapper nodes beside the <code>GodotIapPlugin</code> autoload
                  now initialize; connect purchase signals on{' '}
                  <Link to="/docs/setup/framework/godot#scene-setup">
                    one wrapper
                  </Link>
                  , because each re-emits every store event.
                </li>
                <li>
                  On iOS, a second wrapper&apos;s <code>init_connection</code>{' '}
                  reuses the live connection and replay setting instead of
                  resetting them, so events keep reaching the first wrapper. The
                  latest <code>set_purchase_updated_listener_options</code> call
                  applies to every wrapper.
                </li>
                <li>
                  Android <code>has_active_subscriptions()</code> and{' '}
                  <code>get_active_subscriptions()</code> work without product
                  IDs, and <code>verify_purchase</code> works on Meta Horizon.
                </li>
                <li>
                  A failed notice sheet returns <code>DISMISSED</code> and a
                  failed billing information dialog returns response code 6,
                  both with <code>purchase_error</code> (
                  <code>feature-not-supported</code> on the wrong platform),
                  instead of looking successful.
                </li>
                <li>
                  Android failures always carry a code, including{' '}
                  <code>not-prepared</code> before initialization, and the
                  missing-activity and developer-error cases now emit{' '}
                  <code>purchase_error</code>.
                </li>
                <li>
                  A dropped Android billing connection ends the session and
                  emits <code>disconnected</code>, so the next{' '}
                  <code>init_connection</code> reconnects.
                </li>
                <li>
                  Removes the unused Android singleton methods{' '}
                  <code>getAvailablePurchases</code>,{' '}
                  <code>getAvailablePurchasesWithOptions</code>, and{' '}
                  <code>getActiveSubscriptions</code>; the GDScript API is
                  unchanged.
                </li>
              </ul>
            </li>
            <li>
              <strong>kmp-iap 4.0.2</strong> runs Play builds on openiap-google,
              like Horizon and Amazon builds, with the same public API:
              <ul>
                <li>
                  A purchase sheet open longer than 60 seconds is no longer
                  reported as cancelled.
                </li>
                <li>
                  <code>getActiveSubscriptions(emptyList())</code> and{' '}
                  <code>hasActiveSubscriptions(emptyList())</code> cover every
                  active subscription instead of none.
                </li>
                <li>
                  Play query failures and refused tokens throw without firing{' '}
                  <code>purchaseErrorListener</code>.
                </li>
                <li>
                  <code>deepLinkToSubscriptions()</code> without options opens
                  the Play subscriptions page and the Amazon app page, and
                  throws <code>feature-not-supported</code> on Horizon, instead
                  of doing nothing.
                </li>
                <li>
                  On Horizon and Amazon, acknowledge and consume throw on a
                  refused token instead of returning <code>false</code>, and{' '}
                  <code>initConnection</code> reconnects after the store drops
                  the service.
                </li>
                <li>
                  Android event flows buffer up to 64 events, so bursts such as
                  a Horizon restore keep every purchase.
                </li>
                <li>
                  Adds the{' '}
                  <Link to="/docs/events/android/developer-provided-billing-listener-android">
                    developerProvidedBillingListenerAndroid
                  </Link>{' '}
                  and <code>userChoiceBillingListenerAndroid</code> flows.
                </li>
                <li>
                  iOS <code>getAvailablePurchases</code> honors{' '}
                  <code>PurchaseOptions</code>, and a missing iOS SKU throws{' '}
                  <code>empty-sku-list</code> and fires{' '}
                  <code>purchaseErrorListener</code>.
                </li>
                <li>
                  iOS APIs that need iOS 16, 17.4, or 18.1 return an empty or
                  error result on older versions instead of crashing.
                </li>
              </ul>
            </li>
            <li>
              <strong>OpenIap.Maui 3.0.2</strong>
              <ul>
                <li>
                  Without a store target, <code>OpenIapClient.Instance</code>{' '}
                  implements the resolver interfaces and each operation throws{' '}
                  <code>FeatureNotSupported</code> instead of an{' '}
                  <code>InvalidCastException</code>.
                </li>
                <li>
                  <code>OpenIapClient.Instance</code> is created thread-safely,
                  and <code>Dispose</code> completes the event observables.
                </li>
                <li>
                  <code>OverrideInstance</code>, meant for test and DI fakes,
                  now also disposes a replaced Android instance, which ends its
                  store connection; iOS disposal keeps the connection.
                </li>
                <li>
                  The Android bridge reports malformed input as{' '}
                  <code>developer-error</code> instead of <code>unknown</code>.
                </li>
                <li>
                  Unused iOS binding stubs are marked obsolete for removal in
                  the next major release.
                </li>
              </ul>
            </li>
          </ul>
          <h5>Integration notes</h5>
          <ul>
            <li>Rebuild the native app after upgrading.</li>
            <li>
              On restricted iOS devices <code>initConnection</code> no longer
              returns <code>false</code> or emits <code>iap-not-available</code>
              . If you hid purchase UI based on it, handle{' '}
              <code>iap-not-available</code> from <code>requestPurchase</code>{' '}
              or check{' '}
              <a href="#can-make-payments-ios-2026-12-19">
                <code>canMakePaymentsIOS</code>
              </a>
              , added in a later release.
            </li>
            <li>
              Update code that compares iOS <code>state</code>,{' '}
              <code>priceIncreaseStatus</code>, or offer types with the old text
              to use the documented values.
            </li>
            <li>
              When Android <code>finishTransaction</code> rejects, keep the
              purchase unfinished and retry; Google refunds a purchase not
              acknowledged within three days.
            </li>
            <li>
              Amazon apps that call <code>fetchProducts</code> without{' '}
              <code>type</code> and expect subscriptions must pass a{' '}
              <code>type</code>.
            </li>
            <li>
              Expo:
              <ul>
                <li>
                  Read <code>error.code</code> from rejections of{' '}
                  <code>initConnection</code>, <code>endConnection</code>,{' '}
                  <code>getAvailablePurchases</code>,{' '}
                  <code>getActiveSubscriptions</code>,{' '}
                  <code>hasActiveSubscriptions</code>,{' '}
                  <code>finishTransaction</code>, <code>verifyPurchase</code>,{' '}
                  <code>verifyPurchaseWithProvider</code>, and the Android
                  acknowledge and consume calls.
                </li>
                <li>
                  Call <code>deepLinkToSubscriptions</code> on Android instead
                  of <code>deepLinkToSubscriptionsIOS</code>.
                </li>
              </ul>
            </li>
            <li>
              KMP on Android:
              <ul>
                <li>
                  Catch the exception where Horizon or Amazon code checked a{' '}
                  <code>false</code> acknowledge or consume result.
                </li>
                <li>
                  Catch <code>feature-not-supported</code> from{' '}
                  <code>deepLinkToSubscriptions()</code> on Horizon.
                </li>
                <li>
                  Play calls before <code>initConnection</code> throw{' '}
                  <code>not-prepared</code>, and billing choice getters throw{' '}
                  <code>developer-error</code> after the service drops until{' '}
                  <code>initConnection</code> runs again.
                </li>
                <li>
                  On Play, <code>PurchaseError.responseCode</code> is set only
                  for product-query errors, and <code>finishTransaction</code>{' '}
                  without a token throws <code>purchase-error</code>.
                </li>
                <li>
                  <code>currentPlanId</code> is filled in only for a
                  subscription with a single base plan.
                </li>
              </ul>
            </li>
          </ul>
          <p>
            See{' '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/528"
              target="_blank"
              rel="noopener noreferrer"
            >
              PR #528
            </a>
            .
          </p>
          <div
            style={{
              borderTop: '1px solid var(--border-color)',
              paddingTop: '1rem',
              marginTop: '1rem',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul style={{ margin: 0, paddingLeft: '1.25rem' }}>
              {PURCHASE_ACCURACY_RELEASES.map((release) => (
                <li key={release.tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <strong>{getReleaseLabel(release)}</strong>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },
    {
      id: 'app-ownership-2026-10-12',
      date: new Date('2026-10-12'),
      element: (
        <div key="app-ownership-2026-10-12" style={noteCardStyle}>
          <span id="godot-verified-recovery-2026-10-10" aria-hidden="true" />
          {APP_OWNERSHIP_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="app-ownership-2026-10-12" level="h4">
            October 12, 2026 - App ownership and verified purchase recovery
          </AnchorLink>
          <p>
            Verify app acquisition separately from in-app purchases through{' '}
            <Link to="/docs/apis/verify-app-ownership">verifyAppOwnership</Link>
            .
          </p>
          <h5>Common changes</h5>
          <p>
            All six SDKs expose one acquisition contract. Inconclusive checks
            remain unknown. The eight native and framework examples share an app
            ownership check and safe result summary.
          </p>
          <ul>
            <li>
              Martie examples retain receipts until verification succeeds and
              retry them when you reselect the verification method or a purchase
              query omits them.
            </li>
            <li>
              The examples keep results visible while loading, wrap long
              messages, and show unavailable subscription products.
            </li>
            <li>
              IAPKit returns Apple's verified transaction environment for
              matching receipts before finishing them. See the{' '}
              <a href="https://kit.openiap.dev/docs/release-notes#week-2026-10-05">
                hosted history
              </a>
              .
            </li>
          </ul>
          <h5>Protocols and native packages</h5>
          <ul>
            <li>
              <strong>Client Protocol 1.0.1</strong> adds the common ownership
              status and platform evidence contract.
            </li>
            <li>
              <strong>openiap-apple 4.0.1</strong> verifies AppTransaction and
              returns signed evidence. Local revocation checks require an Xcode
              27 build.
            </li>
            <li>
              <strong>openiap-google 4.0.1</strong> collects a Play Integrity
              token; your backend decides whether the acquisition is licensed.
            </li>
          </ul>
          <h5>Framework libraries</h5>
          <ul>
            <li>
              <strong>godot-iap 4.0.1</strong>
              <ul>
                <li>
                  Ships Xcode 27 frameworks with verified iOS 27{' '}
                  <Link to="/docs/apis/open-redeem-offer-code">
                    offer-code purchase results
                  </Link>{' '}
                  and{' '}
                  <Link to="/docs/types/ios/subscription-status-ios">
                    StoreKit subscription metadata
                  </Link>
                  .
                </li>
                <li>
                  Returns verified unfinished Apple transactions on macOS
                  through{' '}
                  <Link to="/docs/apis/ios/get-pending-transactions-ios">
                    get_pending_transactions_ios
                  </Link>{' '}
                  and preserves configured autoloads during import.
                </li>
              </ul>
            </li>
            <li>
              <strong>react-native-iap 17.0.1</strong> and{' '}
              <strong>expo-iap 6.0.1</strong> Vega example builds include their
              Amazon tester catalog.
            </li>
          </ul>
          <h5>Integration notes</h5>
          <p>
            Rebuild the native app after upgrading. For Google Play, enable Play
            Integrity on the linked Cloud project and bind requests to a backend
            challenge. Verify evidence on your authenticated server and define
            an offline grace policy.
          </p>
          <p>
            <strong>Breaking change in flutter_inapp_purchase 11.0.1:</strong>{' '}
            Custom Dart classes using <code>implements QueryResolver</code> must
            add <code>verifyAppOwnership</code>; classes extending it inherit an
            unsupported default.
          </p>
          <p>
            See{' '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/524"
              target="_blank"
              rel="noopener noreferrer"
            >
              PR #524
            </a>{' '}
            for app ownership and{' '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/520"
              target="_blank"
              rel="noopener noreferrer"
            >
              PR #520
            </a>{' '}
            for the purchase recovery changes.
          </p>
          <div
            style={{
              borderTop: '1px solid var(--border-color)',
              paddingTop: '1rem',
              marginTop: '1rem',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul style={{ margin: 0, paddingLeft: '1.25rem' }}>
              {APP_OWNERSHIP_RELEASES.map((release) => (
                <li key={release.tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <strong>{getReleaseLabel(release)}</strong>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },
    {
      id: 'user-choice-retry-2026-10-07',
      date: new Date('2026-10-07'),
      element: (
        <div key="user-choice-retry-2026-10-07" style={noteCardStyle}>
          {USER_CHOICE_RETRY_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="user-choice-retry-2026-10-07" level="h4">
            October 7, 2026 - Retry purchases after choosing alternative billing
          </AnchorLink>
          <p>
            Google Play User Choice Billing releases the pending purchase when
            the user chooses alternative billing, so canceling an external
            checkout no longer blocks the next purchase.
          </p>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Protocols and native packages
          </h5>
          <ul style={{ marginBottom: '1rem', paddingLeft: '1.25rem' }}>
            <li>
              <strong>openiap-google 3.6.3</strong>
              <ul style={{ marginTop: '0.5rem', paddingLeft: '1.25rem' }}>
                <li>
                  Repeated selection callbacks cannot complete a later purchase,
                  including after reconnecting.
                </li>
                <li>
                  A lost billing connection or unusable selection details fail
                  the pending request so the app can retry.
                </li>
              </ul>
            </li>
          </ul>
          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <p>
            Upgrade to the framework patch below and rebuild the Android app; an
            over-the-air JavaScript update cannot replace the native SDK.
          </p>
          <p>
            The selection event starts your checkout; it does not confirm
            payment or grant an entitlement. See the{' '}
            <Link to="/docs/events/android/user-choice-billing-listener-android">
              User Choice Billing listener guide
            </Link>
            .
          </p>
          <div
            style={{
              borderTop: '1px solid var(--border-color)',
              paddingTop: '1rem',
              marginTop: '1rem',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul style={{ margin: 0, paddingLeft: '1.25rem' }}>
              {USER_CHOICE_RETRY_RELEASES.map((release) => (
                <li key={release.tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <strong>{getReleaseLabel(release)}</strong>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },
    {
      id: 'community-store-providers-2026-10-02',
      date: new Date('2026-10-09'),
      element: (
        <div key="community-store-providers-2026-10-02" style={noteCardStyle}>
          <span id={GODOT_RESTORE_EXPORT_NOTE_ID} aria-hidden="true" />
          {COMMUNITY_PROVIDER_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="community-store-providers-2026-10-02" level="h4">
            October 9, 2026 - Community store providers and Client Protocol
            1.0.0
          </AnchorLink>
          <p>
            Use community stores on Apple and Android through one provider
            contract. Build and test integrations in your own repository, then
            select a linked provider without changing app purchase APIs.
          </p>
          <p>
            Read the{' '}
            <a
              href="https://medium.com/hyodotdev/openiap-opens-its-purchase-layer-to-community-providers-e6ebfb8099a7"
              target="_blank"
              rel="noopener noreferrer"
            >
              community provider announcement
            </a>{' '}
            for the design and an integration walkthrough. Start with the{' '}
            <Link to="/docs/guides/store-providers#amazon-example">
              Amazon community provider example
            </Link>{' '}
            to follow packaging, provider selection, receipt verification, and
            conformance testing across the extension boundary.
          </p>
          <h5>Breaking changes</h5>
          <p>
            See the{' '}
            <Link to="/docs/updates/migration#provider-contract-upgrade">
              provider contract upgrade guide
            </Link>{' '}
            for what to change.
          </p>
          <ul>
            <li>
              Client Protocol 1.0.0 removes deprecated redemption APIs, Horizon{' '}
              <code>success</code>, and Apple <code>specVersion</code>; use
              their replacements in the{' '}
              <Link to="/docs/updates/migration#client-protocol-1-removals">
                migration table
              </Link>
              .
            </li>
            <li>
              Client Protocol 1.0.0 makes <code>storeId</code> required on
              purchases and IAPKit results; set it on hand-built values (C# and
              the Kotlin IAPKit result infer official ids).
            </li>
            <li>
              KMP 4.0.0 adds <code>UNKNOWN</code> to the public{' '}
              <code>Store</code> enum; add the branch to every exhaustive{' '}
              <code>when (getStore())</code>.
            </li>
            <li>
              OpenIAP Google 4.0.0 and KMP 4.0.0 make the Kotlin{' '}
              <code>RequestVerifyPurchaseWithIapkitResult</code> a plain class
              whose constructor and <code>copy</code> carry <code>storeId</code>
              {'; '}recompile code that copies results or constructs or copies
              purchases.
            </li>
            <li>
              OpenIAP Google 4.0.0 moves shared classes into the{' '}
              <code>openiap-core</code> artifact; apps linking the AAR by file
              must add it (Maven consumers get it transitively).
            </li>
            <li>
              OpenIAP Apple 4.0.0 requires tvOS 16.0+ (SwiftPM; CocoaPods
              already required 16.0); raise the deployment target of tvOS apps.
            </li>
            <li>
              OpenIAP Apple 4.0.0 throws <code>CancellationError</code>, with no
              purchase-error event, when the calling task of{' '}
              <code>requestPurchase</code> or another StoreKit operation is
              cancelled; catch it at the call site.
            </li>
            <li>
              Flutter 11.0.0 <code>initConnection()</code> now returns false on
              iOS and macOS when StoreKit cannot make payments; it returned true
              before.
            </li>
            <li>
              React Native 17.0.0, Expo 6.0.0, Flutter 11.0.0, and MAUI 3.0.0{' '}
              now reject failed Play <code>openRedeemOfferCode()</code> launches
              instead of resolving null; catch the error.
            </li>
            <li>
              Godot 4.0.0 now emits <code>purchase_error</code> for failed or
              unsupported redemption while returning null; subscribe to the
              signal.
            </li>
            <li>
              React Native 17.0.0, Expo 6.0.0, Flutter 11.0.0, and Godot 4.0.0
              forward the provider&apos;s Android error code where they returned
              fixed codes; handle specific codes such as{' '}
              <code>not-prepared</code>.
            </li>
            <li>
              Flutter 11.0.0 and Godot 4.0.0 (and KMP 4.0.0 on iOS) report the
              native error code from failed verification instead of always{' '}
              <code>purchase-verification-failed</code>; match specific codes.
            </li>
            <li>
              React Native 17.0.0, Expo 6.0.0, and Flutter 11.0.0 run the
              provider&apos;s Android restore first, and on Horizon deliver each
              owned purchase to purchase listeners; make the handler idempotent.
            </li>
            <li>
              React Native 17.0.0 and Flutter 11.0.0 (every call), KMP 4.0.0 and
              MAUI 3.0.0 (id-filtered calls) answer{' '}
              <code>hasActiveSubscriptions</code> on iOS from the active flag; a
              subscriber in billing grace reads inactive.
            </li>
            <li>
              Godot 4.0.0 emits one <code>purchase_error</code>, not two, for a
              failed Apple restore, and one for a failed{' '}
              <code>verify_purchase</code> (on Android only when the result
              carries a code).
            </li>
            <li>
              Godot 4.0.0 reports OpenIAP&apos;s error code in failed Apple{' '}
              <code>products_fetched</code> payloads for{' '}
              <code>get_storefront</code>, <code>fetch_products</code>, and
              iOS-only calls, which carried <code>service-error</code> or no
              code; match specific codes.
            </li>
            <li>
              Godot 4.0.0 fails the Android export when{' '}
              <code>openiap/android_store</code> is unrecognized instead of
              falling back to Play; fix the store value.
            </li>
          </ul>
          <h5>Common changes</h5>
          <ul>
            <li>
              OpenIAP Google 4.0.0 clears the purchase status SKU after an empty
              completion, so later store errors do not inherit that SKU.
            </li>
            <li>
              The optional registry lists provider capabilities, maintenance
              tiers, and conformance reports; unregistered providers work with
              explicit coordinates.
            </li>
            <li>
              Providers deliver purchase failures through one canonical error
              event and preserve the purchase token across ownership reads.
            </li>
            <li>
              Hosted IAPKit changes deployed with this train are in the{' '}
              <a href="https://kit.openiap.dev/docs/release-notes#week-2026-10-05">
                hosted history
              </a>
              .
            </li>
          </ul>
          <h5>Protocols and native packages</h5>
          <ul>
            <li>
              <strong>Client Protocol 1.0.0</strong> publishes the stable
              provider contract, store identity, and shared provider metadata.
            </li>
            <li>
              <strong>CLI 0.2.0</strong> checks community store selection and
              provider coordinates with <code>openiap doctor</code>.
            </li>
            <li>
              <strong>OpenIAP Apple 4.0.0</strong>
              <ul>
                <li>
                  Adds factory discovery and the public{' '}
                  <code>OpenIapConformance</code> Swift suite.
                </li>
                <li>
                  Delivers purchase errors before returning, and the SwiftUI
                  store preserves sessions across failed or cancelled reconnects
                  with retryable teardown.
                </li>
                <li>
                  The Swift example retries unfinished purchases after
                  verification or transaction-finish failures and keeps owned
                  non-consumables visible.
                </li>
              </ul>
            </li>
            <li>
              <strong>OpenIAP Google 4.0.0</strong> publishes{' '}
              <code>openiap-core</code> and the Kotlin{' '}
              <code>openiap-conformance</code> suite alongside the three
              official store artifacts, with shared provider discovery and
              compatibility checks. New protocol members require default
              implementations so existing providers keep linking.
            </li>
          </ul>
          <h5>Framework libraries</h5>
          <ul>
            <li>
              <strong>Flutter 11.0.0</strong> examples keep pending purchases
              and failed local verification unfinished.
            </li>
            <li>
              <strong>MAUI 3.0.0</strong> examples leave pending purchases and
              failed local verification unfinished.
            </li>
            <li>
              <strong>KMP 4.0.0</strong> examples preserve the store&apos;s
              error message when a purchase request returns no result and leave
              failed verification unfinished.
            </li>
            <li>
              React Native 17.0.0, Expo 6.0.0, Flutter 11.0.0, Godot 4.0.0, KMP
              4.0.0, and MAUI 3.0.0 support external providers, preserving
              purchase identity and normalized verification errors, including
              unsupported receipt verification.
            </li>
            <li>
              React Native 17.0.0, Expo 6.0.0, and Flutter 11.0.0 name a
              community provider&apos;s store in init-failure messages, as they
              already did for Horizon and Amazon.
            </li>
            <li>
              <strong>React Native 17.0.0</strong>
              <ul>
                <li>
                  Preserves unknown Android renewal as <code>null</code>;
                  required Boolean hints do not establish cancellation or
                  entitlement.
                </li>
                <li>
                  Preserves normalized provider errors when opening subscription
                  management and delivers each repeated Apple purchase failure,
                  including failures during another product&apos;s background
                  error.
                </li>
                <li>
                  <code>getAvailablePurchases</code> honors{' '}
                  <code>includeSuspendedAndroid</code> and reports suspended
                  Play subscriptions through{' '}
                  <code>subscriptionBillingIssueListener</code>.
                </li>
              </ul>
            </li>
            <li>
              <strong>Godot 4.0.0</strong>
              <ul>
                <li>
                  Preserves Apple verification results and leaves unsupported
                  Local (Device) purchases unfinished.
                </li>
                <li>
                  <code>restore_purchases()</code> returns{' '}
                  <code>RestoreResult</code>, a <code>Types.VoidResult</code>{' '}
                  subtype with <code>code</code> and <code>error</code> on
                  failure; cancelling App Store restore reports{' '}
                  <code>user-cancelled</code> in the result and the{' '}
                  <code>purchase_error</code> signal (
                  <a
                    href="https://github.com/hyodotdev/openiap/issues/510"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    #510
                  </a>
                  ).
                </li>
                <li>
                  Android exports raise AGP to 8.9.1 and compile SDK to 36,
                  preserving newer versions and target SDK; use a compatible
                  Gradle wrapper (8.11.1+) and JDK 17 (
                  <a
                    href="https://github.com/hyodotdev/openiap/issues/511"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    #511
                  </a>
                  ).
                </li>
                <li>
                  Keeps Apple listeners when provider disconnection fails and
                  fixes iOS source builds with SwiftPM generators.
                </li>
                <li>
                  Never signals connection success after initialization fails.
                </li>
              </ul>
            </li>
          </ul>
          <h5>Integration notes</h5>
          <ul>
            <li>
              Follow the{' '}
              <Link to="/docs/guides/store-providers">
                Store provider guide
              </Link>{' '}
              to build a provider; provider-specific settings belong to its
              manifest or resources.
            </li>
            <li>
              The Amazon community package is an educational example; use the{' '}
              <Link to="/docs/setup/store/amazon">
                official Amazon integration
              </Link>{' '}
              for FireOS apps.
            </li>
            <li>
              Existing store aliases, legacy flags, and deprecated configuration
              paths remain supported; their{' '}
              <Link to="/docs/updates/migration#next-major">
                removal schedule
              </Link>{' '}
              moves to the following major releases.
            </li>
          </ul>
          <div
            style={{
              marginTop: '1rem',
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul>
              {COMMUNITY_PROVIDER_RELEASES.map((release) => (
                <li key={release.tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <strong>{getReleaseLabel(release)}</strong>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },
    {
      id: 'amazon-subscription-offers-2026-09-30',
      date: new Date('2026-09-30'),
      element: (
        <div key="amazon-subscription-offers-2026-09-30" style={noteCardStyle}>
          {AMAZON_OFFER_FIX_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="amazon-subscription-offers-2026-09-30" level="h4">
            September 30, 2026 - Amazon subscriptions report real prices and
            trials
          </AnchorLink>

          <p style={{ marginBottom: '1rem', color: 'var(--text-secondary)' }}>
            Paid Amazon plans no longer read as free trials, Vega OS reports the
            same offers as Fire OS, store-selection errors and deprecation
            warnings say what to do, and a debug build says thanks once after
            its first purchase. See{' '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/500"
              target="_blank"
              rel="noopener noreferrer"
            >
              PR #500
            </a>
            .
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Native packages</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>openiap-apple 3.6.1</strong> remembers, once per install,
              that the framework library showed its first-purchase notice.
            </li>
            <li>
              <strong>openiap-google 3.6.2</strong>
              <ul style={{ marginTop: '0.5rem', paddingLeft: '1.25rem' }}>
                <li>
                  Remembers, once per install, that the framework library showed
                  its first-purchase notice.
                </li>
                <li>
                  Amazon plans report their price in{' '}
                  <code>priceAmountMicros</code> instead of <code>0</code>,
                  which made a zero-price trial check read every paid plan as a
                  free trial.
                </li>
                <li>
                  Amazon prices with a decimal comma, such as{' '}
                  <code>9,99 €</code>, no longer read as 999 on a device set to
                  English.
                </li>
                <li>
                  The Gradle plugin links a flavor&apos;s store into its
                  unit-test and instrumented-test classpaths too; a Horizon test
                  run got the Play artifact next to the Horizon one.
                </li>
                <li>
                  Store-selection errors name a fix that works: build one store
                  per invocation, or pass an option&apos;s value inline (
                  <code>--name=value</code>).
                </li>
                <li>
                  <code>horizonEnabled</code> and{' '}
                  <code>openiapPlatform=none</code> warn that the next major
                  release removes them; see{' '}
                  <Link to="/docs/updates/migration#next-major">Migration</Link>
                  .
                </li>
                <li>
                  The <code>openiap: store=…</code> line and the deprecation
                  warnings print at Gradle&apos;s quiet level, so Flutter&apos;s{' '}
                  <code>-q</code> builds show them, and a script that captures{' '}
                  <code>./gradlew -q</code> output sees them too.
                </li>
                <li>
                  <code>fireOsEnabled=true</code> is no longer deprecated in
                  openiap-google, react-native-iap, and flutter_inapp_purchase;
                  it declares a Fire OS build and wins over the connected debug
                  device.
                </li>
              </ul>
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <p style={{ fontSize: '0.9rem' }}>
            Every library below ships openiap-google 3.6.2 and openiap-apple
            3.6.1. React Native, Expo, and Flutter also ship
            openiap-google&apos;s store resolver, with the same errors and
            warnings.
          </p>
          <p style={{ fontSize: '0.9rem' }}>
            In a debug build, the first purchase that finishes prints a short
            thank-you to the debug console (React Native DevTools for
            react-native-iap), with a link to star the repository and an
            invitation to list your app on the{' '}
            <Link to="/showcase">showcase</Link>. It prints once per install,
            never in a release build or a test run, and nothing leaves the
            device. kmp-iap and maui-iap print it on Android only: their iOS
            side has no reliable sign that the app is a debug build. Nothing
            prints on Vega OS, which has no store for the once-per-install flag.
          </p>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>react-native-iap 16.7.2</strong>
              <ul style={{ marginTop: '0.5rem', paddingLeft: '1.25rem' }}>
                <li>
                  Vega OS subscriptions report their billing period and, when
                  the customer is eligible, a <code>free-trial</code> offer, as
                  Fire OS does.
                </li>
                <li>
                  Seven legacy Android fields on the raw{' '}
                  <code>NitroProduct</code> type, which{' '}
                  <code>fetchProducts</code> already drops, are deprecated for
                  removal in the next major release; read{' '}
                  <code>subscriptionOffers</code> or <code>discountOffers</code>{' '}
                  instead.
                </li>
              </ul>
            </li>
            <li>
              <strong>expo-iap 5.8.2</strong>
              <ul style={{ marginTop: '0.5rem', paddingLeft: '1.25rem' }}>
                <li>
                  Vega OS subscriptions report their billing period and
                  free-trial offer, as in react-native-iap.
                </li>
                <li>
                  <code>modules.horizon</code> and the{' '}
                  <code>EXPO_IAP_FIREOS</code>, <code>EXPO_IAP_VEGA</code>,{' '}
                  <code>EXPO_IAP_ONSIDE</code>, and{' '}
                  <code>EXPO_IAP_HORIZON</code> environment flags warn that
                  expo-iap 6.0.0 removes them; see{' '}
                  <Link to="/docs/updates/migration#next-major">Migration</Link>{' '}
                  for each replacement.
                </li>
                <li>
                  <code>modules.amazon.fireOS</code> is no longer deprecated,
                  and declaring Fire OS with it or{' '}
                  <code>EXPO_IAP_FIREOS=1</code> turns off Vega auto-detection.
                </li>
                <li>
                  A hand-written root <code>manifest.toml</code> no longer draws
                  a warning on every prebuild.
                </li>
              </ul>
            </li>
            <li>
              <strong>maui-iap 2.6.2</strong>
              <ul style={{ marginTop: '0.5rem', paddingLeft: '1.25rem' }}>
                <li>
                  <code>OpenIapAndroidStore</code> warns (
                  <code>OPENIAP0001</code>) that the next major release removes
                  it.
                </li>
                <li>
                  An <code>OpenIapAndroidStore</code> value that disagrees with{' '}
                  <code>OpenIapStore</code> fails the build, as a legacy flag
                  does in Gradle; <code>OpenIapStore=auto</code> defers to it
                  instead.
                </li>
              </ul>
            </li>
            <li>
              <strong>godot-iap 3.6.2</strong>
              <ul style={{ marginTop: '0.5rem', paddingLeft: '1.25rem' }}>
                <li>
                  Release exports carry <code>res://iapkit.cfg</code> again;
                  3.6.0 and 3.6.1 left it out.
                </li>
                <li>
                  <code>types.gd</code>, regenerated in{' '}
                  @hyodotdev/openiap-client-protocol 0.1.1, loads beside a
                  project autoload or <code>class_name</code> that reuses one of
                  its enum names, such as <code>IapStore</code>.
                </li>
                <li>
                  On Apple, <code>restore_purchases()</code> and{' '}
                  <code>sync_ios()</code> wait up to five minutes, as
                  Apple&apos;s other system sheets do, because{' '}
                  <code>AppStore.sync()</code> can ask the player to sign in.
                </li>
              </ul>
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Protocols</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>@hyodotdev/openiap-commerce-protocol 0.3.1</strong>
              <ul style={{ marginTop: '0.5rem', paddingLeft: '1.25rem' }}>
                <li>
                  Providers answer <code>UNSUPPORTED_PROFILE</code> for an
                  operation outside their declared profiles, and{' '}
                  <code>bindPurchase</code> answers{' '}
                  <code>UNSUPPORTED_STORE</code> for a store they do not
                  integrate instead of <code>bound: false</code>.
                </li>
                <li>
                  Removes the <code>PURCHASE_NOT_FOUND</code> and{' '}
                  <code>CONFLICT</code> error codes, which no operation
                  declared.
                </li>
                <li>
                  <code>active</code> now means a currently entitling
                  subscription; access granted without one appears only in{' '}
                  <code>entitlements</code>.
                </li>
              </ul>
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Tooling</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>@hyodotdev/openiap 0.1.1</strong>
              <ul style={{ marginTop: '0.5rem', paddingLeft: '1.25rem' }}>
                <li>
                  <code>doctor</code> reads <code>openiapStore</code> pins and
                  their aliases alongside the store flags, and reports store
                  values the build would reject.
                </li>
                <li>
                  Its fixes name <code>openiapStore</code> instead of the
                  deprecated flags.
                </li>
                <li>
                  The <code>init</code> brief ends with a note that lets your
                  coding assistant mention the showcase and feedback channels
                  once, and not star, post, or submit anything unless you ask.
                </li>
              </ul>
            </li>
          </ul>

          <div
            style={{
              marginTop: '1rem',
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul>
              {AMAZON_OFFER_FIX_RELEASES.map((release) => (
                <li key={release.tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <strong>{getReleaseLabel(release)}</strong>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },
    {
      id: 'minified-release-builds-2026-09-26',
      date: new Date('2026-09-26'),
      element: (
        <div key="minified-release-builds-2026-09-26" style={noteCardStyle}>
          {MINIFIED_RELEASE_BUILD_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="minified-release-builds-2026-09-26" level="h4">
            September 26, 2026 - Minified release builds keep billing working
          </AnchorLink>

          <p style={{ marginBottom: '1rem', color: 'var(--text-secondary)' }}>
            Android release builds shrunk with R8 no longer lose billing
            features on any store, and no ProGuard rules are needed in your app.
            See{' '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/490"
              target="_blank"
              rel="noopener noreferrer"
            >
              PR #490
            </a>
            .
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Native packages</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>openiap-google 3.6.1</strong>
              <ul style={{ marginTop: '0.5rem', paddingLeft: '1.25rem' }}>
                <li>
                  Fixes minified Horizon builds that failed on{' '}
                  <code>javax.annotation.Nullable</code>.
                </li>
                <li>
                  Preserves the Amazon Appstore SDK classes and fields used by
                  reflection, so purchases work in release builds.
                </li>
                <li>
                  Preserves Play Billing support for External Payments, Billing
                  Choice, external links, user choice billing, automatic
                  reconnection, and <code>isSuspended</code> after R8 shrinking.
                </li>
                <li>
                  <code>OpenIapStore.enableBillingProgram</code> takes effect in
                  release builds; Horizon and Amazon ignore it with a warning.
                </li>
              </ul>
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>react-native-iap 16.7.1</strong> -{' '}
              <code>enableBillingProgramAndroid</code> takes effect in release
              builds, and user choice billing events keep{' '}
              <code>originalExternalTransactionId</code> and{' '}
              <code>productDetailsAndroid</code>.
            </li>
            <li>
              <strong>kmp-iap 3.6.1</strong> - fixes minified Horizon and Amazon
              release builds, which failed on Play Billing classes those stores
              don&apos;t ship or could not start billing.
            </li>
          </ul>

          <div
            style={{
              marginTop: '1rem',
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul>
              {MINIFIED_RELEASE_BUILD_RELEASES.map((release) => (
                <li key={release.tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <strong>{getReleaseLabel(release)}</strong>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },
    {
      id: 'build-time-store-resolution-2026-09-26',
      date: new Date('2026-09-26'),
      element: (
        <div key="build-time-store-resolution-2026-09-26" style={noteCardStyle}>
          {BUILD_TIME_STORE_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="build-time-store-resolution-2026-09-26" level="h4">
            September 26, 2026 - Your connected device picks the store now
          </AnchorLink>

          <p style={{ marginBottom: '1rem', color: 'var(--text-secondary)' }}>
            Every framework now resolves the Android store at build time with
            one shared rule: an explicit <code>openiapStore</code> pin, a store
            flavor in the Gradle task, the Quest or Fire device plugged in on
            debug builds, otherwise Play. No more per-framework flags. Only
            debug builds follow the device, so pin release builds; conflicting
            signals fail the build instead of shipping the wrong billing SDK.
            See{' '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/482"
              target="_blank"
              rel="noopener noreferrer"
            >
              PR #482
            </a>{' '}
            and the{' '}
            <a
              href="https://medium.com/hyodotdev/your-test-device-picks-the-store-now-not-your-config-flags-560dfd3dc89d"
              target="_blank"
              rel="noopener noreferrer"
            >
              announcement post
            </a>
            .
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Native packages</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>openiap-google 3.6.0</strong>
              <ul style={{ marginTop: '0.5rem', paddingLeft: '1.25rem' }}>
                <li>
                  Ships the shared <code>openiap-store.gradle</code> resolver
                  and the <code>io.github.hyochan.openiap</code> Gradle plugin.
                </li>
                <li>
                  Amazon subscriptions add a free-trial offer when the customer
                  is eligible for one.
                </li>
                <li>
                  Horizon purchases from the durable cache survive{' '}
                  <code>SERVICE_UNAVAILABLE</code>, and errors name the actual
                  store.
                </li>
                <li>
                  Drops <code>BuildConfig.OPENIAP_SPEC_VERSION</code>.
                </li>
              </ul>
            </li>
            <li>
              <strong>openiap-apple 3.6.0</strong> - adds{' '}
              <code>OpenIapVersion.clientProtocolVersion</code>;{' '}
              <code>specVersion</code> stays as a deprecated alias until client
              protocol 1.0.0.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>
                react-native-iap 16.7.0, expo-iap 5.8.0, and
                flutter_inapp_purchase 10.7.0
              </strong>{' '}
              - run the same shared resolver. Expo&apos;s{' '}
              <code>modules.horizon</code> and{' '}
              <code>modules.amazon.fireOS</code> still pin but are deprecated;
              move the pin to <code>ORG_GRADLE_PROJECT_openiapStore</code>.
            </li>
            <li>
              <strong>expo-iap 5.8.0</strong> - also recognizes a Vega project
              without an enable flag, and the config plugin logs to stderr, so
              tools that print the Expo config as JSON get clean output.
            </li>
            <li>
              <strong>flutter_inapp_purchase 10.7.0</strong> - also stops
              logging Android purchase tokens.
            </li>
            <li>
              <strong>kmp-iap 3.6.0</strong> - gains a{' '}
              <code>Store.HORIZON</code> entry, which Horizon builds now report
              instead of <code>PLAY_STORE</code>, so add the branch if you
              switch exhaustively over <code>Store</code>.
            </li>
            <li>
              <strong>godot-iap 3.6.0</strong> - adds the{' '}
              <code>openiap/android_store</code> export option (
              <code>auto</code> follows the debug device) and{' '}
              <code>openiap/horizon_app_id</code>. Release exports leave{' '}
              <code>res://iapkit.cfg</code> out of the bundle, so a game that
              ships its IAPKit key there loses it;{' '}
              <Link to="/docs/setup/framework/godot#iapkit-cfg-release-export">
                see the fix
              </Link>
              .
            </li>
            <li>
              <strong>maui-iap 2.6.0</strong>
              <ul style={{ marginTop: '0.5rem', paddingLeft: '1.25rem' }}>
                <li>
                  Links one store&apos;s AAR per build. NuGet resolves
                  dependencies at restore time, so every build also carries Play
                  Services, DataTransport, and kotlinx-serialization-json
                  regardless of store.
                </li>
                <li>
                  Fixes duplicate <code>androidx.fragment</code> classes when an
                  app also references current Google Play Services bindings.
                </li>
              </ul>
            </li>
          </ul>

          <div
            style={{
              marginTop: '1rem',
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul>
              {BUILD_TIME_STORE_RELEASES.map((release) => (
                <li key={release.tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <strong>{getReleaseLabel(release)}</strong>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },
    {
      id: 'framework-build-play-offers-2026-09-20',
      date: new Date('2026-09-20'),
      element: (
        <div key="framework-build-play-offers-2026-09-20" style={noteCardStyle}>
          {FRAMEWORK_PLAY_FIX_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="framework-build-play-offers-2026-09-20" level="h4">
            September 20, 2026 - Framework build fixes and Play offer imports
          </AnchorLink>

          <p style={{ marginBottom: '1rem', color: 'var(--text-secondary)' }}>
            IAPKit now imports active Google Play subscription offers across
            base plans and clears stale offers for inactive subscriptions. When
            a discount amount cannot be calculated exactly, the phase stays paid
            instead of becoming a free trial. See{' '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/461"
              target="_blank"
              rel="noopener noreferrer"
            >
              PR #461
            </a>
            .
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>react-native-iap 16.6.2 and expo-iap 5.6.3</strong> - fix
              debug logger TypeScript errors in apps without Node.js global
              types (
              <a
                href="https://github.com/hyodotdev/openiap/pull/474"
                target="_blank"
                rel="noopener noreferrer"
              >
                PR #474
              </a>
              ).
            </li>
            <li>
              <strong>react-native-iap 16.6.2</strong> - accepts Nitro Modules{' '}
              <code>&gt;=0.36.5</code>, including 0.37.x, without a peer
              dependency conflict (
              <a
                href="https://github.com/hyodotdev/openiap/pull/475"
                target="_blank"
                rel="noopener noreferrer"
              >
                PR #475
              </a>
              ).
            </li>
          </ul>

          <div
            style={{
              marginTop: '1rem',
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul>
              {FRAMEWORK_PLAY_FIX_RELEASES.map((release) => (
                <li key={release.tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <strong>{getReleaseLabel(release)}</strong>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },
    {
      id: 'godot-embed-report-2026-09-18',
      date: new Date('2026-09-18'),
      element: (
        <div key="godot-embed-report-2026-09-18" style={noteCardStyle}>
          {GODOT_EMBED_REPORT_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="godot-embed-report-2026-09-18" level="h4">
            September 18, 2026 - godot-iap reports what the iOS embed script did
          </AnchorLink>

          <p style={{ marginBottom: '1rem', color: 'var(--text-secondary)' }}>
            <code>fix_ios_embed.sh</code> only spoke when it removed a duplicate
            runtime, so a run that found nothing looked exactly like a run that
            never checked. It now names what the Embed Frameworks phase holds,
            so a clean run reads{' '}
            <code>
              Runtime embed check: no conflict among the embeds we could read:
              ...
            </code>{' '}
            and a plugin that never got embedded is absent from that list. An{' '}
            <code>.xcframework</code> whose iOS slice it cannot resolve is
            called out separately, since that is where a second runtime could
            hide.
          </p>

          <p style={{ marginBottom: '1rem', color: 'var(--text-secondary)' }}>
            Two runs that reported success while changing nothing now fail
            instead. Framework references missing from the Xcode project exit
            non-zero and leave the project file alone, rather than warning on
            stdout and writing a half-patched file. A <code>PYTHON_BIN</code>{' '}
            that is not a Python 3 interpreter is rejected, rather than
            swallowing the script and exiting zero.
          </p>

          <p style={{ marginBottom: '1rem', color: 'var(--text-secondary)' }}>
            A normal run patches the project exactly as 3.5.1 did.
          </p>

          <h5 style={{ margin: '1rem 0 0.5rem 0' }}>Package Releases</h5>
          <ul>
            {GODOT_EMBED_REPORT_RELEASES.map((release) => (
              <li key={release.tag}>
                <a
                  href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <strong>{getReleaseLabel(release)}</strong>
                </a>
              </li>
            ))}
          </ul>
        </div>
      ),
    },
    {
      id: 'iapkit-unknown-reason-fail-closed-2026-09-18',
      date: new Date('2026-09-18'),
      element: (
        <div
          key="iapkit-unknown-reason-fail-closed-2026-09-18"
          style={noteCardStyle}
        >
          <AnchorLink
            id="iapkit-unknown-reason-fail-closed-2026-09-18"
            level="h4"
          >
            September 18, 2026 - Unknown Apple transaction reasons now verify as
            invalid
          </AnchorLink>

          <p style={{ marginBottom: '1rem', color: 'var(--text-secondary)' }}>
            IAPKit now returns <code>UNKNOWN</code> (<code>isValid: false</code>
            ) for a verified Apple transaction whose{' '}
            <code>transactionReason</code> it does not recognize, instead of
            inheriting the absent-reason grant. Revoked and expired transactions
            still map to <code>CANCELED</code> and <code>EXPIRED</code> first,
            and receipts with no reason at all behave exactly as before.
          </p>

          <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
            No action required: Apple sends only <code>PURCHASE</code> and{' '}
            <code>RENEWAL</code> today, so no live receipt changes state. If
            Apple adds a value later, affected receipts report invalid until
            IAPKit ships the mapping. No SDK update is needed — the change is
            already live on hosted IAPKit. See{' '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/472"
              target="_blank"
              rel="noopener noreferrer"
            >
              PR #472
            </a>
            .
          </p>
        </div>
      ),
    },
    {
      id: 'amazon-purchase-dialog-2026-09-15',
      date: new Date('2026-09-15'),
      element: (
        <div key="amazon-purchase-dialog-2026-09-15" style={noteCardStyle}>
          {AMAZON_DIALOG_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="amazon-purchase-dialog-2026-09-15" level="h4">
            September 15, 2026 - Amazon purchase dialog, and iOS rejection
            messages
          </AnchorLink>

          <p style={{ marginBottom: '1rem', color: 'var(--text-secondary)' }}>
            Fixes the Fire OS purchase dialog never appearing (
            <a
              href="https://github.com/hyodotdev/openiap/issues/460"
              target="_blank"
              rel="noopener noreferrer"
            >
              #460
            </a>
            {', '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/462"
              target="_blank"
              rel="noopener noreferrer"
            >
              #462
            </a>
            ) and iOS rejections losing their message (
            <a
              href="https://github.com/hyodotdev/openiap/issues/463"
              target="_blank"
              rel="noopener noreferrer"
            >
              #463
            </a>
            {', '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/464"
              target="_blank"
              rel="noopener noreferrer"
            >
              #464
            </a>
            ).
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Native packages</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>openiap-google 3.5.2</strong> - registers with the Amazon
              Appstore SDK at process start. The SDK installs its lifecycle
              callbacks inside the first <code>registerListener</code> call and
              launches the purchase Activity only from an Activity it has seen
              resume, so registering in <code>initConnection</code> parked the
              purchase until the next <code>onResume</code>: no dialog, then a
              300s timeout. Also notifies listeners when a live billing
              connection drops.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>react-native-iap 16.6.1</strong> - picks up the Amazon fix
              and clears its cached connection flag when the billing service
              drops.
            </li>
            <li>
              <strong>expo-iap 5.6.2</strong> - restores <code>message</code>{' '}
              and <code>debugMessage</code> on iOS rejections. Expo appends a
              source location to a rejected function&apos;s message, which made
              the error envelope fail to parse, so a plain cancel arrived as{' '}
              <code>user-cancelled</code> with{' '}
              <code>&quot;Failed to request purchase&quot;</code> and read like
              an outage.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              Passing an Activity to <code>registerListener</code> changes
              nothing: the SDK calls <code>getApplicationContext()</code> on
              whatever it is given. The fix is when registration happens, not
              what it is handed.
            </li>
            <li>
              Amazon App Tester cannot show this. It answers over its own
              service intents and never reaches the pipeline that launches the
              Appstore&apos;s purchase Activity, so a purchase can pass in the
              sandbox and present no dialog on the live store.
            </li>
            <li>
              <code>react-native-iap</code> was never affected by the iOS
              message loss; its bridge is Nitro and it extracts the payload with
              a balanced-brace scan.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
          <ul>
            {AMAZON_DIALOG_RELEASES.map((release) => (
              <li key={release.tag}>
                <a
                  href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <strong>{getReleaseLabel(release)}</strong>
                </a>
              </li>
            ))}
          </ul>
        </div>
      ),
    },
    {
      id: 'godot-runtime-embed-2026-09-17',
      date: new Date('2026-09-17'),
      element: (
        <div key="godot-runtime-embed-2026-09-17" style={noteCardStyle}>
          {GODOT_RUNTIME_EMBED_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="godot-runtime-embed-2026-09-17" level="h4">
            September 17, 2026 - godot-iap installs beside other SwiftGodot
            plugins
          </AnchorLink>

          <p style={{ marginBottom: '1rem', color: 'var(--text-secondary)' }}>
            An iOS export containing godot-iap and any other SwiftGodot-based
            plugin failed to build. Both ask Godot to embed a runtime that
            installs as <code>Frameworks/SwiftGodotRuntime.framework</code>.
            godot-iap ships it as a <code>.framework</code>; a plugin shipping
            it as an <code>.xcframework</code> installs that same bundle name
            from its iOS slice. Godot embeds each GDExtension dependency without
            checking where it lands, so Xcode stopped with{' '}
            <code>Multiple commands produce</code>.
          </p>

          <p style={{ marginBottom: '1rem', color: 'var(--text-secondary)' }}>
            <code>fix_ios_embed.sh</code> now drops its own runtime entry when
            another add-on already embeds that bundle, and leaves the other
            add-on&apos;s entry untouched. Installing godot-iap on its own is
            unchanged.
          </p>

          <Callout kind="important" title="Match your SwiftGodot versions">
            <p style={{ margin: 0 }}>
              Every SwiftGodot runtime declares the install name{' '}
              <code>@rpath/SwiftGodotRuntime.framework/SwiftGodotRuntime</code>,
              so one is loaded and both plugins bind to it. That is fine while
              they were built against the same SwiftGodot; if the surviving
              runtime lacks a symbol the other plugin needs, that plugin aborts
              at launch with <code>Symbol not found</code>. godot-iap 3.5.1
              builds against SwiftGodot v0.79.0 - align your other plugin on the
              same release if you see that.
            </p>
          </Callout>

          <h5 style={{ margin: '1rem 0 0.5rem 0' }}>Package Releases</h5>
          <ul>
            {GODOT_RUNTIME_EMBED_RELEASES.map((release) => (
              <li key={release.tag}>
                <a
                  href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <strong>{getReleaseLabel(release)}</strong>
                </a>
              </li>
            ))}
          </ul>
        </div>
      ),
    },
    {
      id: 'commerce-protocol-0-3-0-2026-09-16',
      date: new Date('2026-09-16'),
      element: (
        <div key="commerce-protocol-0-3-0-2026-09-16" style={noteCardStyle}>
          <AnchorLink id="commerce-protocol-0-3-0-2026-09-16" level="h4">
            September 16, 2026 - Commerce Protocol 0.3.0 renames the descriptor
            version member
          </AnchorLink>

          <p style={{ marginBottom: '1rem', color: 'var(--text-secondary)' }}>
            A capability descriptor, a store-event mapping table and a store
            facts table declare <code>commerceProtocolVersion</code> where they
            declared <code>specVersion</code>. OpenIAP governs two protocols, so
            a member named for &quot;the spec&quot; said nothing about which
            one. The value, its <code>MAJOR.MINOR</code> type, and every
            operation path are unchanged, and the wire protocol version stays{' '}
            <code>1.0</code>.
          </p>

          <Callout kind="important" title="Upgrade to read the new member">
            <p style={{ marginBottom: '0.5rem' }}>
              This is a breaking change to a required member, which is why it
              moves the package minor rather than the patch: a caret range on a
              0.x version would otherwise pull it in silently. Validators
              generated from <code>0.1.0</code> or <code>0.2.0</code> reject a
              descriptor carrying the new name, and their bundled conformance
              runner reads the old one.
            </p>
            <p style={{ margin: 0 }}>
              Upgrade and read <code>commerceProtocolVersion</code>. Do not keep
              a fallback to the old member: the specification is pre-1.0.0 and
              the rename is the whole migration.{' '}
              <a
                href="https://github.com/hyodotdev/openiap/blob/main/specs/commerce-protocol/SPEC.md"
                target="_blank"
                rel="noopener noreferrer"
              >
                SPEC.md
              </a>{' '}
              &sect;12 carries the migration note.
            </p>
          </Callout>

          <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
            The runnable examples moved with it. Version 0.2.0 shipped to npm
            without a release note; it is superseded by this release.
          </p>

          <h5 style={{ margin: '1rem 0 0.5rem 0' }}>Package Releases</h5>
          <ul>
            {COMMERCE_RENAME_RELEASES.map((release) => (
              <li key={release.tag}>
                <a
                  href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <strong>{getReleaseLabel(release)}</strong>
                </a>
              </li>
            ))}
          </ul>
        </div>
      ),
    },
    {
      id: 'spec-splits-into-two-protocols-2026-09-15',
      date: new Date('2026-09-15'),
      element: (
        <div
          key="spec-splits-into-two-protocols-2026-09-15"
          style={noteCardStyle}
        >
          <AnchorLink id="spec-splits-into-two-protocols-2026-09-15" level="h4">
            September 15, 2026 - &quot;Spec&quot; splits into the Client
            Protocol and the Commerce Protocol
          </AnchorLink>

          <p style={{ marginBottom: '1rem', color: 'var(--text-secondary)' }}>
            OpenIAP governs two protocols and nothing else. Each is published as
            its own npm package with its own version. The word &quot;spec&quot;
            is being retired as a name for anything else.
          </p>

          <dl style={{ marginBottom: '1rem' }}>
            <dt>
              <strong>Client Protocol</strong> &mdash;{' '}
              <code>@hyodotdev/openiap-client-protocol</code>
            </dt>
            <dd style={{ marginBottom: '0.75rem' }}>
              The purchase API an app calls. <code>openiap-apple</code>,{' '}
              <code>openiap-google</code>, and the six framework libraries
              (expo-iap, react-native-iap, flutter_inapp_purchase, kmp-iap,
              godot-iap, maui-iap) <strong>implement</strong> it. None of them
              defines it.
            </dd>
            <dt>
              <strong>Commerce Protocol</strong> &mdash;{' '}
              <code>@hyodotdev/openiap-commerce-protocol</code>
            </dt>
            <dd>
              The server-side contract for purchase verification, entitlements,
              and lifecycle events. Any backend may implement it. IAPKit is one
              such implementation: it serves every profile and both bindings,
              and publishes its per-store gaps in its capability descriptor.
            </dd>
          </dl>

          <Callout kind="important" title="What changes for you">
            <p style={{ marginBottom: '0.5rem' }}>
              A version like <code>3.4.0</code> that used to be labelled
              &quot;OpenIAP Spec&quot; was the lowest release both{' '}
              <code>openiap-apple</code> and <code>openiap-google</code> had
              reached. It was never a protocol version. That number is retired:
              the Client Protocol is versioned on its own from{' '}
              <code>0.1.0</code>, and <code>openiap-apple</code> and{' '}
              <code>openiap-google</code> are now just package versions.
            </p>
            <p style={{ marginBottom: '0.5rem' }}>
              Schema deprecations now name a Client Protocol removal train. The
              three fields scheduled for removal read &quot;Scheduled for
              removal in client protocol 1.0.0&quot; instead of &quot;OpenIAP
              4.0&quot;; the fields and their replacements are unchanged;
              removal now lands with client protocol 1.0.0.
            </p>
            <p style={{ margin: 0 }}>
              The Commerce Protocol&apos;s capability descriptor, store-event
              mapping table and store facts table rename{' '}
              <code>specVersion</code> to <code>commerceProtocolVersion</code>.
              The value, the type and every operation path are unchanged, and
              SPEC.md &sect;12 carries the migration note. Upgrade and read the
              new member; the specification is pre-1.0.0, so there is no
              fallback to keep.
            </p>
            <p style={{ margin: 0 }}>
              The <code>X-OpenIAP-Spec</code> request header is removed. It was
              optional telemetry that IAPKit only wrote to a log line, and
              nothing ever branched on it, so verification is unaffected. The
              package side shipped in the{' '}
              <Link to="/docs/updates/releases#build-time-store-resolution-2026-09-26">
                September 26 releases
              </Link>
              : <strong>openiap-apple 3.6.0</strong> renames{' '}
              <code>OpenIapVersion.specVersion</code> to{' '}
              <code>OpenIapVersion.clientProtocolVersion</code> and keeps{' '}
              <code>specVersion</code> as a deprecated alias until client
              protocol 1.0.0, and <strong>openiap-google 3.6.0</strong> drops{' '}
              <code>BuildConfig.OPENIAP_SPEC_VERSION</code>.{' '}
              <strong>flutter_inapp_purchase 10.7.0</strong>,{' '}
              <strong>kmp-iap 3.6.0</strong>, and{' '}
              <strong>maui-iap 2.6.0</strong> carry the regenerated deprecation
              messages that name the client protocol 1.0.0 removal train.
            </p>
          </Callout>

          <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
            Current versions are listed on{' '}
            <Link to="/docs/updates/versions#client-protocol">Versions</Link>,
            and the server-side contract has its own{' '}
            <Link to="/protocols/commerce">Commerce Protocol</Link> section.
          </p>
        </div>
      ),
    },
    {
      id: 'openiap-cli-and-protocols-2026-09-11',
      date: new Date('2026-09-11'),
      element: (
        <div key="openiap-cli-and-protocols-2026-09-11" style={noteCardStyle}>
          {OPENIAP_TOOLING_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
          <AnchorLink id="openiap-cli-and-protocols-2026-09-11" level="h4">
            September 11, 2026 - OpenIAP CLI and protocol packages
          </AnchorLink>

          <p style={{ marginBottom: '1rem', color: 'var(--text-secondary)' }}>
            Connect an app, paywall, commerce service, or data product to
            OpenIAP with an implementation brief for your coding assistant.
            Install the client and server contracts independently (
            <a
              href="https://github.com/hyodotdev/openiap/pull/448"
              target="_blank"
              rel="noopener noreferrer"
            >
              PR #448
            </a>
            ).
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Common changes</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            {OPENIAP_TOOLING_CHANGES.map((release) => (
              <li key={release.tag}>
                <strong>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {getReleaseLabel(release)}
                  </a>
                </strong>{' '}
                - {release.description}
              </li>
            ))}
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Shared spec and native packages
          </h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>openiap-google 3.5.1</strong> - identifies the linked
              Amazon or Horizon store when <code>initConnection()</code> fails;
              framework SDKs preserve that diagnostic.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>react-native-iap 16.6.0 / expo-iap 5.6.0</strong> - export{' '}
              <code>getUserFriendlyErrorMessage()</code> for known error codes
              while retaining developer diagnostics in{' '}
              <code>error.message</code>; Expo also exports{' '}
              <code>isUserCancelledError()</code>.
            </li>
            <li>
              <strong>react-native-iap 16.6.0</strong> - fixes{' '}
              <code>finishTransaction()</code> for restored iOS purchases when
              the bridge cache is empty.
            </li>
            <li>
              <strong>flutter_inapp_purchase 10.6.1</strong> - constrains the{' '}
              <code>platform</code> dependency to preserve its existing API and
              Dart 3.0 compatibility.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              Requires Node.js 20+; run <code>npx @hyodotdev/openiap</code> to
              choose a role, then give the printed brief to your coding
              assistant.
            </li>
            <li>
              Run <code>npx @hyodotdev/openiap doctor --json</code> for local
              diagnostics; commands only read files and cannot verify device or
              store-account state.
            </li>
            <li>
              Client Protocol npm versions are independent of native SDK
              compatibility; Commerce Protocol 0.1.0 implements protocol 1.0.
            </li>
          </ul>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{ margin: 0, paddingLeft: '1.25rem', fontSize: '0.9rem' }}
            >
              {OPENIAP_TOOLING_RELEASES.map((release) => (
                <li key={release.tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {getReleaseLabel(release)}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },
    {
      id: 'android-gradle-compatibility-2026-09-07',
      date: new Date('2026-09-07'),
      element: (
        <div
          key="android-gradle-compatibility-2026-09-07"
          style={noteCardStyle}
        >
          <AnchorLink id="android-gradle-compatibility-2026-09-07" level="h4">
            September 7, 2026 - react-native-iap 16.5.1 / expo-iap 5.5.1: AGP 9
            compatibility
          </AnchorLink>

          <p style={{ marginBottom: '1rem', color: 'var(--text-secondary)' }}>
            Android library builds now support AGP 9&apos;s built-in Kotlin
            while retaining the Kotlin Android plugin on AGP 8 and AGP 9 opt-out
            projects (
            <a
              href="https://github.com/hyodotdev/openiap/pull/438"
              target="_blank"
              rel="noopener noreferrer"
            >
              PR #438
            </a>
            ).
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>react-native-iap 16.5.1</strong> - fixes missing
              Nitro-generated Kotlin classes and native build and packaging
              errors with the AGP 9 DSL.
            </li>
            <li>
              <strong>expo-iap 5.5.1</strong> - fixes compilation of the logging
              helper when Android BuildConfig generation is disabled by default.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              Upgrading a whole app to AGP 9 also requires compatible React
              Native, Expo, Nitro, and other Gradle plugins.
            </li>
            <li>
              Both packages now deprecate <code>kitApi.status()</code> and{' '}
              <code>kitApi.entitlements()</code> compatibility reads; new
              account reads must authenticate the user on a developer backend
              and use the secret-only IAPKit <code>/v2</code> endpoints.
            </li>
          </ul>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              {androidGradleCompatibilityReleases.map(([label, tag]) => (
                <li key={tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },

    // September 3, 2026 - Android IAP opt-out for Apple-only Flutter apps
    {
      id: 'android-iap-opt-out-2026-09-03',
      date: new Date('2026-09-03'),
      element: (
        <div key="android-iap-opt-out-2026-09-03" style={noteCardStyle}>
          <AnchorLink id="android-iap-opt-out-2026-09-03" level="h4">
            September 3, 2026 - Android IAP opt-out
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Flutter apps that ship in-app purchases only on Apple platforms can
            now drop every Android store SDK from the build.
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>flutter_inapp_purchase 10.6.0</strong> - adds the{' '}
              <code>openiapPlatform=none</code> Android opt-out, which keeps the
              plugin registered with a no-op implementation while excluding
              OpenIAP Google, Play Billing, Horizon, and Amazon IAP dependencies
              and the billing manifest entries they supply (
              <a
                href="https://github.com/hyodotdev/openiap/pull/422"
                target="_blank"
                rel="noopener noreferrer"
              >
                PR #422
              </a>
              ).
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              Set <code>openiapPlatform=none</code> in{' '}
              <code>android/gradle.properties</code> and run{' '}
              <code>flutter clean</code> before rebuilding. Omit the property to
              keep Google Play as the default.
            </li>
            <li>
              On such a build <code>initConnection()</code> returns{' '}
              <code>false</code> and Android store operations report{' '}
              <code>ErrorCode.IapNotAvailable</code>.
            </li>
            <li>
              The opt-out cannot be combined with <code>horizonEnabled</code> or{' '}
              <code>fireOsEnabled</code>; disable both legacy store flags first,
              or the Android build fails.
            </li>
          </ul>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              {androidIapOptOutReleases.map(([label, tag]) => (
                <li key={tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },

    // August 31, 2026 - Purchase lifecycle and Horizon verification
    {
      id: 'purchase-lifecycle-horizon-verification-2026-08-31',
      date: new Date('2026-08-31'),
      element: (
        <div
          key="purchase-lifecycle-horizon-verification-2026-08-31"
          style={noteCardStyle}
        >
          <AnchorLink
            id="purchase-lifecycle-horizon-verification-2026-08-31"
            level="h4"
          >
            August 31, 2026 - Purchase lifecycle and Horizon verification
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Purchase delivery now stays stable across initialization and
            reconnect cycles, and Meta Horizon purchases can be verified through
            IAPKit without being treated as Google Play receipts. Failed or
            invalid verification leaves the transaction unfinished for a safe
            retry.
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Shared spec and native packages
          </h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>
                OpenIAP Spec 3.4.0, openiap-apple 3.4.0, and openiap-google
                3.5.0
              </strong>{' '}
              - add an explicit Horizon IAPKit payload across the shared
              contract; the Horizon Android module resolves the Meta user before
              verification (
              <a
                href="https://github.com/hyodotdev/openiap/pull/412"
                target="_blank"
                rel="noopener noreferrer"
              >
                PR #412
              </a>
              ).
            </li>
            <li>
              <strong>openiap-google 3.5.0</strong> - restores purchase and
              error listeners after both successful and failed reconnect
              attempts (
              <a
                href="https://github.com/hyodotdev/openiap/pull/410"
                target="_blank"
                rel="noopener noreferrer"
              >
                PR #410
              </a>
              ).
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>react-native-iap 16.5.0</strong> - stabilizes iOS
              on-demand and Android explicit connection, replays bounded startup
              events, refreshes current catalog data, and preserves store errors
              (
              <a
                href="https://github.com/hyodotdev/openiap/pull/409"
                target="_blank"
                rel="noopener noreferrer"
              >
                PR #409
              </a>
              ), while forwarding the Horizon verification payload described
              above.
            </li>
            <li>
              <strong>
                expo-iap 5.5.0, flutter_inapp_purchase 10.5.0, godot-iap 3.5.0,
                kmp-iap 3.5.0, and OpenIap.Maui 2.5.0
              </strong>{' '}
              - expose Horizon IAPKit payloads; Flutter and KMP finish only
              verified transactions, leaving failed or invalid results available
              for retry.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              Android root API callers must call <code>initConnection()</code>{' '}
              before store operations. The React Native hook manages this
              lifecycle, while iOS connects on demand.
            </li>
            <li>
              The React Native hook reports <code>fetchProducts</code> failures
              to <code>onError</code> and rethrows them.{' '}
              <code>hasActiveSubscriptions</code> rejects query failures instead
              of returning <code>false</code>.
            </li>
          </ul>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              {purchaseLifecycleHorizonReleases.map(([label, tag]) => (
                <li key={tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },

    // August 29, 2026 - StoreKit toolchain compatibility
    {
      id: 'storekit-toolchain-compatibility-2026-08-29',
      date: new Date('2026-08-29'),
      element: (
        <div
          key="storekit-toolchain-compatibility-2026-08-29"
          style={noteCardStyle}
        >
          <AnchorLink
            id="storekit-toolchain-compatibility-2026-08-29"
            level="h4"
          >
            August 29, 2026 - StoreKit toolchain compatibility
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Xcode 26.4 builds no longer reference StoreKit symbols introduced in
            the Xcode 26.5 SDK. Purchase APIs and runtime behavior are unchanged
            (
            <a
              href="https://github.com/hyodotdev/openiap/issues/386"
              target="_blank"
              rel="noopener noreferrer"
            >
              issue #386
            </a>
            ;{' '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/387"
              target="_blank"
              rel="noopener noreferrer"
            >
              PR #387
            </a>
            ).
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Apple package</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>openiap-apple 3.3.1</strong> - gates billing-plan,
              commitment, pricing-term, and revocation symbols on Swift 6.3.2,
              the compiler bundled with Xcode 26.5. The Xcode 26.4-compatible
              JWS promotional-offer path remains available.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>
                react-native-iap 16.4.1, expo-iap 5.4.1, flutter_inapp_purchase
                10.4.1, godot-iap 3.4.1, kmp-iap 3.4.1, and OpenIap.Maui 2.4.1
              </strong>{' '}
              - select or bundle openiap-apple 3.3.1 so each Apple integration
              receives the corrected compiler guards.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Upgrade notes</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              Upgrade the affected framework package when building with Xcode
              26.4. No application code changes are required.
            </li>
          </ul>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              {storeKitToolchainReleases.map(([label, tag]) => (
                <li key={tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },

    // August 27, 2026 - Unified offer code redemption
    {
      id: 'unified-offer-code-redemption-2026-08-27',
      date: new Date('2026-08-27'),
      element: (
        <div
          key="unified-offer-code-redemption-2026-08-27"
          style={noteCardStyle}
        >
          <AnchorLink id="unified-offer-code-redemption-2026-08-27" level="h4">
            August 27, 2026 - Unified offer code redemption
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Apps can now open the current store&apos;s offer or promo code flow
            through one cross-platform <code>openRedeemOfferCode</code> API (
            <a
              href="https://github.com/hyodotdev/openiap/pull/384"
              target="_blank"
              rel="noopener noreferrer"
            >
              PR #384
            </a>
            ).
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Shared spec and native packages
          </h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>
                OpenIAP Spec 3.3.0, openiap-apple 3.3.0, and openiap-google
                3.4.0
              </strong>{' '}
              - define and implement the unified mutation. Apple opens the
              StoreKit redemption sheet and can return a verified purchase when
              the store reports one synchronously; Google Play opens its redeem
              page, while Amazon Appstore and Meta Horizon resolve{' '}
              <code>null</code> without launching a flow. Apple platforms
              without a redemption sheet report a{' '}
              <code>FeatureNotSupported</code> error.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>
                react-native-iap 16.4.0, expo-iap 5.4.0, flutter_inapp_purchase
                10.4.0, godot-iap 3.4.0, kmp-iap 3.4.0, and OpenIap.Maui 2.4.0
              </strong>{' '}
              - expose the same cross-platform operation and update their offer
              code examples to use it.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Migration notes</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              Replace <code>presentCodeRedemptionSheetIOS</code> and{' '}
              <code>openRedeemOfferCodeAndroid</code> with{' '}
              <code>openRedeemOfferCode</code>. The platform-specific methods
              are deprecated and scheduled for removal in OpenIAP 4.0.
            </li>
            <li>
              A successful presentation can still resolve <code>null</code>.
              Keep purchase listeners active and reconcile available purchases
              when the app resumes.
            </li>
          </ul>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              {unifiedOfferCodeReleases.map(([label, tag]) => (
                <li key={tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },

    // August 26, 2026 - react-native-iap 16.3.3 listener cleanup
    {
      id: 'react-native-iap-android-listener-isolation-2026-08-26',
      date: new Date('2026-08-26'),
      element: (
        <div
          key="react-native-iap-android-listener-isolation-2026-08-26"
          style={noteCardStyle}
        >
          <AnchorLink
            id="react-native-iap-android-listener-isolation-2026-08-26"
            level="h4"
          >
            August 26, 2026 - react-native-iap 16.3.3 listener cleanup
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Android purchase-update listener removal remains scoped to the
            registration being removed, protecting other transaction handlers.
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>react-native-iap 16.3.3</strong> - prevents failed or
              early shutdowns from leaving listeners unable to reattach, so
              purchase events resume after reconnecting (
              <a
                href="https://github.com/hyodotdev/openiap/issues/382"
                target="_blank"
                rel="noopener noreferrer"
              >
                issue #382
              </a>
              ;{' '}
              <a
                href="https://github.com/hyodotdev/openiap/pull/383"
                target="_blank"
                rel="noopener noreferrer"
              >
                PR #383
              </a>
              ).
            </li>
          </ul>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              {androidListenerIsolationReleases.map(([label, tag]) => (
                <li key={tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },

    // August 21, 2026 - Clearer purchase failures and safer logs
    {
      id: 'purchase-diagnostics-log-sanitization-2026-08-21',
      date: new Date('2026-08-21'),
      element: (
        <div
          key="purchase-diagnostics-log-sanitization-2026-08-21"
          style={noteCardStyle}
        >
          <AnchorLink
            id="purchase-diagnostics-log-sanitization-2026-08-21"
            level="h4"
          >
            August 21, 2026 - Clearer purchase failures and safer logs
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Subscription replacement failures now explain likely invalid Google
            Play replacement modes. Expo, React Native, and Godot logs also
            distinguish absent sensitive fields from redacted values.
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Shared spec and native packages
          </h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>openiap-google 3.3.2</strong> - adds caller-visible
              replacement-mode guidance to Play Billing{' '}
              <code>DEVELOPER_ERROR</code> responses while preserving the
              original Play message (
              <a
                href="https://github.com/hyodotdev/openiap/issues/371"
                target="_blank"
                rel="noopener noreferrer"
              >
                issue #371
              </a>
              ;{' '}
              <a
                href="https://github.com/hyodotdev/openiap/pull/373"
                target="_blank"
                rel="noopener noreferrer"
              >
                PR #373
              </a>
              ).
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>
                react-native-iap 16.3.2, expo-iap 5.3.2, and godot-iap 3.3.4
              </strong>{' '}
              - keep Android null values as null and omit iOS nil fields while
              continuing to mask present sensitive values (
              <a
                href="https://github.com/hyodotdev/openiap/issues/372"
                target="_blank"
                rel="noopener noreferrer"
              >
                issue #372
              </a>
              ).
            </li>
          </ul>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              {purchaseDiagnosticsReleases.map(([label, tag]) => (
                <li key={tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },

    // August 20, 2026 - Godot editor errors on Windows and Linux
    {
      id: 'godot-gdextension-platform-tags-2026-08-20',
      date: new Date('2026-08-20'),
      element: (
        <div
          key="godot-gdextension-platform-tags-2026-08-20"
          style={noteCardStyle}
        >
          <AnchorLink
            id="godot-gdextension-platform-tags-2026-08-20"
            level="h4"
          >
            August 20, 2026 - Godot editor errors on Windows and Linux
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            godot-iap 3.3.3 declares the Apple-only GDExtension with the key
            Godot actually reads, so Windows and Linux editors on Godot 4.8
            builds newer than dev3 skip it instead of logging a missing-library
            error on every project scan.
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>godot-iap 3.3.3</strong> - replaces{' '}
              <code>supported_platforms</code>, which is not part of the{' '}
              <code>.gdextension</code> format and never gated anything, with{' '}
              <code>include_tags</code> (
              <a
                href="https://github.com/hyodotdev/openiap/issues/366"
                target="_blank"
                rel="noopener noreferrer"
              >
                issue #366
              </a>
              ;{' '}
              <a
                href="https://github.com/hyodotdev/openiap/pull/367"
                target="_blank"
                rel="noopener noreferrer"
              >
                PR #367
              </a>
              ).
            </li>
            <li>
              Godot evaluates <code>include_tags</code> before searching{' '}
              <code>[libraries]</code> and skips the extension silently on
              platforms it does not cover.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              Engine support for <code>include_tags</code> (
              <a
                href="https://github.com/godotengine/godot/pull/121575"
                target="_blank"
                rel="noopener noreferrer"
              >
                godotengine/godot#121575
              </a>
              ) merged after 4.8-dev3. On 4.8-dev3 and older — including 4.3
              through 4.7 — the key is ignored, so the errors persist and the
              workaround in{' '}
              <Link to="/docs/setup/framework/godot#gdextension-non-apple-editor">
                Godot Setup
              </Link>{' '}
              still applies: rename <code>godot_iap.gdextension</code> while
              developing for Android on a non-Apple machine.
            </li>
            <li>
              Runtime behavior is unchanged on every released Godot version.
              Android keeps loading the AAR plugin, and iOS and macOS keep
              loading their frameworks.
            </li>
          </ul>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/godot-iap-3.3.3"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  godot-iap 3.3.3
                </a>
              </li>
            </ul>
          </div>
        </div>
      ),
    },

    // August 17, 2026 - Godot macOS StoreKit routing
    {
      id: 'godot-macos-storekit-routing-2026-08-17',
      date: new Date('2026-08-17'),
      element: (
        <div
          key="godot-macos-storekit-routing-2026-08-17"
          style={noteCardStyle}
        >
          <AnchorLink id="godot-macos-storekit-routing-2026-08-17" level="h4">
            August 17, 2026 - Godot macOS StoreKit routing
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            godot-iap 3.3.2 routes shared purchase APIs through StoreKit on
            macOS, eliminating false connections, empty catalogs, and
            unsupported purchase failures.
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>godot-iap 3.3.2</strong> - fixes macOS connection,
              catalog, purchase, restore, validation, subscription, storefront,
              verification, and subscription-management routing (
              <a
                href="https://github.com/hyodotdev/openiap/issues/353"
                target="_blank"
                rel="noopener noreferrer"
              >
                issue #353
              </a>
              ;{' '}
              <a
                href="https://github.com/hyodotdev/openiap/pull/354"
                target="_blank"
                rel="noopener noreferrer"
              >
                PR #354
              </a>
              ).
            </li>
            <li>
              Shared Apple calls now propagate native connection and URL-launch
              failures; explicitly iOS-named APIs stay iOS-only.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              Upgrade affected macOS projects to godot-iap 3.3.2 before relying
              on the shared purchase API surface.
            </li>
          </ul>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/godot-iap-3.3.2"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  godot-iap 3.3.2
                </a>
              </li>
            </ul>
          </div>
        </div>
      ),
    },

    // August 14, 2026 - Compatibility, conformance, and purchase safety
    {
      id: 'compatibility-conformance-purchase-safety-2026-08-14',
      date: new Date('2026-08-14'),
      element: (
        <div
          key="compatibility-conformance-purchase-safety-2026-08-14"
          style={noteCardStyle}
        >
          <AnchorLink
            id="compatibility-conformance-purchase-safety-2026-08-14"
            level="h4"
          >
            August 14, 2026 - Compatibility, conformance, and purchase safety
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            SDKs now tolerate future response metadata without accepting
            malformed purchase requests. This train also publishes the first
            versioned OpenIAP behavior suite and fixes Expo iOS lifecycle
            cleanup.
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Common changes</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              Response enums with a schema-defined neutral value now degrade
              safely when stores or IAPKit add a value. Unreadable optional
              response objects and rows are isolated, while required strict
              positions still fail (
              <a
                href="https://github.com/hyodotdev/openiap/issues/330"
                target="_blank"
                rel="noopener noreferrer"
              >
                issue #330
              </a>
              ).
            </li>
            <li>
              Request-authored enums, scalars, objects, and list elements fail
              closed. <code>all</code> remains valid for product queries only;
              purchase requests accept <code>in-app</code> or <code>subs</code>.
            </li>
            <li>
              Explicit Android offer SKUs and tokens are checked against fresh
              store metadata before billing, and branch-mismatched purchase
              options are rejected instead of ignored.
            </li>
            <li>
              IAPKit enforces its documented <code>/v1</code> response schema at
              runtime. Its MCP server adds typed product pagination,
              secret-key-only authentication, bounded sessions, and rate limits
              (
              <a
                href="https://github.com/hyodotdev/openiap/pull/331"
                target="_blank"
                rel="noopener noreferrer"
              >
                PR #331
              </a>
              ).
            </li>
            <li>
              Release artifacts have stronger SBOM completeness, exact
              tag-and-commit verification, and CRA reporting paths (
              <a
                href="https://github.com/hyodotdev/openiap/pull/336"
                target="_blank"
                rel="noopener noreferrer"
              >
                PR #336
              </a>
              ).
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Shared spec and native packages
          </h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>
                {getReleaseLabel(compatibilityConformanceReleases.spec)}
              </strong>{' '}
              gives every purchase verification result an <code>isValid</code>{' '}
              verdict and publishes a capability-bound behavior contract.
            </li>
            <li>
              <strong>
                {getReleaseLabel(compatibilityConformanceReleases.apple)}
              </strong>{' '}
              normalizes StoreKit errors and validates mutable purchase
              envelopes before store work begins.
            </li>
            <li>
              <strong>
                {getReleaseLabel(compatibilityConformanceReleases.google)}
              </strong>{' '}
              rejects invalid replacement modes, malformed offers, and tokens
              that are absent from current Play metadata. Pending Horizon
              subscriptions no longer grant an active entitlement.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>
                {getReleaseLabel(compatibilityConformanceReleases.reactNative)}
              </strong>
              ,{' '}
              <strong>
                {getReleaseLabel(compatibilityConformanceReleases.expo)}
              </strong>
              ,{' '}
              <strong>
                {getReleaseLabel(compatibilityConformanceReleases.flutter)}
              </strong>
              ,{' '}
              <strong>
                {getReleaseLabel(compatibilityConformanceReleases.godot)}
              </strong>
              , and{' '}
              <strong>
                {getReleaseLabel(compatibilityConformanceReleases.kmp)}
              </strong>{' '}
              enforce the same query-only <code>all</code> contract and
              fail-closed purchase inputs at their public and raw native
              boundaries.
            </li>
            <li>
              <strong>
                {getReleaseLabel(compatibilityConformanceReleases.expo)}
              </strong>{' '}
              serializes process-wide iOS listener teardown and replacement
              initialization to prevent a stale module from clearing a newer
              module&apos;s state (
              <a
                href="https://github.com/hyodotdev/openiap/issues/334"
                target="_blank"
                rel="noopener noreferrer"
              >
                issue #334
              </a>
              ).
            </li>
            <li>
              <strong>
                {getReleaseLabel(compatibilityConformanceReleases.godot)}
              </strong>{' '}
              can export a fresh Android source template without an
              editor-generated build-version file, and{' '}
              <strong>
                {getReleaseLabel(compatibilityConformanceReleases.maui)}
              </strong>{' '}
              emits diagnostics when it drops unreadable optional IAPKit rows or
              objects.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              Use <code>isValid</code> as the cross-store verification verdict;
              Horizon&apos;s legacy <code>success</code> field is deprecated for
              OpenIAP 4.0.
            </li>
            <li>
              <code>
                {`${compatibilityConformanceReleases.conformance.name}@${compatibilityConformanceReleases.conformance.version}`}
              </code>{' '}
              publishes behavior suite <code>1.0.0</code> for OpenIAP Spec{' '}
              <code>{compatibilityConformanceReleases.spec.version}</code>. The
              package patch fixes CLI and provenance publishing metadata without
              changing verdicts.
            </li>
            <li>
              IAPKit credential cards now contain long uploaded filenames and
              actions at narrow widths. The docs showcase also welcomes{' '}
              <a
                href="https://recordscanner.com/"
                target="_blank"
                rel="noopener noreferrer"
              >
                Record Scanner
              </a>
              .
            </li>
          </ul>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              {Object.values(compatibilityConformanceReleases).map(
                (release) => (
                  <li key={release.tag}>
                    <a
                      href={`https://github.com/hyodotdev/openiap/releases/tag/${release.tag}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {getReleaseLabel(release)}
                    </a>
                  </li>
                )
              )}
            </ul>
          </div>
        </div>
      ),
    },

    // August 12, 2026 - Store verification integrity and Amazon provenance
    {
      id: 'store-verification-integrity-amazon-provenance-2026-08-12',
      date: new Date('2026-08-12'),
      element: (
        <div
          key="store-verification-integrity-amazon-provenance-2026-08-12"
          style={noteCardStyle}
        >
          <AnchorLink
            id="store-verification-integrity-amazon-provenance-2026-08-12"
            level="h4"
          >
            August 12, 2026 - Store verification integrity and Amazon provenance
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Amazon verification now checks product identity and returns sandbox
            or production provenance across every SDK. Horizon now keeps the
            last confirmed purchase state when verification is ambiguous (
            <a
              href="https://github.com/hyodotdev/openiap/pull/313"
              target="_blank"
              rel="noopener noreferrer"
            >
              PR #313
            </a>
            ).
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Common changes</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              Hosted IAPKit requires explicit Amazon sandbox opt-in, records the
              verification environment, checks <code>expectedProductId</code>,
              and preserves authoritative state on non-authoritative failures (
              <a
                href="https://github.com/hyodotdev/openiap/issues/311"
                target="_blank"
                rel="noopener noreferrer"
              >
                issue #311
              </a>
              ).
            </li>
            <li>
              Horizon persists only explicit ownership results; ambiguous
              responses keep the last snapshot, and the background subscription
              reconciler and synthetic revenue events are removed (
              <a
                href="https://github.com/hyodotdev/openiap/issues/310"
                target="_blank"
                rel="noopener noreferrer"
              >
                issue #310
              </a>
              ).
            </li>
            <li>
              Purchase analytics include Amazon and Horizon, and wide dashboard
              content now scrolls inside its own container.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Shared spec and native packages
          </h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>OpenIAP Spec 3.2.0</strong> - adds optional{' '}
              <code>expectedProductId</code> input and optional verification{' '}
              <code>environment</code> output without breaking existing
              constructors.
            </li>
            <li>
              <strong>openiap-apple 3.2.0</strong> and{' '}
              <strong>openiap-google 3.3.0</strong> forward both fields; Fire OS
              also fetches a missing Amazon user ID before verification.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>react-native-iap 16.3.0</strong> - forwards Amazon product
              binding and provenance; its example finishes purchases only after
              verification succeeds.
            </li>
            <li>
              <strong>expo-iap 5.3.0</strong> - serializes overlapping purchase
              callbacks so remounts and reconnects cannot verify or finish one
              receipt twice.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              Enable{' '}
              <strong>Allow Amazon App Tester / RVS Cloud Sandbox</strong> in
              IAPKit before sending <code>sandbox: true</code>; production still
              requires the Amazon RVS shared secret.
            </li>
            <li>
              Grant access only when the verified product ID and environment
              match the request.
            </li>
            <li>
              Amazon uses <code>cancelDate</code> for lost access, creates no
              subscription rows, and infers no expiry from{' '}
              <code>renewalDate</code>; Horizon remains ownership-only.
            </li>
            <li>
              Self-hosted IAPKit deployments with historical Amazon or Horizon
              purchases should run{' '}
              <code>migrations:backfillPurchaseStatsStoreBuckets</code> after
              the base purchase-stats backfill.
            </li>
          </ul>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              {storeVerificationIntegrityReleases.map(([label, tag]) => (
                <li key={tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },

    // August 11, 2026 - Android subscription replacement R8 fix
    {
      id: 'subscription-replacement-r8-fix-2026-08-11',
      date: new Date('2026-08-11'),
      element: (
        <div
          key="subscription-replacement-r8-fix-2026-08-11"
          style={noteCardStyle}
        >
          <AnchorLink
            id="subscription-replacement-r8-fix-2026-08-11"
            level="h4"
          >
            August 11, 2026 - Android subscription replacement R8 fix
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Google Play subscription upgrades and downgrades now survive R8
            minification by using typed Billing 9.1 replacement parameters (
            <a
              href="https://github.com/hyodotdev/openiap/pull/309"
              target="_blank"
              rel="noopener noreferrer"
            >
              PR #309
            </a>
            ).
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Shared spec and native packages
          </h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>openiap-google 3.2.3</strong> - replaces reflection with
              typed Billing calls while preserving all seven replacement modes,
              resolving{' '}
              <a
                href="https://github.com/hyodotdev/openiap/issues/307"
                target="_blank"
                rel="noopener noreferrer"
              >
                issue #307
              </a>
              .
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              Existing <code>subscriptionProductReplacementParams</code> calls
              need no changes; remove any OpenIAP-specific broad Billing keep
              rule after validating a minified release build.
            </li>
          </ul>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              {subscriptionReplacementR8Releases.map(([label, tag]) => (
                <li key={tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },

    // August 10, 2026 - Store API follow-up hardening
    {
      id: 'store-api-follow-up-hardening-2026-08-10',
      date: new Date('2026-08-10'),
      element: (
        <div
          key="store-api-follow-up-hardening-2026-08-10"
          style={noteCardStyle}
        >
          <AnchorLink id="store-api-follow-up-hardening-2026-08-10" level="h4">
            August 10, 2026 - Store API follow-up hardening
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Fixes promoted-purchase races, Android Activity ownership, and
            Kotlin 2.1.20+ consumer compatibility without removing public APIs (
            <a
              href="https://github.com/hyodotdev/openiap/issues/304"
              target="_blank"
              rel="noopener noreferrer"
            >
              issue #304
            </a>
            ).
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Common changes</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              Promoted-product examples now select the correct product type, and
              Advanced Commerce period docs identify their exact availability.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Shared spec and native packages
          </h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>openiap-apple 3.1.1</strong> - reserves a redeemed
              win-back offer for one matching promoted purchase and safely
              releases it after failure without letting a stale attempt replace
              a newer purchase intent.
            </li>
            <li>
              <strong>openiap-google 3.2.2</strong> - prevents one Compose owner
              from clearing another owner&apos;s Activity and restores Kotlin
              2.1.20+ compatibility (
              <a
                href="https://github.com/hyodotdev/openiap/pull/305"
                target="_blank"
                rel="noopener noreferrer"
              >
                PR #305
              </a>
              ).
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <Callout kind="warning" title="Kotlin compatibility notice">
            <p>
              Kotlin 2.1.20 or 2.2.x projects must upgrade these affected
              ranges:
            </p>
            <ul>
              <li>openiap-google 3.1.0-3.2.1 to 3.2.2</li>
              <li>
                react-native-iap 16.1.0-16.2.1 to 16.2.2, and expo-iap
                5.1.0-5.2.1 to 5.2.2
              </li>
              <li>flutter_inapp_purchase 10.1.0-10.2.1 to 10.2.2</li>
            </ul>
            <p>
              The affected npm versions are deprecated, the Flutter versions are
              retracted, and Google 3.2.1 carries an upgrade warning.
            </p>
          </Callout>
          <p style={{ marginBottom: '1rem', fontSize: '0.9rem' }}>
            Horizon ViewModel users should replace the deprecated{' '}
            <code>initConnection(config)</code> overload with{' '}
            <code>initConnection(activity, config)</code>. Compose users receive
            Activity binding automatically.
          </p>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              {storeApiFollowupReleases.map(([label, tag]) => (
                <li key={tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },

    // August 10, 2026 - Store API contract modernization
    {
      id: 'store-api-contract-modernization-2026-08-10',
      date: new Date('2026-08-10'),
      element: (
        <div
          key="store-api-contract-modernization-2026-08-10"
          style={noteCardStyle}
        >
          <AnchorLink
            id="store-api-contract-modernization-2026-08-10"
            level="h4"
          >
            August 10, 2026 - Store API contract modernization
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Improves Apple promoted purchases and offer redemption, makes Play
            subscription recovery capability-aware, and validates Horizon
            purchase preconditions (
            <a
              href="https://github.com/hyodotdev/openiap/pull/299"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              PR #299
            </a>
            ).
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Shared spec and native packages
          </h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>openiap-apple 3.1.0</strong> - matches redeemed win-back
              offers to promoted purchases, selects the newest verified current
              entitlement, and returns a verified redemption purchase on Apple
              27+ with Xcode 27+.
            </li>
            <li>
              <strong>openiap-google 3.2.0</strong> - fetches suspended Play
              subscriptions only when supported; Horizon requires a foreground{' '}
              <code>Activity</code> and one product per purchase request.
            </li>
            <li>
              <strong>OpenIAP Spec 3.1.0</strong> - adds optional Advanced
              Commerce <code>period</code> metadata to every generated SDK.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>expo-iap 5.2.0</strong> - isolates local OpenIAP composite
              build output so it cannot affect other Android consumers.
            </li>
            <li>
              <strong>kmp-iap 3.2.0</strong> - applies the Play suspended-
              subscription capability fallback to Android restore.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              Start Horizon billing only while the app has a foreground Android
              Activity, and submit exactly one product in each Horizon purchase
              request.
            </li>
            <li>
              On older Apple paths, <code>null</code> means the redemption sheet
              was presented; refresh purchases after the customer finishes.
            </li>
          </ul>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              {storeApiModernizationReleases.map(([label, tag]) => (
                <li key={tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },

    // August 9, 2026 - Dependency and toolchain modernization
    {
      id: 'dependency-toolchain-modernization-2026-08-09',
      date: new Date('2026-08-09'),
      element: (
        <div
          key="dependency-toolchain-modernization-2026-08-09"
          style={noteCardStyle}
        >
          <AnchorLink
            id="dependency-toolchain-modernization-2026-08-09"
            level="h4"
          >
            August 9, 2026 - Dependency and toolchain modernization
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Updates supported build toolchains while preserving host compiler
            compatibility. React Native and Expo also fix stale{' '}
            <code>useIAP</code> initialization (
            <a
              href="https://github.com/hyodotdev/openiap/pull/294"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              PR #294
            </a>
            ).
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Shared spec and native packages
          </h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>openiap-google 3.1.0</strong> - moves standalone builds to
              Kotlin 2.4.10, Gradle 9.3.0, and SDK 36, keeps AndroidX Core
              1.18.0 and Lifecycle 2.10.0 on the API 36 / AGP 8.13 consumer
              line, and holds Horizon serialization at 1.9.0 for Expo SDK 57.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>react-native-iap 16.1.0</strong> - validates React 19,
              React Native 0.86, and Nitro 0.36.5, and prevents stale{' '}
              <code>useIAP</code> initialization from installing listeners.
            </li>
            <li>
              <strong>expo-iap 5.1.0</strong> - validates Expo SDK 57 with
              Kotlin 2.1.20 and fixes the same <code>useIAP</code>{' '}
              initialization race.
            </li>
            <li>
              <strong>flutter_inapp_purchase 10.1.0</strong> - supports both the
              transitional Kotlin plugin and AGP 9 built-in Kotlin on SDK 36.
            </li>
            <li>
              <strong>godot-iap 3.1.0</strong> - refreshes precompiled artifacts
              with Godot 4.7.1 and SwiftGodot 0.79.0 while retaining Godot 4.3+
              runtime compatibility.
            </li>
            <li>
              <strong>kmp-iap 3.1.0</strong> - moves to Kotlin 2.4.10, Gradle
              9.3.0, and Compose 1.10.3; Compose remains capped for iosX64.
            </li>
            <li>
              <strong>OpenIap.Maui 2.1.0</strong> - supports .NET 10 MAUI
              10.0.90; its example sends store receipts to IAPKit and leaves
              failed verifications unfinished.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              React Native projects require React Native 0.79+ and Node.js 18+;
              Expo SDK 57 is validated, while SDK 52 is incompatible with these
              Android artifacts.
            </li>
            <li>
              Godot source builds require Godot 4.7.1, SwiftGodot 0.79.0, Swift
              6.3, and Xcode 26.5+; KMP builds require Kotlin 2.4.10, Gradle
              9.3.0, and JDK 17+.
            </li>
          </ul>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              {dependencyModernizationReleases.map(([label, tag]) => (
                <li key={tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },

    // August 4, 2026 - Amazon RVS user data & purchase reliability patch train
    {
      id: 'amazon-rvs-user-data-patch-train-2026-08-04',
      date: new Date('2026-08-04'),
      element: (
        <div
          key="amazon-rvs-user-data-patch-train-2026-08-04"
          style={noteCardStyle}
        >
          <AnchorLink
            id="amazon-rvs-user-data-patch-train-2026-08-04"
            level="h4"
          >
            August 4, 2026 - Amazon RVS user data & purchase reliability patches
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Publishes a coordinated patch train across every OpenIAP SDK. Amazon
            Appstore purchases now carry the identity required for server-side{' '}
            <a
              href="https://developer.amazon.com/docs/in-app-purchasing/iap-rvs-for-android-apps.html"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              Amazon RVS
            </a>{' '}
            receipt verification, contributed by{' '}
            <a
              href="https://github.com/josef256"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              @josef256
            </a>{' '}
            in{' '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/275"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              PR #275
            </a>
            , and purchase queries no longer swallow store failures (
            <a
              href="https://github.com/hyodotdev/openiap/pull/276"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              PR #276
            </a>
            ).
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Common changes</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <code>PurchaseAndroid</code> gains nullable{' '}
              <code>userIdAmazon</code> and <code>userMarketplaceAmazon</code>{' '}
              fields across every SDK type surface. They are populated only on
              the Amazon flavor and stay null on Google Play and Horizon, so
              Amazon identity metadata can never leak onto other stores'
              purchases.
            </li>
            <li>
              Purchase query failures now propagate to callers across every SDK
              instead of being silently dropped, so restore and
              available-purchases flows surface real store errors.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Shared spec and native packages
          </h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>OpenIAP Spec 3.0.1</strong> - adds the optional{' '}
              <code>userIdAmazon</code> and <code>userMarketplaceAmazon</code>{' '}
              fields to <code>PurchaseAndroid</code> so Amazon purchases carry
              the identity required for server-side RVS verification.
            </li>
            <li>
              <strong>openiap-apple 3.0.1</strong> - ships the App
              Store-accepted artifact pipeline from{' '}
              <a
                href="https://github.com/hyodotdev/openiap/pull/265"
                target="_blank"
                rel="noopener noreferrer"
                className="external-link"
              >
                PR #265
              </a>{' '}
              in the CocoaPods release and keeps the purchase-query failure
              propagation fix.
            </li>
            <li>
              <strong>openiap-google 3.0.1</strong> - the Amazon flavor attaches{' '}
              <code>userIdAmazon</code> / <code>userMarketplaceAmazon</code>{' '}
              from each purchase response's own user data, with a
              lifecycle-gated cached snapshot as fallback that is cleared on{' '}
              <code>endConnection</code>, so stale callbacks can no longer
              attribute purchases to a previous Amazon account. Horizon
              purchases fall back to the purchase token when the store returns a
              blank order id, keeping <code>transactionId</code> stable (
              <a
                href="https://github.com/hyodotdev/openiap/pull/278"
                target="_blank"
                rel="noopener noreferrer"
                className="external-link"
              >
                PR #278
              </a>
              ).
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>react-native-iap 16.0.2</strong> - exposes the Amazon
              fields through the Nitro transport, the Android bridge, and the
              Amazon Vega adapter, with store-gated conversion so only{' '}
              <code>store: 'amazon'</code> purchases carry them.
            </li>
            <li>
              <strong>expo-iap 5.0.1</strong> - populates the Amazon fields in
              the Vega adapter purchase, restore, and pending-receipt paths.
            </li>
            <li>
              <strong>flutter_inapp_purchase 10.0.1</strong> - carries the new
              fields through the generated types and platform serialization.
            </li>
            <li>
              <strong>godot-iap 3.0.2</strong> - rebuilds the debug AAR during{' '}
              <code>make android</code> (
              <a
                href="https://github.com/hyodotdev/openiap/pull/277"
                target="_blank"
                rel="noopener noreferrer"
                className="external-link"
              >
                PR #277
              </a>
              ) and ships the new purchase fields in <code>types.gd</code>.
            </li>
            <li>
              <strong>kmp-iap 3.0.1</strong> - adds the fields to the common
              types and keeps the Play Billing mapper explicit about Amazon-only
              metadata.
            </li>
            <li>
              <strong>OpenIap.Maui 2.0.2</strong> - adds the fields to the C#
              records with round-trip serialization coverage for realistic
              Amazon-store payloads.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              For server-side Amazon RVS verification, send{' '}
              <code>purchase.userIdAmazon</code> together with{' '}
              <code>purchase.purchaseToken</code> (the Amazon receipt id) to
              your backend. Both fields are null outside the Amazon flavor.
            </li>
            <li>
              No API migration is required; all packages are backward-compatible
              patch upgrades.
            </li>
          </ul>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              {amazonUserDataTrainReleases.map(([label, tag]) => (
                <li key={tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },

    // August 2, 2026 - Apple framework compatibility patches
    {
      id: 'apple-framework-compatibility-patches-2026-08-02',
      date: new Date('2026-08-02'),
      element: (
        <div
          key="apple-framework-compatibility-patches-2026-08-02"
          style={noteCardStyle}
        >
          {frameworkIosPatchAliases.map((alias) => (
            <span key={alias} id={alias} aria-hidden="true" />
          ))}
          <AnchorLink
            id="apple-framework-compatibility-patches-2026-08-02"
            level="h4"
          >
            August 2, 2026 - Apple framework compatibility patches
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Publishes coordinated framework patches for iOS listener stability
            and App Store-compatible precompiled Apple binaries.{' '}
            <strong>react-native-iap 16.0.1</strong> includes the listener
            cleanup fix from{' '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/262"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              PR #262
            </a>
            , while <strong>OpenIap.Maui 2.0.1</strong> and{' '}
            <strong>godot-iap 3.0.1</strong> ship the stable-toolchain rebuilds
            from{' '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/265"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              PR #265
            </a>{' '}
            for the App Store validation failure reported in{' '}
            <a
              href="https://github.com/hyodotdev/openiap/issues/264"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              issue #264
            </a>
            .
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>react-native-iap 16.0.1</strong> - keeps the singleton iOS
              purchase and purchase-error listeners attached for the connection
              session. Removing a JavaScript subscription still detaches its
              callback, so an unmounted screen receives no new events, while a
              purchase that entered before unmount can still deliver its late{' '}
              <code>onPurchaseSuccess</code> and the documented{' '}
              <code>finishTransaction</code> path. Re-mounted screens reuse the
              retained native listeners without duplicate subscriptions; Android
              listener behavior is unchanged.
            </li>
            <li>
              <strong>OpenIap.Maui 2.0.1</strong> - rebuilds the NuGet-packed
              Apple XCFramework with Xcode 26.6 and iPhoneOS SDK 26.5 so device,
              simulator, and Mac Catalyst slices carry App Store-accepted SDK
              metadata, and the release pipeline now fails on any packaged
              Mach-O slice with an Xcode 27 linker signature, mismatched SDK, or
              coverage instrumentation.
            </li>
            <li>
              <strong>godot-iap 3.0.1</strong> - rebuilds its precompiled iOS
              GDExtension frameworks with the same App Store-accepted Xcode 26.6
              / SDK 26.5 toolchain and rejects unaccepted toolchain provenance
              during CI and release packaging. Source-based Apple integrations
              that do not distribute a precompiled OpenIAP Apple framework
              require no release for this fix.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Integration notes</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              No API migration is required. Upgrade to{' '}
              <code>react-native-iap@16.0.1</code> and keep purchase completion
              in <code>onPurchaseSuccess</code>, including{' '}
              <code>finishTransaction</code>.
            </li>
            <li>
              MAUI applications rejected with the SDK 27.0 validation message
              should upgrade to <code>OpenIap.Maui 2.0.1</code>, rebuild the
              archive, and resubmit it.
            </li>
            <li>
              Xcode 27 remains a source-compatibility CI lane until Apple
              accepts it for App Store submissions. Compiler-gated StoreKit 27
              behavior is not included in these stable precompiled artifacts
              yet.
            </li>
          </ul>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              {frameworkIosPatchReleases.map(([label, tag]) => (
                <li key={tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },

    // July 28, 2026 - Google Play ambiguous purchase recovery patch train
    {
      id: 'google-play-ambiguous-purchase-recovery-2026-07-28',
      date: new Date('2026-07-28'),
      element: (
        <div
          key="google-play-ambiguous-purchase-recovery-2026-07-28"
          style={noteCardStyle}
        >
          <AnchorLink
            id="google-play-ambiguous-purchase-recovery-2026-07-28"
            level="h4"
          >
            July 28, 2026 - Google Play ambiguous purchase recovery patch train
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Publishes a coordinated Android patch train for the purchase
            completion regression reported in{' '}
            <a
              href="https://github.com/hyodotdev/openiap/issues/166"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              issue #166
            </a>{' '}
            and fixed in{' '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/257"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              PR #257
            </a>
            . Google Play can commit a purchase while returning a transient
            billing error to the app. The SDK now reconciles that ambiguous
            callback against current ownership instead of immediately reporting
            a failed purchase. The OpenIAP Spec and Apple package are unchanged
            because this patch adds no public API or contract.
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Google</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>openiap-google 2.5.2</strong> - recovers Google Play
              purchase flows that receive <code>NETWORK_ERROR</code>,{' '}
              <code>SERVICE_UNAVAILABLE</code>,{' '}
              <code>SERVICE_DISCONNECTED</code>, or an ambiguous{' '}
              <code>ERROR</code> after the store has already committed the
              transaction. Recovery queries the requested product type and SKU,
              ignores ownership older than the current flow, and completes the
              original request exactly once.
            </li>
            <li>
              Transient ownership-query failures retry up to three total
              attempts with a 500 ms delay. Fatal billing results and
              synchronous exceptions fail immediately, while stale purchases,
              unrelated products, duplicate callbacks, and a replaced purchase
              flow cannot satisfy recovery.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>react-native-iap 15.6.2</strong> and{' '}
              <strong>expo-iap 4.7.2</strong> ship the corrected Google Play
              purchase runtime for Nitro Modules and Expo Modules without a
              JavaScript API change.
            </li>
            <li>
              <strong>flutter_inapp_purchase 9.6.2</strong>,{' '}
              <strong>godot-iap 2.6.2</strong>, and{' '}
              <strong>kmp-iap 2.7.2</strong> carry the same bounded native
              recovery through their Android packages without changing their
              public purchase contracts.
            </li>
            <li>
              <strong>OpenIap.Maui 1.4.2</strong> rebuilds its Android binding
              with the corrected Google package; its CLR API remains unchanged.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Integration and validation notes
          </h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              No application migration is required. Upgrade the package used by
              the app and keep the normal purchase-success and purchase-error
              listeners active until the purchase flow completes.
            </li>
            <li>
              The regression suite covers delayed ownership visibility,
              transient retry exhaustion, fatal query failures, old ownership,
              base-plan purchases, duplicate completion, and replacement-flow
              races. A physical Google Play license-tester purchase also
              completed local IAPKit verification and consumption without
              creating a duplicate logical order.
            </li>
          </ul>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              {googlePurchaseRecoveryReleases.map(([label, tag]) => (
                <li key={tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },

    // July 28, 2026 - IAPKit conditional entitlement snapshots
    {
      id: 'iapkit-conditional-entitlement-snapshots-2026-07-28',
      date: new Date('2026-07-28'),
      element: (
        <div
          key="iapkit-conditional-entitlement-snapshots-2026-07-28"
          style={noteCardStyle}
        >
          <AnchorLink
            id="iapkit-conditional-entitlement-snapshots-2026-07-28"
            level="h4"
          >
            July 28, 2026 - IAPKit conditional entitlement snapshots
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Updates the hosted IAPKit service and its documentation with the
            supported replacement for the removed IAPKit-to-app SSE surface.
            Apple ASN v2 and Google RTDN continue to update IAPKit&apos;s
            canonical subscription state; apps read only a user-scoped snapshot
            through bounded request/response APIs.
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Hosted IAPKit changes</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <code>GET /v1/subscriptions/status?userId=</code> and{' '}
              <code>GET /v1/subscriptions/entitlements?userId=</code> return an
              API-key, route, user, and content-scoped <code>ETag</code> for
              publishable-key clients. A matching <code>If-None-Match</code>{' '}
              returns body-free <code>304</code>; a tag from another key, user,
              or route cannot match. Secret-key responses remain{' '}
              <code>private, no-store</code> without an ETag.
            </li>
            <li>
              Convex returns a time-independent row snapshot and invalidates its
              cached result when a dependent row changes. Fly reevaluates expiry
              against its own current clock before returning <code>200</code> or{' '}
              <code>304</code>, so cached results and caller-controlled
              timestamps cannot preserve expired access. Polls create no usage
              or last-access mutation, use the project-user-updated index,
              support up to 200 subscription rows with one bounded overflow
              probe, and fail closed rather than return partial entitlements.
            </li>
            <li>
              Apps should persist the last snapshot, render it immediately, and
              conditionally refresh on cold start, when it is stale after
              foregrounding, or after an explicit user action. Continuous
              timers, raw webhook feeds, SSE, WebSockets, and long polling are
              not supported. Offline fallback must use an app-defined maximum
              stale age rather than retain access indefinitely.
            </li>
            <li>
              Existing API-key, source-IP, and process rate limits remain in
              front of Convex. Clients must respect <code>429 Retry-After</code>{' '}
              and use jittered backoff.
            </li>
          </ul>

          <p
            style={{
              marginBottom: 0,
              color: 'var(--text-secondary)',
              fontSize: '0.9rem',
            }}
          >
            This is a hosted-service and documentation update. It has no
            installable OpenIAP package or framework-library version. Existing{' '}
            <code>kitApi.status()</code> and <code>kitApi.entitlements()</code>{' '}
            helpers remain unconditional body-only reads; conditional clients
            use the documented raw HTTP contract or an app wrapper.
          </p>
        </div>
      ),
    },

    // July 29, 2026 - OpenIAP major API cleanup
    {
      id: 'openiap-major-api-cleanup-2026-07-29',
      date: new Date('2026-07-29'),
      element: (
        <div key="openiap-major-api-cleanup-2026-07-29" style={noteCardStyle}>
          {majorApiRemovalAliases.map((alias) => (
            <span key={alias} id={alias} aria-hidden="true" />
          ))}
          <AnchorLink id="openiap-major-api-cleanup-2026-07-29" level="h4">
            July 29, 2026 - OpenIAP major API cleanup
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Publishes the coordinated breaking major release from{' '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/256"
              target="_blank"
              rel="noopener noreferrer"
            >
              PR #256
            </a>{' '}
            that removes every OpenIAP-owned API, type, field, enum value,
            wrapper, and custom-wire alias scheduled in the 2.x and current
            framework majors. The resulting contracts use one canonical
            purchase, verification, billing-program, offer, and platform-request
            vocabulary across all supported languages.
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Common changes</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              Purchase requests use <code>apple</code> and <code>google</code>;
              purchase results use <code>store</code>, explicit transaction
              identity, standardized <code>subscriptionOffers</code> and{' '}
              <code>discountOffers</code>, and the current billing-program
              models.
            </li>
            <li>
              Receipt-validation aliases are removed in favor of{' '}
              <code>verifyPurchase</code>. The old alternative-billing
              operations are replaced by availability, reporting-details, and
              external-link Billing Programs APIs.
            </li>
            <li>
              Removed inputs fail closed or are ignored instead of silently
              selecting compatibility behavior. Generated Swift, Kotlin,
              TypeScript, Dart, GDScript, and C# declarations contain no
              scheduled legacy members or deprecation shims.
            </li>
            <li>
              Amazon available-purchase pagination now collapses overlapping
              pages by receipt ID before product-type hydration, so Fire OS
              integrations receive one purchase per receipt. Malformed blank
              receipt IDs still reach the existing validation path and fail
              closed instead of being hidden by deduplication.
            </li>
            <li>
              Hosted IAPKit verification, scoped publishable and secret keys,
              client payloads, catalog reads, and inbound store webhooks keep
              their existing wire contracts. The removed outbound IAPKit-to-app
              SSE surface is not restored.
            </li>
            <li>
              IAPKit&apos;s unauthenticated <code>/health</code> response keeps
              the existing <code>ok</code> contract and now reports the service,
              API contract version, public deployment revision, environment, and
              response timestamp without querying Convex or an external store.
              It is served with <code>Cache-Control: no-store</code> and exposes
              no machine identifier or credential.
            </li>
            <li>
              Apple offer-code redemption now returns a verified{' '}
              <code>PurchaseIOS</code> on iOS, Mac Catalyst, and visionOS 27+.
              The iOS and Mac Catalyst 14–26 fallback still presents the legacy
              sheet and returns <code>null</code>, requiring listener or
              available-purchase reconciliation.
            </li>
            <li>
              Xcode 27 builds recognize StoreKit subscription bundles and suites
              as subscriptions, expose their component catalog metadata and
              transaction or renewal linkage, report assigned ownership and
              bundle-upgrade or assignment-revocation metadata, expose{' '}
              <code>AppTransaction.storeType</code> and its back-deployed
              revocation date, recognize the managed acquisition platform, and
              preserve Advanced Commerce item partners. The new catalog types
              require Apple 27; bundle transaction metadata follows
              StoreKit&apos;s back-deployment contract. StoreKit&apos;s new{' '}
              <code>AppTransaction.all</code> acquisition-history sequence is
              documented but is not exported as an OpenIAP operation in this
              release; it is distinct from in-app transaction history.
            </li>
            <li>
              Apps linked with the iOS 27 SDK must also adopt Apple&apos;s
              scene-based lifecycle and retain a launch screen. The React Native
              and Expo device-test hosts now start React Native from a{' '}
              <code>UIWindowSceneDelegate</code>, while the Flutter fixture uses
              the canonical <code>UIApplicationSceneManifest</code> key. This
              host-app migration is separate from the OpenIAP package upgrade.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Shared spec and native packages
          </h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>OpenIAP Spec 3.0.0</strong> - removes deprecated
              validation and promoted-purchase mutations, platform request
              aliases, old offer and alternative-billing models, compatibility
              error codes, and duplicate purchase fields.
            </li>
            <li>
              <strong>openiap-apple 3.0.0</strong> - removes receipt-validation
              type aliases, old Objective-C selectors and overloads, storefront
              and promoted-purchase wrappers, legacy version labels, and
              purchase-ID fallback decoding. When compiled with Xcode 27 it
              adopts <code>presentOfferCodeRedeemSheet(from:options:)</code>,
              verifies the returned transaction, and maps it to{' '}
              <code>PurchaseIOS</code>; Xcode 26 builds retain the legacy
              runtime fallback. It also maps the public Xcode 27 Subscription
              Bundle/Suite product types, bundled component metadata, bundle
              transaction and renewal fields, assigned ownership, bundle upgrade
              and assignment revocation metadata, app revocation date, managed
              acquisition platform, app store type, and Advanced Commerce
              partners. Group Purchase seat assignment remains outside this
              release because Xcode 27 beta 4 exposes no public StoreKit
              contract for it. The package also keeps{' '}
              <code>AppTransaction.all</code> outside the cross-SDK surface
              rather than conflating app-acquisition history with{' '}
              <code>getAllTransactionsIOS</code>.
            </li>
            <li>
              <strong>openiap-google 3.0.0</strong> - removes legacy
              alternative-billing constructors, listeners, manifest keys,
              logging shortcuts, error aliases, and compatibility methods while
              retaining the current Play, Amazon, and Horizon flows. Its Amazon
              flow also deduplicates receipt IDs repeated across Appstore
              pagination boundaries before returning available purchases.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>react-native-iap 16.0.0</strong> - removes deprecated hook
              fields, purchase helpers, request envelopes, product-type
              spelling, promoted-purchase shortcut, receipt helper, and native
              transaction-ID fallback, and returns the verified redeemed
              purchase from the iOS offer-code API when available. Its Nitro
              bridge also preserves the new AppTransaction revocation date and
              store type. The physical-device example adopts UIScene so an Xcode
              27 build reaches the StoreKit flow instead of failing at launch.
            </li>
            <li>
              <strong>expo-iap 5.0.0</strong> - removes the matching JavaScript
              compatibility APIs plus old Expo config keys and Android
              custom-channel payload aliases, and forwards the nullable verified
              Apple redemption result together with the generated Xcode 27
              catalog, purchase, renewal, and app-transaction fields. Its
              generated device-test host applies an idempotent UIScene migration
              for the pinned Expo SDK 54 template.
            </li>
            <li>
              <strong>flutter_inapp_purchase 10.0.0</strong> - removes
              deprecated Dart classes, streams, builders, methods, platform
              fields, and all legacy MethodChannel names and payload
              normalizers; the iOS redemption channel now decodes{' '}
              <code>PurchaseIOS?</code>, and the generated Xcode 27 fields pass
              through the canonical MethodChannel payloads. Its iOS and macOS
              SwiftPM manifests resolve <code>openiap-apple 3.0.0</code> for
              Flutter 3.44+, while older or SwiftPM-disabled projects keep the
              CocoaPods integration. The iOS fixture also uses Flutter&apos;s
              canonical scene manifest rather than the ignored underscored key.
            </li>
            <li>
              <strong>godot-iap 3.0.0</strong> - removes deprecated GDScript
              methods, alternate product spellings, raw request envelopes,
              flattened IAPKit fields, and native bridge aliases, while its
              published iOS GDExtension is built with Xcode 27 and release
              validation rejects an older tracked framework. It therefore
              exports the generated Bundle/Suite records and returns a typed
              redeemed purchase on Apple 27+; a custom Xcode 26-built framework
              keeps the legacy <code>null</code> result.
            </li>
            <li>
              <strong>kmp-iap 3.0.0</strong> - removes deprecated common and
              platform methods, DSL properties, generated request aliases, and
              billing configuration fields while preserving upstream native
              response normalization and the nullable verified redemption
              result. Its generated common models include the Xcode 27 catalog,
              purchase, renewal, and app-transaction fields.
            </li>
            <li>
              <strong>OpenIap.Maui 2.0.0</strong> - removes the legacy{' '}
              <code>Iap</code> facade, promoted-purchase wrapper, generated
              compatibility types, obsolete native bindings, and out-of-support
              .NET MAUI 9 target frameworks. The package now targets supported
              .NET MAUI 10 only. Its NuGet release rebuilds the embedded Apple
              XCFramework with Xcode 27, so the iOS binding exposes the guarded
              StoreKit 27 implementation, generated Bundle/Suite records, and
              nullable redeemed <code>PurchaseIOS</code>.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Migration notes</h5>
          <p style={{ fontSize: '0.9rem' }}>
            Review the complete{' '}
            <Link to="/docs/updates/migration">
              Deprecations &amp; 3.0 Migration catalog
            </Link>{' '}
            before upgrading. Existing bookmarks for removed API pages redirect
            to their canonical replacement documentation, but the removed
            runtime symbols themselves have no compatibility stubs. MAUI apps
            must retarget <code>net9.0-*</code> projects to the corresponding{' '}
            <code>net10.0-*</code> frameworks before installing OpenIap.Maui
            2.0.0. Callers that treated{' '}
            <code>presentCodeRedemptionSheetIOS</code> as a Boolean must instead
            handle a nullable purchase; <code>null</code> is the expected
            legacy-sheet result on iOS and Mac Catalyst 14–26, and from a Godot
            GDExtension compiled with Xcode 26. The Xcode 27 Bundle/Suite fields
            are additive and nullable; applications should keep their existing
            subscription logic as a fallback until the Apple 27 catalog has been
            exercised with StoreKit Testing. Source-integrated Apple SDKs must
            be compiled with Xcode 27 to include the guarded implementation; the
            published Godot 3.0.0 and OpenIap.Maui 2.0.0 Apple binaries are
            built with that toolchain. These APIs are based on Xcode 27 beta 4
            and must be re-audited when Apple publishes the final or a newer
            Xcode 27 SDK. Before building any UIKit-based host with Xcode 27,
            follow the{' '}
            <Link to="/docs/setup/platform/ios#xcode-27-scene-lifecycle">
              UIScene and launch-screen migration checklist
            </Link>
            ; OpenIAP cannot migrate the application lifecycle from inside a
            library.
          </p>

          <Callout kind="important" title="Package Releases">
            <ul
              style={{ margin: 0, paddingLeft: '1.25rem', fontSize: '0.9rem' }}
            >
              {majorApiRemovalReleases.map(([label, tag]) => (
                <li key={tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </Callout>
        </div>
      ),
    },

    // July 25, 2026 - IAPKit security and SDK patch train
    {
      id: 'iapkit-security-cross-sdk-payload-integrity-2026-07-25',
      date: new Date('2026-07-25'),
      element: (
        <div
          key="iapkit-security-cross-sdk-payload-integrity-2026-07-25"
          style={noteCardStyle}
        >
          {iapkitSecurityTrainAliases.map((alias) => (
            <span key={alias} id={alias} aria-hidden="true" />
          ))}
          <AnchorLink
            id="iapkit-security-cross-sdk-payload-integrity-2026-07-25"
            level="h4"
          >
            July 25, 2026 - IAPKit security and SDK patch train
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Publishes one coordinated IAPKit and SDK security train. Hosted
            IAPKit adds scoped API keys, programmable product client payloads,
            bounded public-API cost controls, source-aware inbound webhook
            processing, and version-based App Store Connect review submissions.
            The same stable patch train hard-removes the experimental,
            unsupported IAPKit-to-app webhook stream and its public event types
            from the shared spec, native packages, and every framework library.
            This is an intentional compatibility break within the maintainer
            selected patch train; store-to-IAPKit webhooks remain supported. The
            packages also harden purchase payload handling and publish migration
            guidance from{' '}
            <a
              href="https://github.com/hyodotdev/openiap/issues/248"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              issue #248
            </a>{' '}
            and{' '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/251"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              PR #251
            </a>
            {' and '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/252"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              PR #252
            </a>
            . OpenIAP Spec <code>2.4.4</code> is the coordinated contract for
            openiap-apple <code>2.4.4</code> and openiap-google{' '}
            <code>2.5.1</code>.
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Common changes</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              Mobile apps use an extractable <code>openiap-kit_pk_</code>{' '}
              publishable key for direct verification and client-safe reads.
              Administrative automation, MCP, CI, and trusted backends use an{' '}
              <code>openiap-kit_sk_</code> secret key.
            </li>
            <li>
              Product client payloads are public app-readable configuration, not
              secrets or proof of entitlement. Apps retrieve them during
              verification or product fetches; IAPKit does not push them through
              APNs or FCM.
            </li>
            <li>
              <strong>Breaking:</strong> only store-to-IAPKit lifecycle webhooks
              remain. The IAPKit-to-SDK SSE route, webhook clients and hooks,
              generated <code>WebhookEvent*</code> contracts, native and
              framework examples, and replay helpers are removed. Apps should
              use bounded verification, status, and entitlement requests; a
              developer backend owns any APNs or FCM delivery it requires.
            </li>
            <li>
              Canonical payload fields now take precedence consistently across
              raw adapters and typed facades. Legacy aliases remain compatible
              through each package&apos;s current major and emit bounded
              migration guidance instead of being removed in this release train.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>IAPKit hosted service</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              Product writes, store sync, analytics, and project setup require
              secret-admin scope at the Convex data boundary. Existing
              unclassified keys fail closed as publishable keys, preserving
              verification without granting administrative access. Newly
              generated keys are shown in full once and represented by a safe
              preview afterward. Secret-key URL routes return <code>410</code>,
              and deleting the final scoped key cannot reactivate the deprecated
              project-key fallback.
            </li>
            <li>
              Secret-key REST and MCP clients can create, replace, or remove
              TOML, JSON, and text client payloads. IAPKit enforces a 16 KiB
              decoded UTF-8 limit, accepts their bounded JSON envelopes,
              validates structured syntax, and protects updates with monotonic
              versions and optimistic concurrency control. An editor-state read
              exposes the durable revision even after deletion.
            </li>
            <li>
              <a
                href="https://github.com/hyodotdev/openiap/pull/254"
                target="_blank"
                rel="noopener noreferrer"
                className="external-link"
              >
                PR #254
              </a>{' '}
              bounds every public catalog to 25 items by default and 50 at most,
              keeps the non-payload path at zero payload-table reads, and
              protects verification, payload, product, status, entitlement, and
              binding requests, plus publishable-key store-webhook ingress, with
              TTL/LRU-bounded API-key, source-IP, and process rate limits before
              Convex. Maximum payload catalog pages are weighted by item count,
              while normal reads create no usage mutation.
            </li>
            <li>
              Direct client-payload reads use a key, platform, product, and
              version-scoped <code>ETag</code>. A matching conditional request
              returns <code>304</code> without loading the 16 KiB body.
              Client-readable responses stay private and revalidated; catalog
              and secret-admin responses are never stored by shared caches.
            </li>
            <li>
              <a
                href="https://github.com/hyodotdev/openiap/pull/245"
                target="_blank"
                rel="noopener noreferrer"
                className="external-link"
              >
                PR #245
              </a>{' '}
              moves Apple ASN, Google RTDN, and Horizon reconciliation onto
              source-aware lifecycle-event identity as phase 1 of{' '}
              <a
                href="https://github.com/hyodotdev/openiap/issues/241"
                target="_blank"
                rel="noopener noreferrer"
                className="external-link"
              >
                issue #241
              </a>
              . Legacy idempotency records remain available for rollback during
              the 30-day retention window, and the webhook-event retention job
              remains active.
            </li>
            <li>
              <a
                href="https://github.com/hyodotdev/openiap/pull/246"
                target="_blank"
                rel="noopener noreferrer"
                className="external-link"
              >
                PR #246
              </a>{' '}
              adds resumable, bounded App Store Connect review submissions with
              fully validated JPEG or flattened PNG project screenshots up to 10
              MB, dry-run counts, durable manual actions for Apple&apos;s
              first-IAP cases, and safe cleanup of only IAPKit-owned drafts. It
              completes{' '}
              <a
                href="https://github.com/hyodotdev/openiap/issues/242"
                target="_blank"
                rel="noopener noreferrer"
                className="external-link"
              >
                issue #242
              </a>
              .
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Shared spec and native packages
          </h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>OpenIAP Spec 2.4.4</strong> - removes the public
              IAPKit-to-SDK webhook schema and generated{' '}
              <code>WebhookEvent*</code> types, then synchronizes the remaining
              Swift, Kotlin, TypeScript, Dart, GDScript, and C# contracts.
            </li>
            <li>
              <strong>openiap-apple 2.4.4</strong> - ships the synchronized
              generated contract without public webhook-event types and removes
              the webhook-stream screen from the native example while preserving
              inbound App Store notification support in IAPKit.
            </li>
            <li>
              <strong>openiap-google 2.5.1</strong> - removes public
              webhook-event types and the stream example, rejects Amazon
              receipts when either cancellation signal is present, keeps the
              subscription term SKU as <code>currentPlanId</code>, reports
              deferred plan changes through{' '}
              <code>pendingPurchaseUpdateAndroid</code>, and keeps one-time
              warning deduplication compatible with Android API 23.
              Store-to-IAPKit Google RTDN remains supported (
              <a
                href="https://github.com/hyodotdev/openiap/pull/253"
                target="_blank"
                rel="noopener noreferrer"
                className="external-link"
              >
                PR #253
              </a>
              ).
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>react-native-iap 15.6.1</strong> - removes{' '}
              <code>connectWebhookStream</code>, <code>useWebhookEvents</code>,
              their event types, tests, and example screen. It carries explicit
              native transaction identity through Nitro, leaves orderless Google
              Play transactions without a synthetic order ID, preserves Apple
              renewal metadata, and models deferred Vega plan changes without
              hiding the active receipt. Its IAPKit helper accepts an
              AsyncStorage-compatible persistent client-payload cache and uses
              conditional refreshes instead of repeated catalog polling.
            </li>
            <li>
              <strong>expo-iap 4.7.1</strong> - removes{' '}
              <code>connectWebhookStream</code>, <code>useWebhookEvents</code>,
              their event types, tests, and example route. It fails closed when
              an Onside module or method is unavailable instead of falling
              through to StoreKit, classifies Onside subscriptions with
              canonical metadata, preserves Vega current-plan and pending-update
              semantics. The Vega example build now loads the standard Expo
              environment chain before embedding public IAPKit settings and
              declares the required system and control audio services so TV
              focus navigation works without runtime permission failures. Its
              IAPKit helper persists payload version, body, and ETag through the
              same cache-adapter contract and revalidates only on explicit
              refresh.
            </li>
            <li>
              <strong>flutter_inapp_purchase 9.6.1</strong> - removes the
              webhook client, generated event types, tests, and example screen.
              It reads canonical <code>dataAndroid</code>, preserves complete
              generated purchase and verification results, supports Horizon
              verification, and recursively normalizes nested native maps.
            </li>
            <li>
              <strong>godot-iap 2.6.1</strong> - removes the GDScript webhook
              client and generated event types while preserving canonical-first
              envelope handling and credential-safe one-time warnings.
            </li>
            <li>
              <strong>kmp-iap 2.7.1</strong> - removes common, Android, and iOS
              webhook transports, public event types, tests, and example
              screens. It preserves complete generated Android and iOS purchase
              fields, including developer payload, pending updates, purchase
              tokens, transaction identity, and normalized Apple bridge null
              values.
            </li>
            <li>
              <strong>OpenIap.Maui 1.4.1</strong> - removes webhook clients,
              parsers, event types, tests, and example pages. It reports
              listener deserialization drift with credential-safe diagnostics
              instead of silently dropping malformed purchase events and directs
              apps to publishable-key verification.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Migration and integration notes
          </h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              Upgrade all coordinated packages together. The outbound webhook
              APIs have no compatibility stub or replacement stream. Use direct
              verification and scoped reads, or implement authenticated backend
              push delivery when the product requires it.
            </li>
            <li>
              Raw map/object compatibility inputs treat an own canonical key,
              including <code>null</code>, as authoritative. Generated Swift and
              Kotlin typed facades prefer a non-null canonical{' '}
              <code>apple</code> or <code>google</code> member before the legacy
              optional fallback.
            </li>
            <li>
              Expo custom callers should replace legacy{' '}
              <code>Android deep-link sku / packageName</code> with{' '}
              <code>skuAndroid</code> and <code>packageNameAndroid</code> before
              expo-iap 5. Flutter custom MethodChannel callers should replace{' '}
              <code>fetchProducts skuArr / productIds</code> with{' '}
              <code>skus</code>, <code>token</code> with{' '}
              <code>purchaseToken</code>, and <code>transactionIdentifier</code>{' '}
              with <code>transactionId</code> before flutter_inapp_purchase
              10.0.0.
            </li>
            <li>
              The SDK parity audit compares generated purchase and renewal
              fields with handwritten bridges and keeps source-first mappings,
              alternative-store plan changes, and round-trip regressions
              executable across wrappers. See{' '}
              <Link to="/docs/updates/migration#flutter-original-json-android">
                Deprecations &amp; 3.0 Migration
              </Link>{' '}
              for the complete replacement and removal schedule.
            </li>
            <li>
              Apps with a known product ID should use the direct payload helper
              with persistent storage and revalidate once on cold launch or an
              explicit refresh. Do not fetch every payload catalog page on each
              foreground event. Operators should configure Convex daily/monthly
              usage warning and disable limits plus a team spending limit; the
              hosted service adds no new Fly machine or paid rate-limit
              dependency.
            </li>
          </ul>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            See the{' '}
            <a
              href="https://kit.openiap.dev/docs/api"
              target="_blank"
              rel="noreferrer"
            >
              API key architecture
            </a>
            ,{' '}
            <a
              href="https://kit.openiap.dev/docs/products"
              target="_blank"
              rel="noreferrer"
            >
              product client payload documentation
            </a>
            , and the hosted{' '}
            <a
              href="https://kit.openiap.dev/docs/products"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              Products guide
            </a>{' '}
            for setup and payload automation.
          </p>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              {iapkitSecurityTrainReleases.map(([label, tag]) => (
                <li key={tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },

    // July 24, 2026 - OpenIAP Spec 2.4.2 stable train and offer contracts
    {
      id: 'spec-2-4-2-stable-train-offer-contracts-2026-07-24',
      date: new Date('2026-07-24'),
      element: (
        <div
          key="spec-2-4-2-stable-train-offer-contracts-2026-07-24"
          style={noteCardStyle}
        >
          <AnchorLink
            id="spec-2-4-2-stable-train-offer-contracts-2026-07-24"
            level="h4"
          >
            July 24, 2026 - OpenIAP Spec 2.4.2 stable train and offer contracts
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Publishes the coordinated stable package train for{' '}
            <Link to="/docs/apis/open-redeem-offer-code">
              <code>openRedeemOfferCodeAndroid</code>
            </Link>{' '}
            from{' '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/243"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              PR #243
            </a>
            {'. '}OpenIAP Spec 2.4.2 is the semantic-version floor shared by
            openiap-apple 2.4.2 and openiap-google 2.5.0. This release corrects
            the spec/docs version label to that floor without changing native or
            framework package versions. The additive Android-only API opens
            Google Play&apos;s offer or promo-code redemption surface without
            requiring an initialized billing client, preserves explicit
            unsupported-store results, and carries the same contract through
            every maintained framework SDK.
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Shared spec and native packages
          </h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>OpenIAP Spec 2.4.2</strong> - adds the Android-only{' '}
              <code>openRedeemOfferCodeAndroid</code> mutation returning{' '}
              <code>true</code> when the redemption surface launches and{' '}
              <code>false</code> when the active store flavor has no equivalent
              flow. Generated Swift, Kotlin, TypeScript, Dart, GDScript, and C#
              resolver contracts stay synchronized with the schema.
            </li>
            <li>
              <strong>openiap-google 2.5.0</strong> - launches{' '}
              <a
                href="https://play.google.com/redeem"
                target="_blank"
                rel="noopener noreferrer"
              >
                <code>https://play.google.com/redeem</code>
              </a>{' '}
              for Google Play builds while Amazon and Horizon return{' '}
              <code>false</code> instead of throwing or opening an unrelated
              external-link flow. The Play purchase callback also recovers an
              in-flight <code>ITEM_ALREADY_OWNED</code> result by querying owned
              purchases and completing the request with the matching
              entitlement. Play and Horizon purchase callbacks are also bound to
              the originating client generation, so updates from a disconnected
              or replaced client are ignored without dropping recovery events
              from the active connection.
            </li>
            <li>
              <strong>openiap-apple 2.4.2</strong> - adds practical macOS
              fallbacks alongside the synchronized Android-only resolver:
              subscription management opens the App Store account page, and a
              verified refund request opens Apple&apos;s Report a Problem page
              and returns no in-app status because the result is completed
              outside the app. <code>showManageSubscriptionsIOS</code> remains
              unsupported on macOS because a browser flow cannot report which
              purchases changed.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Offer documentation and generated contracts
          </h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <a
                href="https://github.com/hyodotdev/openiap/issues/249"
                target="_blank"
                rel="noopener noreferrer"
                className="external-link"
              >
                Issue #249
              </a>{' '}
              and{' '}
              <a
                href="https://github.com/hyodotdev/openiap/pull/250"
                target="_blank"
                rel="noopener noreferrer"
                className="external-link"
              >
                PR #250
              </a>{' '}
              clarify <code>DiscountOffer</code> as the Android one-time product
              offer shape, keep subscription products on{' '}
              <code>SubscriptionOffer</code>, and align examples, type
              references, search data, and LLM exports.
            </li>
            <li>
              Schema inventory and deprecation reasons come from canonical SDL,
              custom input shapes from shared contracts, supported languages
              from the plugin registry, and synchronized targets from the
              generated sync manifest.
            </li>
            <li>
              Generation and CI fail closed on tracked or untracked drift.
              Version-pinned framework refreshers consume the corrected{' '}
              <code>docs-2.4.2</code> source snapshot across TypeScript, Swift,
              Kotlin, Dart, GDScript, and C# without changing runtime APIs or
              wire values.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>react-native-iap 15.6.0</strong> - exports the new API
              directly and from <code>useIAP</code>. Android now retains
              purchase updates and errors in bounded FIFO queues while no JS
              listener is attached, flushes them after listener registration,
              and includes listeners added during a flush only for later
              arrivals. Removing the final JS error listener also detaches the
              native listener so events are buffered across screen gaps instead
              of being consumed by an orphaned callback.
            </li>
            <li>
              <strong>expo-iap 4.7.0</strong> - replaces the JavaScript URL stub
              with the native OpenIAP handler, exposes the mutation from{' '}
              <code>useIAP</code>, returns the launch result to the app, and
              reports <code>false</code> on unsupported Vega or Kepler store
              paths. Native failures such as an unavailable Android activity
              keep their typed OpenIAP error instead of being replaced by a
              generic bridge error. It also declares <code>tvos</code> in Expo
              module platform metadata, so TV-mode prebuilds autolink the
              existing Apple native module and app-delegate subscriber instead
              of silently omitting <code>ExpoIap</code> (
              <a
                href="https://github.com/hyodotdev/openiap/pull/244"
                target="_blank"
                rel="noopener noreferrer"
                className="external-link"
              >
                PR #244
              </a>
              ). Apple TV apps still require the{' '}
              <Link to="/docs/setup/framework/expo#tvos">
                documented tvOS 16.0+ setup
              </Link>
              .
            </li>
            <li>
              <strong>flutter_inapp_purchase 9.6.0</strong> - adds the typed
              Android platform-channel method and mutation-handler wiring. Its
              example now supports both the iOS redemption sheet and the Google
              Play redemption page with distinct platform and unsupported-store
              states. Typed OpenIAP failures are preserved across the platform
              channel.
            </li>
            <li>
              <strong>godot-iap 2.6.0</strong> - adds the GDScript API and
              Play-specific Android plugin bridge, delegates through the shared
              Play store module, and can launch the redemption flow before an
              IAP connection is initialized. The published plugin contains
              Android and iOS artifacts only; version 2.6.0 does not include a
              macOS runtime binary, and the new redemption bridge itself remains
              Android-only.
            </li>
            <li>
              <strong>kmp-iap 2.7.0</strong> - adds the common resolver and an
              Android implementation that uses the current activity or
              application context without requiring a billing connection.
              Amazon, Horizon, and iOS implementations return <code>false</code>{' '}
              for the Android-only capability.
            </li>
            <li>
              <strong>OpenIap.Maui 1.4.0</strong> - adds{' '}
              <code>OpenRedeemOfferCodeAndroidAsync</code> to the generated CLR
              resolver, binds it to the store-aware Android handler, and keeps
              the iOS implementation as an explicit <code>false</code> result.
              The example now calls the SDK API instead of opening a hard-coded
              browser URL.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Integration and upgrade notes
          </h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              The method opens an external store surface; it does not redeem a
              code or return a purchase directly. Apps should keep their normal
              purchase listeners active when possible and always reconcile with{' '}
              <code>getAvailablePurchases</code> when the app resumes.
            </li>
            <li>
              A <code>false</code> result is a supported capability result for
              Amazon, Horizon, Vega, Kepler, and wrapper implementations with an
              explicit zero-value stub. Apps should platform-gate the call,
              because React Native, Expo, and Flutter reject calls from the
              wrong OS, and show an unsupported-store message when an Android
              store returns <code>false</code>.
            </li>
            <li>
              The redemption deep link has no Play Billing Library version
              requirement and does not need <code>initConnection</code> first;
              connection state only affects whether a redeemed purchase can be
              delivered immediately through listeners.
            </li>
          </ul>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              {androidOfferCodeReleases.map(([label, tag]) => (
                <li key={tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },

    // July 20, 2026 - react-native-iap 15.5.4
    {
      id: 'react-native-iap-fetch-products-all-fix-2026-07-20',
      date: new Date('2026-07-20'),
      element: (
        <div
          key="react-native-iap-fetch-products-all-fix-2026-07-20"
          style={noteCardStyle}
        >
          <AnchorLink
            id="react-native-iap-fetch-products-all-fix-2026-07-20"
            level="h4"
          >
            July 20, 2026 - react-native-iap 15.5.4
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Publishes a focused Android patch for the React Native library. The
            OpenIAP Spec and native package versions are unchanged. The
            regression was reported in{' '}
            <a
              href="https://github.com/hyodotdev/openiap/issues/238"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              issue #238
            </a>{' '}
            and fixed in{' '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/239"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              PR #239
            </a>
            .
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>React Native</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>react-native-iap 15.5.4</strong> - fixes Android{' '}
              <code>fetchProducts(&#123; type: &apos;all&apos; &#125;)</code>{' '}
              returning subscriptions as <code>in-app</code> with{' '}
              <code>productStatusAndroid: &apos;not-found&apos;</code>. The
              Android bridge previously expanded <code>all</code> into separate
              in-app and subscription queries and merged them first-match-wins,
              so the in-app query&apos;s not-found placeholder row shadowed the
              real subscription. The bridge now delegates <code>all</code> to
              the native query, so each sku keeps its real product type and
              status, and the internal product-type cache no longer mislabels
              subscription skus (which could break a subsequent{' '}
              <code>requestPurchase</code>).
            </li>
          </ul>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              {fetchProductsAllFixReleases.map(([label, tag]) => (
                <li key={tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },

    // July 20, 2026 - Cross-SDK audit fixes and IAPKit verified-state accuracy
    {
      id: 'cross-sdk-audit-fixes-2026-07-20',
      date: new Date('2026-07-20'),
      element: (
        <div key="cross-sdk-audit-fixes-2026-07-20" style={noteCardStyle}>
          <AnchorLink id="cross-sdk-audit-fixes-2026-07-20" level="h4">
            July 20, 2026 - Cross-SDK audit fixes and IAPKit verified-state
            accuracy
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Publishes coordinated framework releases from a cross-SDK audit (
            <a
              href="https://github.com/hyodotdev/openiap/pull/234"
              target="_blank"
              rel="noopener noreferrer"
            >
              PR #234
            </a>
            ): enforced platform guards in Expo, Google Play purchase
            verification in KMP, an accurate IAPKit verified-state pipeline end
            to end, and a Godot in-app message default fix. The same train ships
            Claude Code parity for the repository tooling (dual-manifest plugin,
            marketplace, and hosted MCP docs) and IAPKit service-side fixes that
            deploy with the dashboard rather than as a package.
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Expo</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>expo-iap 4.6.0</strong> - behavior change:
              platform-suffixed APIs now throw their documented platform error
              when called on the wrong OS. Previously iOS-only wrappers such as{' '}
              <code>getStorefrontIOS</code> could silently succeed on Android,
              and Android-only wrappers surfaced an opaque{' '}
              <code>TypeError</code> instead of the promised error. Callers that
              relied on silent no-ops should gate calls with{' '}
              <code>Platform.OS</code>.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>React Native</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>react-native-iap 15.5.3</strong> - fixes the Android{' '}
              <code>verifyPurchaseWithProvider</code> bridge degrading
              multi-word IAPKit states such as{' '}
              <code>pending-acknowledgment</code> and{' '}
              <code>ready-to-consume</code> to <code>unknown</code>; Android now
              maps enum raw values exactly like iOS.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>KMP</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>kmp-iap 2.6.0</strong> - implements Android{' '}
              <code>verifyPurchase</code> through the Google Play Developer API,
              matching the other OpenIAP wrappers, with{' '}
              <code>validateReceipt</code> delegating to it. The result mapping
              tolerates fields Google omits from real{' '}
              <code>purchases.products</code> responses, so valid purchases no
              longer fail with a parameter-null error.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Godot</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>godot-iap 2.5.2</strong> -{' '}
              <code>InAppMessageParamsAndroid.categories</code> now defaults to
              transactional messages as documented (the GDScript generator
              previously dropped list-typed schema defaults, so{' '}
              <code>show_in_app_messages</code> showed nothing by default).
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>IAPKit</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>Verified states</strong> - Google verification now
              consults the project&apos;s synced product catalog, so an
              unconsumed consumable records <code>READY_TO_CONSUME</code>{' '}
              instead of a <code>PENDING_ACKNOWLEDGMENT</code> that the standard
              verify-then-finish client flow could never clear. The purchases
              view shows these rows as Ready to consume, matching App Store and
              Amazon behavior.
            </li>
            <li>
              <strong>Hardening</strong> - receipt invalidation is now an
              internal-only mutation, and the invalid API key contract is
              documented as 400 for malformed keys and 403 for unknown keys.
              These service-side changes deploy with IAPKit itself and need no
              SDK update.
            </li>
          </ul>

          <div>
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              {crossSdkAuditReleases.map(([label, tag]) => (
                <li key={tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },

    // July 16, 2026 - IAPKit product client payloads
    {
      id: 'iapkit-product-client-payloads-2026-07-16',
      date: new Date('2026-07-16'),
      element: (
        <div
          key="iapkit-product-client-payloads-2026-07-16"
          style={noteCardStyle}
        >
          <AnchorLink id="iapkit-product-client-payloads-2026-07-16" level="h4">
            July 16, 2026 - IAPKit product client payloads
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Publishes OpenIAP Spec 2.4.0 and coordinated native and framework
            patch releases for{' '}
            <a
              href="https://kit.openiap.dev/docs/products"
              target="_blank"
              rel="noreferrer"
            >
              IAPKit product client payloads
            </a>
            . Apps can retrieve small public TOML, JSON, or text documents at
            startup or alongside valid Apple and Google purchase verification.
            The change is additive and backward-compatible: existing calls keep
            their current behavior, and client payload fields are returned only
            when explicitly requested.
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Shared spec and IAPKit</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>OpenIAP Spec 2.4.0</strong> - adds{' '}
              <Link to="/docs/types/verify-purchase-with-provider-props#request-verify-purchase-with-iapkit-props">
                <code>includeClientPayload</code>
              </Link>
              , the store-verified <code>productId</code>, and the optional{' '}
              <Link to="/docs/types/verify-purchase-with-provider-result#iapkit-product-client-payload">
                <code>IapkitProductClientPayload</code>
              </Link>{' '}
              result with format, body, version, and update timestamp. Kotlin
              keeps the published constructor descriptors while exposing the new
              fields additively.
            </li>
            <li>
              <strong>IAPKit product management</strong> - adds a per-project,
              platform, and product editor for public TOML, JSON, or plain-text
              payloads. Bodies are limited to 16 KiB, TOML and JSON are
              validated, and stale dashboard revisions are rejected instead of
              overwriting a newer edit.
            </li>
            <li>
              <strong>IAPKit retrieval</strong> - adds bounded, cursor-paginated
              payload-inclusive catalog reads and a direct endpoint for one
              known product. Store Sync and Reset never push, overwrite, or
              delete this app-owned metadata; a retained payload becomes
              readable again when the matching product returns to the local
              catalog.
            </li>
            <li>
              <strong>IAPKit purchase verification</strong> - optionally
              enriches valid Apple and Google responses using only the product
              ID returned by store verification. Missing payloads and lookup
              failures leave receipt verification intact, while default,
              invalid, Amazon, and Horizon responses omit the payload.
            </li>
            <li>
              <strong>IAPKit lifecycle</strong> - project and account deletion
              now hide pending records immediately, stop in-flight writes and
              sync work, and drain project-owned catalog, payload, verification,
              subscription, webhook, file, key, and metric data in bounded
              batches.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Native packages</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>openiap-apple 2.4.1</strong> - forwards the opt-in through
              Swift and a new additive Objective-C selector, strictly decodes
              the verified product ID and optional payload, and preserves all
              existing selectors. The example finishes only after validity,
              allowed-state, and exact product-identity checks pass.
            </li>
            <li>
              <strong>openiap-google 2.4.1</strong> - forwards the opt-in for
              Play verification, validates the optional payload before exposing
              it, and returns the store-verified product ID. The Android example
              now leaves purchases unacknowledged when verification, state, or
              product identity does not match.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>react-native-iap 15.5.2</strong> - wires the opt-in,
              store-verified product ID, and optional payload through Nitro on
              iOS and Android. Its <code>kitApi</code> helper also adds
              paginated <code>products</code> and direct{' '}
              <code>clientPayload</code> reads.
            </li>
            <li>
              <strong>expo-iap 4.5.2</strong> - exposes the typed native result,
              adds the same product-catalog and direct-payload{' '}
              <code>kitApi</code> helpers, and redacts client payloads from
              native diagnostics.
            </li>
            <li>
              <strong>flutter_inapp_purchase 9.5.1</strong> - carries the opt-in
              and enriched result through Android, iOS, and macOS platform
              channels, fails closed on malformed payload responses, and redacts
              payload bodies from native logs.
            </li>
            <li>
              <strong>godot-iap 2.5.1</strong> - publishes the generated
              GDScript payload types and accepts{' '}
              <code>includeClientPayload</code> through canonical and legacy
              Android verification payloads.
            </li>
            <li>
              <strong>kmp-iap 2.5.1</strong> - forwards the opt-in and maps the
              optional payload and store product ID through both Android and iOS
              bridges while preserving existing Kotlin constructor
              compatibility.
            </li>
            <li>
              <strong>OpenIap.Maui 1.3.1</strong> - exposes the generated CLR
              verification fields and adds <code>ProductsAsync</code> and{' '}
              <code>ClientPayloadAsync</code> to <code>KitApiClient</code>,
              including platform-required bounded cursor pages.
            </li>
          </ul>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Client payloads are public app-readable metadata, not entitlement
            authority or secret storage. Apps must continue granting access from
            receipt validity, an allowed purchase state, and an exact match
            against the store-verified product ID.
          </p>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              {productClientPayloadReleases.map(([label, tag]) => (
                <li key={tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },

    // July 16, 2026 - React Native and Expo build compatibility patches
    {
      id: 'framework-build-compatibility-patches-2026-07-16',
      date: new Date('2026-07-16'),
      element: (
        <div
          key="framework-build-compatibility-patches-2026-07-16"
          style={noteCardStyle}
        >
          <AnchorLink
            id="framework-build-compatibility-patches-2026-07-16"
            level="h4"
          >
            July 16, 2026 - react-native-iap 15.5.1 and expo-iap 4.5.1
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Publishes focused build-compatibility patches for the React Native
            and Expo libraries. The OpenIAP Spec and native package versions are
            unchanged. The React Native update follows{' '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/230"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              PR #230
            </a>
            ; the Expo Android regression was reported in{' '}
            <a
              href="https://github.com/hyodotdev/openiap/issues/228"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              issue #228
            </a>{' '}
            and fixed in{' '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/229"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              PR #229
            </a>
            .
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>react-native-iap 15.5.1</strong> - updates{' '}
              <code>react-native-nitro-modules</code> and Nitrogen to 0.36.1
              while preserving the existing generated iOS and Android bridge
              layout and the Xcode Swift/C++ codegen workaround. There are no
              OpenIAP API changes. Projects that pin Nitro should update to{' '}
              <code>^0.36.1</code>, reinstall native dependencies, and rebuild.
            </li>
            <li>
              <strong>expo-iap 4.5.1</strong> - preserves Expo-compatible Groovy
              method-call syntax for <code>applicationId</code> and{' '}
              <code>namespace</code> while keeping the other Gradle 9
              normalizations. This fixes <code>NO_APP_ID</code> failures from{' '}
              <code>expo run:android</code> after prebuild on Expo SDK 54-57.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Expo upgrade note</h5>
          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            If an existing generated <code>android/app/build.gradle</code>{' '}
            already contains <code>applicationId =</code> or{' '}
            <code>namespace =</code>, upgrading alone does not rewrite it. Back
            up manual native changes, then run{' '}
            <code>npx expo prebuild --platform android --clean</code>, or remove
            only the two <code>=</code> tokens manually.
          </p>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              {frameworkBuildCompatibilityReleases.map(([label, tag]) => (
                <li key={tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },

    // July 14, 2026 - Local and self-hosted IAPKit receipt verification
    {
      id: 'local-self-hosted-iapkit-verification-2026-07-14',
      date: new Date('2026-07-14'),
      element: (
        <div
          key="local-self-hosted-iapkit-verification-2026-07-14"
          style={noteCardStyle}
        >
          <AnchorLink
            id="local-self-hosted-iapkit-verification-2026-07-14"
            level="h4"
          >
            July 14, 2026 - Local and self-hosted IAPKit receipt verification
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Publishes OpenIAP Spec 2.3.1 and coordinated native and framework
            releases that let <code>verifyPurchaseWithProvider</code> target a
            self-hosted or device-reachable local IAPKit origin. Existing
            callers continue to use{' '}
            <a
              href="https://kit.openiap.dev"
              target="_blank"
              rel="noopener noreferrer"
            >
              <code>https://kit.openiap.dev</code>
            </a>
            , while malformed non-origin values fail as developer errors. The
            implementation and physical-device receipt vertical are covered by{' '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/225"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              PR #225
            </a>
            .
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Shared spec and native packages
          </h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>OpenIAP Spec 2.3.1</strong> - adds the optional{' '}
              <Link to="/docs/types/verify-purchase-with-provider-props#request-verify-purchase-with-iapkit-props">
                <code>RequestVerifyPurchaseWithIapkitProps.baseUrl</code>
              </Link>{' '}
              field. It accepts an HTTP(S) origin, keeps the hosted endpoint as
              the default, and requires the API key to come from the same
              IAPKit/Convex deployment.
            </li>
            <li>
              <strong>openiap-apple 2.4.0</strong> - forwards the custom origin
              through Swift and Objective-C verification paths, validates it
              before networking, and preserves the existing Objective-C
              selector.
            </li>
            <li>
              <strong>openiap-google 2.4.0</strong> - routes IAPKit verification
              through a validated custom origin for Google and Amazon receipt
              payloads while leaving the hosted default unchanged.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>react-native-iap 15.5.0</strong> - forwards the custom
              origin through Nitro on iOS and Android and validates hostname,
              IPv4, IPv6, and port forms in Vega/Kepler runtimes.
            </li>
            <li>
              <strong>expo-iap 4.5.0</strong> - adds typed custom-origin
              forwarding and Vega validation while keeping local and hosted
              verification modes distinct.
            </li>
            <li>
              <strong>flutter_inapp_purchase 9.5.0</strong> - carries{' '}
              <code>baseUrl</code> through Dart and the Android, iOS, and macOS
              platform channels.
            </li>
            <li>
              <strong>godot-iap 2.5.0</strong> - normalizes the custom origin in
              legacy payloads and refreshes Android and Apple native artifacts
              with fail-closed native-load checks.
            </li>
            <li>
              <strong>kmp-iap 2.5.0</strong> - forwards the custom origin
              through both Android and iOS bridges.
            </li>
            <li>
              <strong>OpenIap.Maui 1.3.0</strong> - exposes the generated CLR
              property and consumes the coordinated native packages.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Examples and local IAPKit validation
          </h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              The Martie React Native and Expo examples present{' '}
              <code>Local (Device)</code>, <code>Local (IAPKit)</code>,{' '}
              <code>IAPKit</code>, and <code>None (Skip)</code> in that order.
              Local IAPKit uses a device-reachable origin; hosted IAPKit omits
              the override.
            </li>
            <li>
              The compiled-server smoke test fails closed on port ownership and
              exercises <code>POST /v1/purchase/verify</code>; the E2E guide
              separates that smoke check from a live store-receipt proof.
            </li>
            <li>
              A physical iPhone Expo sandbox purchase completed through the
              compiled local IAPKit server and the Martie Dev Convex deployment,
              including transaction finish. The Android selector and ordering
              were verified on a physical device without another purchase.
            </li>
          </ul>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              {localIapkitReleases.map(([label, tag]) => (
                <li key={tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },

    // July 12, 2026 - Purchase safety and lifecycle hardening
    {
      id: 'purchase-safety-lifecycle-release-2026-07-12',
      date: new Date('2026-07-12'),
      element: (
        <div
          key="purchase-safety-lifecycle-release-2026-07-12"
          style={noteCardStyle}
        >
          <AnchorLink
            id="purchase-safety-lifecycle-release-2026-07-12"
            level="h4"
          >
            July 12, 2026 - Purchase safety and lifecycle hardening
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Publishes OpenIAP Spec and Apple 2.3.0 with patch releases for
            Google and the framework SDKs. This release strengthens concurrent
            store operations, callback ownership, typed error delivery, and
            sensitive-value redaction while preserving published public APIs and
            legacy payloads. The full compatibility audit is in{' '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/222"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              PR #222
            </a>
            .
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Shared spec and native packages
          </h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>OpenIAP Spec 2.3.0</strong> - aligns purchase, storefront,
              billing-program, and error contracts across generated SDKs. New
              Billing Choice details remain optional so older native payloads
              continue to decode.
            </li>
            <li>
              <strong>openiap-apple 2.3.0</strong> - hardens StoreKit
              connection, listener, purchase, and transaction lifecycles while
              preserving the complete 2.2.5 Swift and Objective-C API surface.
            </li>
            <li>
              <strong>openiap-google 2.3.1</strong> - prevents concurrent query
              and purchase ownership races, ignores duplicate callbacks, and
              keeps Play, Horizon, and Amazon behavior isolated without exposing
              raw purchase values in diagnostics.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>react-native-iap 15.4.1</strong> - queues Nitro connection
              lifecycle calls, preserves native error metadata, redacts
              sensitive logs, and hardens Vega cancellation and fulfillment.
            </li>
            <li>
              <strong>expo-iap 4.4.1</strong> - safely normalizes malformed
              native errors, removes exact listener instances during teardown,
              and prevents duplicate Vega TV purchase activation.
            </li>
            <li>
              <strong>flutter_inapp_purchase 9.4.1</strong> - preserves typed
              cancellation and native diagnostics across platform channels and
              prevents stale purchase completions from becoming successes.
            </li>
            <li>
              <strong>godot-iap 2.4.1</strong> - hardens Android and iOS
              connection ownership and callback completion while retaining the
              existing public method surface.
            </li>
            <li>
              <strong>kmp-iap 2.4.1</strong> - serializes Play, Horizon, and
              Amazon query and purchase ownership and preserves typed
              cancellation and synchronous failures.
            </li>
            <li>
              <strong>OpenIap.Maui 1.2.2</strong> - carries the native lifecycle
              and error safeguards through the MAUI facade while preserving the
              public 1.2.1 CLR signatures.
            </li>
          </ul>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Regression coverage includes automated native and framework suites
            plus physical Play, Amazon, Apple, Vega, and Horizon flows. Horizon
            catalog, checkout entry, cancellation, and app survival were
            verified without approving the live-price payment dialog.
          </p>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              {purchaseSafetyReleases.map(([label, tag]) => (
                <li key={tag}>
                  <a
                    href={`https://github.com/hyodotdev/openiap/releases/tag/${tag}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
    },

    // July 11, 2026 - Multi-store runtimes, Play Billing 9.1, and SDK parity
    {
      id: 'multi-store-billing-9-1-sdk-release-2026-07-11',
      date: new Date('2026-07-11'),
      element: (
        <div
          key="multi-store-billing-9-1-sdk-release-2026-07-11"
          style={noteCardStyle}
        >
          <AnchorLink
            id="multi-store-billing-9-1-sdk-release-2026-07-11"
            level="h4"
          >
            July 11, 2026 - Multi-store runtimes, Play Billing 9.1, and SDK
            parity
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Publishes the current multi-package release train with OpenIAP Spec
            2.1.0, Google Play Billing Library 9.1.0, Amazon Fire OS and Vega OS
            integrations, IAPKit lifecycle fixes, and product metadata parity
            across the framework SDKs. Fire OS and Vega OS remain experimental;
            Apple adds compatibility fixes without changing its public purchase
            API.
          </p>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Platform packages and IAPKit
          </h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>OpenIAP Spec 2.1.0</strong> - adds Amazon as a store and
              IAPKit verification target, then adds Billing Choice, developer
              billing, dialog, reporting, and in-app message contracts shared by
              every generated SDK.
            </li>
            <li>
              <strong>openiap-google 2.3.0</strong> - ships Play Billing 9.1.0
              with <code>BILLING_CHOICE</code>, renderer selection, Billing
              Choice metadata and information dialog APIs, developer billing
              reporting, and preserved <code>subResponseCode</code> errors.{' '}
              <Link to="/docs/apis/android/show-in-app-messages-android">
                <code>showInAppMessagesAndroid</code>
              </Link>{' '}
              covers transactional and price-increase messages requested in{' '}
              <a
                href="https://github.com/hyodotdev/openiap/issues/221"
                target="_blank"
                rel="noopener noreferrer"
                className="external-link"
              >
                issue #221
              </a>
              .
            </li>
            <li>
              <strong>Android store runtimes</strong> - the same native package
              family now targets Play, Meta Horizon, or Amazon Appstore by
              flavor. Horizon uses Billing Compatibility SDK 2.0.0 and the
              canonical <code>com.meta.horizon.platform.HORIZON_APP_ID</code>{' '}
              key; historical keys remain readable for migration. Amazon
              cancellation is delivered once as <code>user-cancelled</code>, and
              Android callback continuations ignore duplicate completion
              attempts.
            </li>
            <li>
              <strong>openiap-apple 2.2.5</strong> - keeps newer StoreKit paths
              available to Swift 5 language-mode apps when the compiler supports
              them, aligns Xcode 26 signatures, and preserves pricing terms,
              subscription details, offers, and debug metadata across bridges.
            </li>
            <li>
              <strong>IAPKit</strong> - adds Amazon receipt validation and
              end-to-end App Store Connect and Google Play catalog sync. Direct
              Apple/Google verification now creates bindable subscription rows
              for{' '}
              <a
                href="https://github.com/hyodotdev/openiap/issues/209"
                target="_blank"
                rel="noopener noreferrer"
                className="external-link"
              >
                issue #209
              </a>
              ; iOS subscription responses expose stable{' '}
              <code>originalTransactionId</code> identity from{' '}
              <a
                href="https://github.com/hyodotdev/openiap/pull/214"
                target="_blank"
                rel="noopener noreferrer"
                className="external-link"
              >
                PR #214
              </a>
              . Purchase rows are documented as verification snapshots, while
              subscription endpoints and webhooks remain the lifecycle source.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>Framework libraries</h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>react-native-iap 15.4.0</strong> - adds Fire OS and React
              Native for Vega adapters, the complete Billing Choice and in-app
              message surface, bounded Vega fulfillment timeouts, and Nitro
              product metadata preservation.
            </li>
            <li>
              <strong>expo-iap 4.4.0</strong> - adds Fire OS and Vega modules,
              the Billing 9.1 APIs, and config-plugin setup under{' '}
              <code>modules.amazon</code>. The plugin writes canonical Horizon
              metadata and migrates earlier app-id keys.
            </li>
            <li>
              <strong>flutter_inapp_purchase 9.4.0</strong> - adds Play,
              Horizon, and Amazon Android builds plus the Billing 9.1 APIs, and
              preserves standardized offers, pricing terms, discounts,
              installment details, and per-product status during channel
              decoding.
            </li>
            <li>
              <strong>godot-iap 2.4.0</strong> - adds the Play Billing Choice
              APIs, reliable boolean launch results, and typed nested metadata
              decoding. Amazon verification types are shared, but Godot does not
              add a separate Fire OS runtime target in this release.
            </li>
            <li>
              <strong>kmp-iap 2.4.0</strong> - adds Play, Horizon, and Amazon
              targets and the Billing 9.1 APIs, while preserving requested order
              and rich metadata for mixed <code>type: all</code> product
              queries.
            </li>
            <li>
              <strong>OpenIap.Maui 1.2.1</strong> - adds Play, Horizon, and
              Amazon Android packaging plus the Billing 9.1 APIs. Horizon uses
              the 2.0.0 compatibility runtime without pulling Google Billing
              classes into the Horizon artifact.
            </li>
          </ul>

          <h5 style={{ margin: '0 0 0.5rem 0' }}>
            Documentation and release quality
          </h5>
          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              Store setup and example coverage now includes Fire OS, Vega OS,
              Horizon, Play, and Apple flows; duplicate example transaction
              cleanup is suppressed after successful processing. CI also builds
              store-specific KMP and MAUI variants and retries timing-only web
              performance flakes without relaxing byte-size budgets.
            </li>
            <li>
              Release history remains centralized here, with package-specific
              sections for the changelog request in{' '}
              <a
                href="https://github.com/hyodotdev/openiap/issues/206"
                target="_blank"
                rel="noopener noreferrer"
                className="external-link"
              >
                issue #206
              </a>
              . Package-local changelogs continue to point to this page and
              package GitHub Releases.
            </li>
          </ul>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/2.2.5"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  openiap-apple 2.2.5
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/google-2.3.0"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  openiap-google 2.3.0
                </a>{' '}
                (
                <a
                  href="https://central.sonatype.com/artifact/io.github.hyochan.openiap/openiap-google/2.3.0"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Maven Central
                </a>
                )
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/react-native-iap-15.4.0"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  react-native-iap 15.4.0
                </a>{' '}
                (
                <a
                  href="https://www.npmjs.com/package/react-native-iap/v/15.4.0"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  npm
                </a>
                )
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/expo-iap-4.4.0"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  expo-iap 4.4.0
                </a>{' '}
                (
                <a
                  href="https://www.npmjs.com/package/expo-iap/v/4.4.0"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  npm
                </a>
                )
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/flutter-iap-9.4.0"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  flutter_inapp_purchase 9.4.0
                </a>{' '}
                (
                <a
                  href="https://pub.dev/packages/flutter_inapp_purchase/versions/9.4.0"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  pub.dev
                </a>
                )
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/godot-iap-2.4.0"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  godot-iap 2.4.0
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/kmp-iap-2.4.0"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  kmp-iap 2.4.0
                </a>{' '}
                (
                <a
                  href="https://central.sonatype.com/artifact/io.github.hyochan/kmp-iap/2.4.0"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Maven Central
                </a>
                )
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/maui-iap-1.2.1"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  OpenIap.Maui 1.2.1
                </a>{' '}
                (
                <a
                  href="https://www.nuget.org/packages/OpenIap.Maui/1.2.1"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  NuGet
                </a>
                )
              </li>
            </ul>
          </div>
        </div>
      ),
    },

    // July 2, 2026 — iOS cancellation error bridge hotfix
    {
      id: 'ios-cancellation-error-bridge-hotfix-2026-07-02',
      date: new Date('2026-07-02'),
      element: (
        <div
          key="ios-cancellation-error-bridge-hotfix-2026-07-02"
          style={noteCardStyle}
        >
          <AnchorLink
            id="ios-cancellation-error-bridge-hotfix-2026-07-02"
            level="h4"
          >
            July 2, 2026 — iOS cancellation error bridge hotfix
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Publishes React Native and KMP patch releases for iOS cancellation
            errors reported in{' '}
            <a
              href="https://github.com/hyodotdev/openiap/issues/202"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              issue #202
            </a>{' '}
            and fixed in{' '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/203"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              PR #203
            </a>
            . The OpenIAP spec and native Apple package versions are unchanged;
            this release updates the framework bridges that were dropping or
            obscuring the original iOS <code>user-cancelled</code> error code.
          </p>

          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>React Native Nitro error parsing</strong> — iOS{' '}
              <code>NSError</code> messages from Nitro are parsed for embedded
              OpenIAP JSON payloads so <code>syncIOS()</code> and other iOS
              calls preserve <code>ErrorCode.UserCancelled</code> instead of
              falling back to <code>unknown</code> or logging expected user
              cancellation as an error.
            </li>
            <li>
              <strong>KMP iOS completion errors</strong> — KMP now converts iOS
              completion <code>NSError</code> values into{' '}
              <code>PurchaseException</code> with the original{' '}
              <code>PurchaseError.code</code>, message, product ID, and debug
              message metadata from the native bridge.
            </li>
            <li>
              <strong>Cross-SDK audit</strong> — Expo, Flutter, Godot, and MAUI
              were checked for the same iOS error-code loss. They already use
              typed error payloads or preserve native{' '}
              <code>NSError.userInfo</code> metadata, so no matching release
              change was required.
            </li>
            <li>
              <strong>User cancellation behavior</strong> — Apps should continue
              treating <code>UserCancelled</code> / <code>user-cancelled</code>{' '}
              as expected user action, not a service failure.
            </li>
          </ul>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/react-native-iap-15.3.6"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  react-native-iap 15.3.6
                </a>{' '}
                (
                <a
                  href="https://www.npmjs.com/package/react-native-iap/v/15.3.6"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  npm
                </a>
                )
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/kmp-iap-2.3.6"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  kmp-iap 2.3.6
                </a>{' '}
                (
                <a
                  href="https://central.sonatype.com/artifact/io.github.hyochan/kmp-iap/2.3.6"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Maven Central
                </a>
                )
              </li>
            </ul>
          </div>
        </div>
      ),
    },

    // July 2, 2026 — iOS subscription commitment billing plans
    {
      id: 'ios-subscription-commitment-billing-plans-2026-07-02',
      date: new Date('2026-07-02'),
      element: (
        <div
          key="ios-subscription-commitment-billing-plans-2026-07-02"
          style={noteCardStyle}
        >
          <AnchorLink
            id="ios-subscription-commitment-billing-plans-2026-07-02"
            level="h4"
          >
            July 2, 2026 — iOS subscription commitment billing plans
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Publishes SDK releases for StoreKit 26.4 subscription billing plans,
            including monthly billing with a 12-month commitment. Apps can pass{' '}
            <code>RequestSubscriptionIosProps.billingPlanType</code> during
            subscription purchase requests and inspect pricing terms,
            transaction commitment progress, and renewal billing-plan metadata
            from iOS product and purchase payloads. Track the feature request in{' '}
            <a
              href="https://github.com/hyodotdev/openiap/issues/198"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              issue #198
            </a>
            . See the{' '}
            <Link to="/docs/features/subscription#ios-commitment-billing-plans">
              iOS commitment billing plans guide
            </Link>{' '}
            for usage examples and field references. The OpenIAP spec version is
            tracked in <code>openiap-versions.json</code> and is not a
            separately published package release.
          </p>

          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>Billing plan selection</strong> — iOS subscription
              purchases now accept <code>billingPlanType</code> with{' '}
              <code>monthly</code> and <code>up-front</code> values, mapping to
              StoreKit&apos;s{' '}
              <code>Product.PurchaseOption.billingPlanType</code> on iOS,
              iPadOS, macOS, tvOS, and visionOS 26.4+ when compiled with Xcode
              26.5+ / Swift 6.3+.
            </li>
            <li>
              <strong>Introductory offer eligibility correction</strong> —{' '}
              <code>RequestSubscriptionIosProps.compactJWS</code> replaces the
              previous boolean-shaped eligibility override and maps to
              StoreKit&apos;s{' '}
              <code>introductoryOfferEligibility(compactJWS:)</code> purchase
              option.
            </li>
            <li>
              <strong>Pricing terms exposed</strong> — iOS subscription products
              expose <code>pricingTermsIOS</code> and{' '}
              <code>SubscriptionInfoIOS.pricingTerms</code>, including billing
              price, billing period, commitment period, commitment price, and
              subscription offers associated with each pricing term.
            </li>
            <li>
              <strong>Transaction commitment metadata</strong> —{' '}
              <code>PurchaseIOS.billingPlanTypeIOS</code> and{' '}
              <code>PurchaseIOS.commitmentInfoIOS</code> report the selected
              billing plan, current billing-period number, total billing
              periods, commitment price, and commitment expiration date when
              StoreKit returns that data.
            </li>
            <li>
              <strong>Renewal plan visibility</strong> —{' '}
              <code>RenewalInfoIOS.renewalBillingPlanType</code> and{' '}
              <code>RenewalInfoIOS.commitmentInfo</code> surface upcoming
              renewal billing-plan and commitment metadata for active
              subscriptions.
            </li>
            <li>
              <strong>Framework parity</strong> — React Native, Expo, Flutter,
              KMP, Godot, and MAUI receive regenerated types; React Native,
              Flutter, KMP, and Godot also forward the new iOS subscription
              request option through their purchase bridges.
            </li>
            <li>
              <strong>Android behavior unchanged</strong> — openiap-google is
              regenerated for schema parity, but this release does not change
              Google Play or Horizon billing behavior.
            </li>
          </ul>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/2.2.4"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  openiap-apple 2.2.4
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/google-2.2.4"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  openiap-google 2.2.4
                </a>{' '}
                (
                <a
                  href="https://central.sonatype.com/artifact/io.github.hyochan.openiap/openiap-google/2.2.4"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Maven Central
                </a>
                )
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/react-native-iap-15.3.5"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  react-native-iap 15.3.5
                </a>{' '}
                (
                <a
                  href="https://www.npmjs.com/package/react-native-iap/v/15.3.5"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  npm
                </a>
                )
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/expo-iap-4.3.6"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  expo-iap 4.3.6
                </a>{' '}
                (
                <a
                  href="https://www.npmjs.com/package/expo-iap/v/4.3.6"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  npm
                </a>
                )
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/flutter-iap-9.3.7"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  flutter_inapp_purchase 9.3.7
                </a>{' '}
                (
                <a
                  href="https://pub.dev/packages/flutter_inapp_purchase/versions/9.3.7"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  pub.dev
                </a>
                )
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/godot-iap-2.3.4"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  godot-iap 2.3.4
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/kmp-iap-2.3.5"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  kmp-iap 2.3.5
                </a>{' '}
                (
                <a
                  href="https://central.sonatype.com/artifact/io.github.hyochan/kmp-iap/2.3.5"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Maven Central
                </a>
                )
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/maui-iap-1.1.7"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  OpenIap.Maui 1.1.7
                </a>{' '}
                (
                <a
                  href="https://www.nuget.org/packages/OpenIap.Maui/1.1.7"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  NuGet
                </a>
                )
              </li>
            </ul>
          </div>
        </div>
      ),
    },

    // June 28, 2026 — iOS syncIOS cancellation error hotfix
    {
      id: 'ios-syncios-cancellation-error-hotfix-2026-06-28',
      date: new Date('2026-06-28'),
      element: (
        <div
          key="ios-syncios-cancellation-error-hotfix-2026-06-28"
          style={noteCardStyle}
        >
          <AnchorLink
            id="ios-syncios-cancellation-error-hotfix-2026-06-28"
            level="h4"
          >
            June 28, 2026 — iOS syncIOS cancellation error hotfix
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Publishes an iOS hotfix for{' '}
            <Link to="/docs/apis/ios/sync-ios">
              <code>syncIOS()</code>
            </Link>{' '}
            so user-cancelled App Store sign-in prompts surface as{' '}
            <code>user-cancelled</code> instead of <code>service-error</code>.
            The <strong>OpenIAP Spec remains 2.0.2</strong>; this release
            updates the native Apple package and framework-library iOS
            integrations that consume it. Track the fix in{' '}
            <a
              href="https://github.com/hyodotdev/openiap/issues/194"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              issue #194
            </a>{' '}
            and{' '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/195"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              PR #195
            </a>
            .
          </p>

          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>syncIOS cancellation preserved</strong> —{' '}
              <code>AppStore.sync()</code> failures now pass through{' '}
              <code>PurchaseError.wrap</code> so StoreKit cancellation errors
              retain <code>ErrorCode.UserCancelled</code> across the native
              Apple package and framework bridges.
            </li>
            <li>
              <strong>StoreKit error shapes normalized</strong> — cancellation
              is detected from <code>StoreKitError.userCancelled</code>,{' '}
              <code>SKError.paymentCancelled</code>, matching{' '}
              <code>NSError</code> values, and{' '}
              <code>StoreKitError.systemError</code> wrappers.
            </li>
            <li>
              <strong>Framework helper behavior restored</strong> — React Native
              and Expo apps can rely on <code>isUserCancelledError()</code> for
              cancelled <code>syncIOS()</code> prompts instead of treating the
              flow as a service failure.
            </li>
            <li>
              <strong>Wrapper rollout</strong> — React Native, Expo, Flutter,
              KMP, Godot, and MAUI patch releases carry the native Apple
              cancellation mapping through their iOS integrations.
            </li>
            <li>
              <strong>Regression coverage</strong> — Apple package tests cover
              direct StoreKit 2 cancellation, StoreKit 1 payment cancellation,
              raw <code>NSError</code> bridging, and nested system-error
              cancellation.
            </li>
          </ul>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/2.2.3"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  openiap-apple 2.2.3
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/react-native-iap-15.3.4"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  react-native-iap 15.3.4
                </a>{' '}
                (
                <a
                  href="https://www.npmjs.com/package/react-native-iap/v/15.3.4"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  npm
                </a>
                )
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/expo-iap-4.3.5"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  expo-iap 4.3.5
                </a>{' '}
                (
                <a
                  href="https://www.npmjs.com/package/expo-iap/v/4.3.5"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  npm
                </a>
                )
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/flutter-iap-9.3.6"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  flutter_inapp_purchase 9.3.6
                </a>{' '}
                (
                <a
                  href="https://pub.dev/packages/flutter_inapp_purchase/versions/9.3.6"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  pub.dev
                </a>
                )
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/kmp-iap-2.3.4"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  kmp-iap 2.3.4
                </a>{' '}
                (
                <a
                  href="https://central.sonatype.com/artifact/io.github.hyochan/kmp-iap/2.3.4"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Maven Central
                </a>
                )
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/godot-iap-2.3.3"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  godot-iap 2.3.3
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/maui-iap-1.1.6"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  OpenIap.Maui 1.1.6
                </a>{' '}
                (
                <a
                  href="https://www.nuget.org/packages/OpenIap.Maui/1.1.6"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  NuGet
                </a>
                )
              </li>
            </ul>
          </div>
        </div>
      ),
    },

    // June 26, 2026 — fetchProducts all mixed-result parity hotfix
    {
      id: 'fetch-products-all-parity-hotfix-2026-06-26',
      date: new Date('2026-06-26'),
      element: (
        <div
          key="fetch-products-all-parity-hotfix-2026-06-26"
          style={noteCardStyle}
        >
          <AnchorLink
            id="fetch-products-all-parity-hotfix-2026-06-26"
            level="h4"
          >
            June 26, 2026 — fetchProducts all mixed-result parity hotfix
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Publishes a cross-SDK hotfix for{' '}
            <code>{'fetchProducts({ type: "all" })'}</code> so combined product
            queries preserve both in-app products and subscriptions instead of
            collapsing to an empty or product-only result. The{' '}
            <strong>OpenIAP Spec remains 2.0.2</strong>; this release updates
            Android bridge/result mapping and wrapper compatibility layers for{' '}
            <code>openiap-google</code>, <code>expo-iap</code>,{' '}
            <code>flutter_inapp_purchase</code>, and <code>kmp-iap</code>. Track
            the regression in{' '}
            <a
              href="https://github.com/hyodotdev/openiap/issues/192"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              issue #192
            </a>{' '}
            and{' '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/193"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              PR #193
            </a>
            .
          </p>

          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>Mixed all results preserved</strong> — explicit{' '}
              <code>ProductQueryType.All</code> now returns the generated{' '}
              <code>FetchProductsResultAll</code> branch in Google Play,
              Horizon, Expo Android, Flutter Android, and KMP Android/iOS paths
              that participate in the shared result contract.
            </li>
            <li>
              <strong>Default product queries aligned</strong> — omitted{' '}
              <code>ProductRequest.type</code> falls back to{' '}
              <code>ProductQueryType.InApp</code>, matching the schema default
              and docs while keeping explicit <code>All</code> behavior
              available.
            </li>
            <li>
              <strong>Flutter compatibility fixed</strong> — the public{' '}
              <code>fetchProducts&lt;T&gt;()</code> convenience API keeps
              returning typed lists, while{' '}
              <code>queryHandlers.fetchProducts</code> now wraps{' '}
              <code>All</code> results as <code>FetchProductsResultAll</code>{' '}
              instead of dropping subscriptions through the product-only branch.
            </li>
            <li>
              <strong>KMP iOS bridge hardened</strong> — mixed payload decoding
              now preserves valid items even when one native bridge payload
              fails to decode, and falls back by product type only after the
              generated union decoder has been tried.
            </li>
            <li>
              <strong>Expo Onside iOS bridge fixes</strong> — queue mutations
              run on the main actor, available-purchase publishing honors{' '}
              <code>alsoPublishToEventListenerIOS</code>, transaction dates stay
              stable across repeated serialization, and price serialization
              avoids direct binary floating-point formatting.
            </li>
            <li>
              <strong>Audited unchanged SDKs</strong> — React Native, Godot, and
              MAUI already preserve the mixed result contract and do not require
              code changes in this release.
            </li>
          </ul>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/google-2.2.3"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  openiap-google 2.2.3
                </a>{' '}
                (
                <a
                  href="https://central.sonatype.com/artifact/io.github.hyochan.openiap/openiap-google/2.2.3"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Maven Central
                </a>
                )
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/expo-iap-4.3.4"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  expo-iap 4.3.4
                </a>{' '}
                (
                <a
                  href="https://www.npmjs.com/package/expo-iap/v/4.3.4"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  npm
                </a>
                )
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/flutter-iap-9.3.5"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  flutter_inapp_purchase 9.3.5
                </a>{' '}
                (
                <a
                  href="https://pub.dev/packages/flutter_inapp_purchase/versions/9.3.5"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  pub.dev
                </a>
                )
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/kmp-iap-2.3.3"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  kmp-iap 2.3.3
                </a>{' '}
                (
                <a
                  href="https://central.sonatype.com/artifact/io.github.hyochan/kmp-iap/2.3.3"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Maven Central
                </a>
                )
              </li>
            </ul>
          </div>
        </div>
      ),
    },

    // June 23, 2026 — Flutter Swift Package Manager support
    {
      id: 'flutter-swift-package-manager-support-2026-06-23',
      date: new Date('2026-06-23'),
      element: (
        <div
          key="flutter-swift-package-manager-support-2026-06-23"
          style={noteCardStyle}
        >
          <AnchorLink
            id="flutter-swift-package-manager-support-2026-06-23"
            level="h4"
          >
            June 23, 2026 — Flutter Swift Package Manager support
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Publishes <strong>flutter_inapp_purchase 9.3.4</strong> with
            platform-specific Swift Package Manager manifests for iOS and macOS.
            This release packages the Flutter plugin&apos;s native Swift sources
            so Flutter&apos;s SwiftPM integration can resolve both the generated{' '}
            <code>FlutterFramework</code> package and OpenIAP&apos;s Swift
            package without relying on the removed root manifest. The{' '}
            <strong>OpenIAP Spec remains 2.0.2</strong>. Track the change in{' '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/161"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              PR #161
            </a>
            .
          </p>

          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>Native SwiftPM manifests</strong> — adds package manifests
              under <code>ios/flutter_inapp_purchase/</code> and{' '}
              <code>macos/flutter_inapp_purchase/</code>, matching
              Flutter&apos;s generated SwiftPM layout for plugin packages.
            </li>
            <li>
              <strong>OpenIAP package dependency</strong> — declares OpenIAP as
              a SwiftPM dependency with the correct <code>OpenIAP</code> package
              and product name so the plugin&apos;s StoreKit bridge can import
              the native OpenIAP module.
            </li>
            <li>
              <strong>CocoaPods compatibility preserved</strong> — keeps the
              existing iOS and macOS podspec flows working while pointing them
              at the new Swift source layout.
            </li>
            <li>
              <strong>Generated artifact hygiene</strong> — ignores Flutter and
              Xcode SwiftPM generated files such as{' '}
              <code>Flutter/ephemeral/Packages</code> and{' '}
              <code>xcshareddata/swiftpm</code> outputs.
            </li>
            <li>
              <strong>CI parity coverage</strong> — the SDK parity audit now
              checks the new Flutter SwiftPM manifests and generated llms root
              symlinks so path drift is caught before release.
            </li>
            <li>
              <strong>Expo local release builds</strong> —{' '}
              <code>expo-iap 4.3.3</code> updates the local OpenIAP config
              plugin so Expo release builds that link the monorepo&apos;s local{' '}
              <code>:openiap-google</code> module apply the selected{' '}
              <code>play</code> or <code>horizon</code> flavor to transitive
              Android library modules such as <code>:expo</code>, avoiding
              Gradle variant ambiguity during <code>assembleRelease</code>.
            </li>
          </ul>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/flutter-iap-9.3.4"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  flutter_inapp_purchase 9.3.4
                </a>{' '}
                (
                <a
                  href="https://pub.dev/packages/flutter_inapp_purchase/versions/9.3.4"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  pub.dev
                </a>
                )
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/expo-iap-4.3.3"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  expo-iap 4.3.3
                </a>{' '}
                (
                <a
                  href="https://www.npmjs.com/package/expo-iap/v/4.3.3"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  npm
                </a>
                )
              </li>
            </ul>
          </div>
        </div>
      ),
    },

    // June 23, 2026 — Android already-owned purchase recovery hotfix
    {
      id: 'android-already-owned-recovery-hotfix-2026-06-23',
      date: new Date('2026-06-23'),
      element: (
        <div
          key="android-already-owned-recovery-hotfix-2026-06-23"
          style={noteCardStyle}
        >
          <AnchorLink
            id="android-already-owned-recovery-hotfix-2026-06-23"
            level="h4"
          >
            June 23, 2026 — Android already-owned purchase recovery hotfix
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Publishes an Android hotfix for Google Play Billing flows that
            return <code>ITEM_ALREADY_OWNED</code> from{' '}
            <code>launchBillingFlow</code> before Play returns a purchase update
            callback. The <strong>OpenIAP Spec remains 2.0.2</strong>; this
            rollout changes native Android recovery behavior and wrapper package
            metadata only. Track the fix in{' '}
            <a
              href="https://github.com/hyodotdev/openiap/issues/166"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              issue #166
            </a>{' '}
            and{' '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/189"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              PR #189
            </a>
            .
          </p>

          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>Direct Play Billing recovery</strong> — when Google Play
              reports <code>ITEM_ALREADY_OWNED</code>, openiap-google now calls{' '}
              <code>queryPurchasesAsync</code> immediately and returns only the
              owned purchases matching the in-flight request SKUs.
            </li>
            <li>
              <strong>No purchase ownership cache</strong> — the recovery path
              does not store entitlement state locally. Apps that want an
              explicit user-facing restore flow should still guide users to
              restore through{' '}
              <Link to="/docs/apis/get-available-purchases">
                <code>getAvailablePurchases()</code>
              </Link>
              .
            </li>
            <li>
              <strong>Subscription offer metadata preserved</strong> — for
              subscriptions, the requested offer token is mapped back to the
              matching base plan so recovered purchases keep the expected{' '}
              <code>currentPlanId</code> metadata when Play can provide it.
            </li>
            <li>
              <strong>Listener dispatch made concurrency-safe</strong> — the
              Android Play listener sets now use thread-safe iteration so
              listener add/remove calls cannot race purchase or error delivery.
            </li>
            <li>
              <strong>Regression coverage</strong> — Android tests now cover
              duplicate concurrent owned-purchase callbacks, SKU filtering,
              subscription base-plan preservation, and exception-safe fallback
              completion.
            </li>
            <li>
              <strong>Framework rollout</strong> — React Native, Expo, Flutter,
              KMP, Godot, and MAUI patch releases carry the{' '}
              <code>openiap-google 2.2.2</code> Android fix through their normal
              package managers.
            </li>
          </ul>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/google-2.2.2"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  openiap-google 2.2.2
                </a>{' '}
                (
                <a
                  href="https://central.sonatype.com/artifact/io.github.hyochan.openiap/openiap-google/2.2.2"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Maven Central
                </a>
                )
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/react-native-iap-15.3.3"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  react-native-iap 15.3.3
                </a>{' '}
                (
                <a
                  href="https://www.npmjs.com/package/react-native-iap/v/15.3.3"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  npm
                </a>
                )
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/expo-iap-4.3.2"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  expo-iap 4.3.2
                </a>{' '}
                (
                <a
                  href="https://www.npmjs.com/package/expo-iap/v/4.3.2"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  npm
                </a>
                )
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/flutter-iap-9.3.3"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  flutter_inapp_purchase 9.3.3
                </a>{' '}
                (
                <a
                  href="https://pub.dev/packages/flutter_inapp_purchase/versions/9.3.3"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  pub.dev
                </a>
                )
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/kmp-iap-2.3.2"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  kmp-iap 2.3.2
                </a>{' '}
                (
                <a
                  href="https://central.sonatype.com/artifact/io.github.hyochan/kmp-iap/2.3.2"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Maven Central
                </a>
                )
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/godot-iap-2.3.2"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  godot-iap 2.3.2
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/maui-iap-1.1.5"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  OpenIap.Maui 1.1.5
                </a>{' '}
                (
                <a
                  href="https://www.nuget.org/packages/OpenIap.Maui/1.1.5"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  NuGet
                </a>
                )
              </li>
            </ul>
          </div>
        </div>
      ),
    },

    // May 27, 2026 — iOS subscription group ID product field
    {
      id: 'ios-subscription-group-id-product-field-2026-05-27',
      date: new Date('2026-05-27'),
      element: (
        <div
          key="ios-subscription-group-id-product-field-2026-05-27"
          style={noteCardStyle}
        >
          <AnchorLink
            id="ios-subscription-group-id-product-field-2026-05-27"
            level="h4"
          >
            May 27, 2026 — iOS subscription group ID product field
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Publishes SDK patch releases so iOS subscription products expose the
            App Store subscription group identifier directly as{' '}
            <code>ProductSubscriptionIOS.subscriptionGroupIdIOS</code>.{' '}
            <code>subscriptionInfoIOS</code> remains deprecated: apps should use{' '}
            <code>subscriptionOffers</code> for offer metadata and{' '}
            <code>subscriptionGroupIdIOS</code> for intro-offer eligibility
            checks. This addresses{' '}
            <a
              href="https://github.com/hyodotdev/openiap/issues/147"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              issue #147
            </a>
            .
          </p>

          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>Direct subscription group access</strong> — iOS
              subscription products returned from{' '}
              <Link to="/docs/apis/fetch-products">
                <code>fetchProducts()</code>
              </Link>{' '}
              now carry <code>subscriptionGroupIdIOS</code>, avoiding reads from
              deprecated <code>subscriptionInfoIOS.subscriptionGroupId</code>.
            </li>
            <li>
              <strong>StoreKit mapping</strong> — openiap-apple maps StoreKit
              2&apos;s <code>Product.SubscriptionInfo.subscriptionGroupID</code>{' '}
              into the new product field for auto-renewable subscriptions.
            </li>
            <li>
              <strong>Framework parity</strong> — React Native, Expo, Flutter,
              KMP, Godot, and MAUI receive regenerated types; the React Native,
              Flutter, KMP, and Godot bridges also pass the iOS field through
              their native product payloads.
            </li>
            <li>
              <strong>Deprecation guidance clarified</strong> — generated type
              comments now direct offer data to <code>subscriptionOffers</code>{' '}
              and the App Store group id to <code>subscriptionGroupIdIOS</code>.
            </li>
            <li>
              <strong>Android behavior unchanged</strong> — openiap-google is
              regenerated for schema parity, but this patch does not change
              Google Play product or purchase behavior.
            </li>
          </ul>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/2.2.3"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  openiap-apple 2.2.3
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/google-2.2.2"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  openiap-google 2.2.2
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/react-native-iap-15.3.2"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  react-native-iap 15.3.2
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/expo-iap-4.3.2"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  expo-iap 4.3.2
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/flutter-iap-9.3.2"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  flutter_inapp_purchase 9.3.2
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/godot-iap-2.3.2"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  godot-iap 2.3.2
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/kmp-iap-2.3.2"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  kmp-iap 2.3.2
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/maui-iap-1.1.2"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  OpenIap.Maui 1.1.2
                </a>
              </li>
            </ul>
          </div>
        </div>
      ),
    },

    // May 19, 2026 — Android Billing callback race hotfix
    {
      id: 'android-billing-callback-race-hotfix-2026-05-19',
      date: new Date('2026-05-19'),
      element: (
        <div
          key="android-billing-callback-race-hotfix-2026-05-19"
          style={noteCardStyle}
        >
          <AnchorLink
            id="android-billing-callback-race-hotfix-2026-05-19"
            level="h4"
          >
            May 19, 2026 — Android Billing callback race hotfix
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Publishes an Android hotfix for intermittent Google Play Billing
            callback races that could crash with <code>Already resumed</code>{' '}
            while restoring or querying purchases. The{' '}
            <strong>OpenIAP Spec remains 2.0.2</strong>; this rollout changes
            native Android callback handling only and does not add GraphQL
            fields, enum cases, or API operations. Track the fix in{' '}
            <a
              href="https://github.com/hyodotdev/openiap/issues/158"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              issue #158
            </a>{' '}
            and{' '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/159"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              PR #159
            </a>
            .
          </p>

          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>Google Play restore crash fixed</strong> —{' '}
              <code>queryPurchasesAsync</code> completions are now single-shot,
              preventing duplicate or racing BillingClient callbacks from
              resuming the same coroutine twice.
            </li>
            <li>
              <strong>Shared continuation guard</strong> — Play and Horizon
              callback bridges now use a reusable atomic resume guard instead of
              the non-atomic <code>isActive</code>-then-<code>resume</code>{' '}
              pattern.
            </li>
            <li>
              <strong>Purchase launch side effects guarded</strong> — duplicate{' '}
              <code>queryProductDetailsAsync</code> callbacks in{' '}
              <code>requestPurchase</code> can no longer launch the billing flow
              or emit terminal purchase results more than once.
            </li>
            <li>
              <strong>Regression coverage</strong> — the Android test suite now
              includes a duplicate concurrent BillingClient callback test for
              purchase queries and product-detail lookup.
            </li>
            <li>
              <strong>Framework rollout</strong> — React Native, Expo, Flutter,
              KMP, Godot, and MAUI patch releases carry the{' '}
              <code>openiap-google 2.2.1</code> dependency metadata so Android
              apps receive the native fix through their usual package manager.
            </li>
          </ul>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/google-2.2.1"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  openiap-google 2.2.1
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/react-native-iap-15.3.1"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  react-native-iap 15.3.1
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/expo-iap-4.3.1"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  expo-iap 4.3.1
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/flutter-iap-9.3.1"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  flutter_inapp_purchase 9.3.1
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/godot-iap-2.3.1"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  godot-iap 2.3.1
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/kmp-iap-2.3.1"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  kmp-iap 2.3.1
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/maui-iap-1.1.1"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  OpenIap.Maui 1.1.1
                </a>
              </li>
            </ul>
          </div>
        </div>
      ),
    },

    // May 17, 2026 — SDK minor maintenance release
    {
      id: 'sdk-minor-maintenance-2026-05-17',
      date: new Date('2026-05-17'),
      element: (
        <div key="sdk-minor-maintenance-2026-05-17" style={noteCardStyle}>
          <AnchorLink id="sdk-minor-maintenance-2026-05-17" level="h4">
            May 17, 2026 — SDK minor maintenance release
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Publishes native and framework SDK minor releases for repository
            hardening, release automation fixes, and example cleanup. The{' '}
            <strong>OpenIAP Spec remains 2.0.2</strong>; this rollout does not
            add GraphQL fields, enum cases, or API operations. The minor version
            signal covers SDK packaging and support-surface cleanup, including
            removal of unsupported standalone Amazon and React Native Expo
            example paths.
          </p>

          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>Release automation</strong> — hardens the Apple, Google,
              docs, and framework release workflows so version commits, tags,
              artifacts, and generated release notes stay consistent across
              concurrent package releases.
            </li>
            <li>
              <strong>SDK parity and correctness</strong> — aligns framework
              bridges with the native Apple and Google packages while tightening
              platform-specific validation, subscription, webhook, and
              alternative-billing paths.
            </li>
            <li>
              <strong>Debugging examples</strong> — restores raw purchase,
              offer, and app-account tokens in example/debug surfaces so
              developers can inspect store responses during local testing.
            </li>
            <li>
              <strong>Unsupported surfaces removed</strong> — React Native no
              longer ships the Expo example; Expo users should use{' '}
              <code>expo-iap</code>. Flutter removes the standalone Amazon
              plugin path until Amazon support is formalized through the Android
              flavor plan.
            </li>
            <li>
              <strong>Documentation refresh</strong> — updates setup guides,
              package ownership metadata, and OpenIAP documentation links
              without changing the published spec contract.
            </li>
          </ul>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/2.2.0"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  openiap-apple 2.2.0
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/google-2.2.0"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  openiap-google 2.2.0
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/react-native-iap-15.3.0"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  react-native-iap 15.3.0
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/expo-iap-4.3.0"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  expo-iap 4.3.0
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/flutter-iap-9.3.0"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  flutter_inapp_purchase 9.3.0
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/godot-iap-2.3.0"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  godot-iap 2.3.0
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/kmp-iap-2.3.0"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  kmp-iap 2.3.0
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/maui-iap-1.1.0"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  OpenIap.Maui 1.1.0
                </a>
              </li>
            </ul>
          </div>
        </div>
      ),
    },

    // May 13, 2026 — OpenIAP Spec 2.0.2 purchase update replay controls
    {
      id: 'openiap-spec-2-0-2-purchase-update-replay-controls',
      date: new Date('2026-05-13'),
      element: (
        <div
          key="openiap-spec-2-0-2-purchase-update-replay-controls"
          style={noteCardStyle}
        >
          <AnchorLink
            id="openiap-spec-2-0-2-purchase-update-replay-controls"
            level="h4"
          >
            May 13, 2026 — OpenIAP Spec 2.0.2 purchase update replay controls
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Tracks <strong>OpenIAP Spec 2.0.2</strong> with{' '}
            <code>PurchaseUpdatedListenerOptions</code> and an iOS-only{' '}
            <code>dedupeTransactionIOS</code> flag. StoreKit can replay the same
            unfinished transaction through request and transaction-update paths
            during a single connection session. OpenIAP now gives developers an
            explicit choice: keep <code>dedupeTransactionIOS</code> omitted or{' '}
            <code>true</code> to receive one purchase success event per iOS
            transaction ID, or set <code>dedupeTransactionIOS: false</code> when
            you want StoreKit replay events for diagnostics or custom duplicate
            handling. Android ignores this iOS-only option. The patch rollout
            carries this behavior through openiap-apple, openiap-google, and all
            six framework SDKs. Track the fix in{' '}
            <a
              href="https://github.com/hyodotdev/openiap/issues/152"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              issue #152
            </a>{' '}
            and{' '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/153"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              PR #153
            </a>
            .
          </p>

          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>Listener-level opt-in</strong> — React Native and Expo
              accept <code>dedupeTransactionIOS</code> on{' '}
              <code>purchaseUpdatedListener</code>; Flutter, KMP, MAUI, and
              Godot expose equivalent stream or signal-level options without
              changing default purchase success handling.
            </li>
            <li>
              <strong>Native debugging preserved</strong> — openiap-apple no
              longer drops duplicate StoreKit updates before framework bridges
              can observe them. Default listeners dedupe duplicate transaction
              IDs, while listeners with <code>dedupeTransactionIOS: false</code>{' '}
              receive the replay.
            </li>
            <li>
              <strong>Platform scope</strong> — this option is only meaningful
              on iOS because Android does not have the same StoreKit replay
              path; Android SDKs accept the generated field for parity and
              ignore it at runtime.
            </li>
            <li>
              <strong>Docs and type sync</strong> — the generated GQL types now
              include <code>PurchaseUpdatedListenerOptions</code> across Swift,
              Kotlin, TypeScript, Dart, GDScript, and C#.
            </li>
            <li>
              <strong>Usage guide</strong> — see{' '}
              <Link to="/docs/events/purchase-updated-listener">
                purchaseUpdatedListener
              </Link>{' '}
              for the default behavior and opt-in examples.
            </li>
          </ul>

          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/2.1.9"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  openiap-apple 2.1.9
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/google-2.1.5"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  openiap-google 2.1.5
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/react-native-iap-15.2.4"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  react-native-iap 15.2.4
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/expo-iap-4.2.8"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  expo-iap 4.2.8
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/flutter-iap-9.2.8"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  flutter_inapp_purchase 9.2.8
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/godot-iap-2.2.10"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  godot-iap 2.2.10
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/kmp-iap-2.2.8"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  kmp-iap 2.2.8
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/maui-iap-1.0.4"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  OpenIap.Maui 1.0.4
                </a>
              </li>
            </ul>
          </div>
        </div>
      ),
    },

    // May 13, 2026 — godot-iap 2.2.9 macOS Gatekeeper packaging fix
    {
      id: 'godot-iap-2-2-9-macos-gatekeeper-packaging',
      date: new Date('2026-05-13'),
      element: (
        <div
          key="godot-iap-2-2-9-macos-gatekeeper-packaging"
          style={noteCardStyle}
        >
          <AnchorLink
            id="godot-iap-2-2-9-macos-gatekeeper-packaging"
            level="h4"
          >
            May 13, 2026 — godot-iap 2.2.9 macOS Gatekeeper packaging fix
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Publishes <strong>godot-iap 2.2.9</strong> with hardened release
            packaging for Godot projects opened on macOS. The default release
            zip now ships only the iOS GDExtension frameworks and Android AAR
            needed for mobile export, so Godot no longer loads unnotarized or
            invalid-signature macOS runtime frameworks from the addon when users
            install the package on macOS. See{' '}
            <a
              href="https://github.com/hyodotdev/openiap/discussions/154"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              discussion #154
            </a>
            .
          </p>

          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>macOS-safe default artifact</strong> — release zips now
              exclude <code>addons/godot-iap/bin/macos</code> unless the release
              workflow is explicitly run with notarized macOS runtime frameworks
              enabled.
            </li>
            <li>
              <strong>Accurate GDExtension metadata</strong> — the generated
              default <code>godot_iap.gdextension</code> declares iOS only, and
              macOS <code>x86_64</code> entries are emitted only when both macOS
              framework binaries actually contain that architecture.
            </li>
            <li>
              <strong>Signed local macOS builds</strong> — source builds now
              ad-hoc sign and strict-verify the macOS frameworks, and the
              checked-in macOS binaries have matching arm64-only declarations.
            </li>
            <li>
              <strong>Notarized macOS path</strong> — maintainers can still
              publish macOS runtime frameworks by enabling the optional
              notarization path, which signs, notarizes, staples, and verifies
              the frameworks before upload.
            </li>
          </ul>

          {/* Package Releases */}
          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/godot-iap-2.2.9"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  godot-iap 2.2.9
                </a>
              </li>
            </ul>
          </div>
        </div>
      ),
    },

    // May 10, 2026 — godot-iap 2.2.8 iOS export embedding patch
    {
      id: 'godot-iap-2-2-8-ios-export-framework-embedding',
      date: new Date('2026-05-10'),
      element: (
        <div
          key="godot-iap-2-2-8-ios-export-framework-embedding"
          style={noteCardStyle}
        >
          <AnchorLink
            id="godot-iap-2-2-8-ios-export-framework-embedding"
            level="h4"
          >
            May 10, 2026 — godot-iap 2.2.8 iOS export framework embedding patch
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Publishes <strong>godot-iap 2.2.8</strong> for the iOS export
            workflow. GodotIap now registers its iOS frameworks during export so
            Xcode receives <code>GodotIap.framework</code> and{' '}
            <code>SwiftGodotRuntime.framework</code> as embedded framework
            bundles automatically. The release also ships the post-export fixer
            inside the addon package for projects that were exported with an
            older plugin version. See{' '}
            <a
              href="https://github.com/hyodotdev/openiap/discussions/146"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              discussion #146
            </a>{' '}
            and{' '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/148"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              PR #148
            </a>
            .
          </p>

          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>Automatic iOS embedding</strong> — the Godot export plugin
              now supports iOS export presets and adds both Swift GDExtension
              frameworks to Xcode&apos;s <strong>Embed Frameworks</strong> build
              phase when the plugin is enabled.
            </li>
            <li>
              <strong>Post-export fallback</strong> —{' '}
              <code>fix_ios_embed.sh</code> is included in release artifacts and
              can repair existing exports by copying missing framework{' '}
              <code>Info.plist</code> files, normalizing framework bundle
              references, and avoiding duplicate framework link entries.
            </li>
            <li>
              <strong>Safer Xcode project handling</strong> — the fixer now asks
              users to set <code>XCODEPROJ</code> when multiple{' '}
              <code>.xcodeproj</code> files are present, rather than silently
              patching the first project it finds.
            </li>
            <li>
              <strong>Setup docs</strong> — the{' '}
              <Link to="/docs/setup/framework/godot">Godot setup guide</Link>{' '}
              now documents automatic framework embedding first and keeps manual
              Xcode / <code>Info.plist</code> steps as fallback guidance.
            </li>
          </ul>

          {/* Package Releases */}
          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/godot-iap-2.2.8"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  godot-iap 2.2.8
                </a>
              </li>
            </ul>
          </div>
        </div>
      ),
    },

    // May 8, 2026 — openiap-apple 2.1.8 promoted IAP cold-start fix
    {
      id: 'apple-2-1-8-promoted-iap-cold-start',
      date: new Date('2026-05-08'),
      element: (
        <div key="apple-2-1-8-promoted-iap-cold-start" style={noteCardStyle}>
          <AnchorLink id="apple-2-1-8-promoted-iap-cold-start" level="h4">
            May 8, 2026 — openiap-apple 2.1.8 promoted IAP cold-start fix
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Ships <strong>openiap-apple 2.1.8</strong> and framework-library
            patch releases for an iOS promoted-purchase cold-start race. The App
            Store can deliver a promoted purchase intent before a framework
            bridge is ready — before React Native / Expo JavaScript, Flutter
            Dart, Godot GDScript, KMP, or MAUI code has registered listeners or
            called <Link to="/docs/apis/init-connection">initConnection()</Link>
            {'. The shared '}
            <strong>openiap-apple</strong> StoreKit runtime now captures that
            intent at native module launch, keeps promoted purchase observation
            independent from connection teardown, and lets each wrapper replay
            the pending product through{' '}
            <Link to="/docs/events/ios/promoted-product-listener-ios">
              promotedProductListenerIOS
            </Link>{' '}
            and{' '}
            <Link to="/docs/apis/ios/get-promoted-product-ios">
              getPromotedProductIOS()
            </Link>
            {'. Track the fix in '}
            <a
              href="https://github.com/hyodotdev/openiap/issues/143"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              issue #143
            </a>{' '}
            and{' '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/144"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              PR #144
            </a>
            {'.'}
          </p>

          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>Cold-start delivery</strong> — promoted App Store purchase
              intents are captured in openiap-apple before any framework runtime
              has finished booting, including when the app is force-quit and
              relaunched by the purchase intent URL.
            </li>
            <li>
              <strong>Framework bridge replay</strong> — React Native, Expo,
              Flutter, Godot, KMP, and MAUI consumers can still receive the
              pending promoted product when their listener registration happens
              after the native StoreKit callback.
            </li>
            <li>
              <strong>Wrapper package updates</strong> — the framework releases
              pick up the new Apple runtime and keep each bridge&apos;s public
              promoted-purchase listener aligned with the shared iOS behavior.
              Expo additionally registers an AppDelegate subscriber so generated
              projects instantiate the Apple runtime early enough for promoted
              IAP callbacks.
            </li>
            <li>
              <strong>No API changes</strong> — apps should continue using{' '}
              <code>promotedProductListenerIOS</code> with{' '}
              <code>requestPurchase()</code>; only the deprecated{' '}
              <code>requestPurchaseOnPromotedProductIOS</code> helper remains
              deprecated.
            </li>
          </ul>

          {/* Package Releases */}
          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/2.1.8"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  openiap-apple 2.1.8
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/react-native-iap-15.2.3"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  react-native-iap 15.2.3
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/expo-iap-4.2.7"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  expo-iap 4.2.7
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/flutter-iap-9.2.7"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  flutter_inapp_purchase 9.2.7
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/godot-iap-2.2.7"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  godot-iap 2.2.7
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/kmp-iap-2.2.7"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  kmp-iap 2.2.7
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/maui-iap-1.0.3"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  maui-iap 1.0.3
                </a>
              </li>
            </ul>
          </div>
        </div>
      ),
    },

    // May 8, 2026 — openiap-apple + framework SDK iOS connection teardown patches
    {
      id: 'apple-2-1-7-framework-ios-connection-teardown-patches',
      date: new Date('2026-05-08'),
      element: (
        <div
          key="apple-2-1-7-framework-ios-connection-teardown-patches"
          style={noteCardStyle}
        >
          <AnchorLink
            id="apple-2-1-7-framework-ios-connection-teardown-patches"
            level="h4"
          >
            May 8, 2026 — openiap-apple + framework SDK iOS connection teardown
            patches
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Publishes <strong>openiap-apple 2.1.7</strong> and framework-library
            patch releases for an iOS lifecycle race where{' '}
            <Link to="/docs/apis/end-connection">endConnection()</Link> could
            run while{' '}
            <Link to="/docs/apis/init-connection">initConnection()</Link> was
            still preparing StoreKit resources. The crash was reported from an{' '}
            <Link to="/docs/setup/framework/expo">expo-iap</Link> unmount path,
            but the shared Apple runtime is consumed by all framework SDKs, so
            the native Apple patch and six framework patches are released
            together. See{' '}
            <a
              href="https://github.com/hyodotdev/openiap/issues/140"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              issue #140
            </a>{' '}
            and{' '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/142"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              PR #142
            </a>
            .
          </p>

          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>iOS lifecycle fix</strong> — connection teardown now
              cancels and waits for in-flight initialization before clearing
              listener tasks, pending StoreKit work, product cache state, and
              promoted-purchase observer registration.
            </li>
            <li>
              <strong>Unmount-safe cleanup</strong> — duplicate cleanup calls
              from JS hooks and native module destruction share the same
              teardown path, reducing the crash window on physical iOS devices.
            </li>
            <li>
              <strong>Listener stability</strong> — subscription billing issue
              listeners restore the StoreKit message stream after reconnects
              while avoiding duplicate stream tasks when one is already active.
            </li>
            <li>
              <strong>No API changes</strong> — app code can keep calling{' '}
              <code>initConnection()</code> and <code>endConnection()</code> the
              same way; direct SPM/CocoaPods consumers should upgrade
              openiap-apple, and framework consumers should upgrade their
              wrapper package.
            </li>
          </ul>

          {/* Package Releases */}
          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/2.1.7"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  openiap-apple 2.1.7
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/react-native-iap-15.2.2"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  react-native-iap 15.2.2
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/expo-iap-4.2.6"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  expo-iap 4.2.6
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/flutter-iap-9.2.6"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  flutter_inapp_purchase 9.2.6
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/godot-iap-2.2.6"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  godot-iap 2.2.6
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/kmp-iap-2.2.6"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  kmp-iap 2.2.6
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/maui-iap-1.0.2"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  maui-iap 1.0.2
                </a>
              </li>
            </ul>
          </div>
        </div>
      ),
    },

    // May 8, 2026 — maui-iap 1.0.2 namespace corrective release
    {
      id: 'maui-iap-1-0-1-openiap-namespace',
      date: new Date('2026-05-08'),
      element: (
        <div key="maui-iap-1-0-1-openiap-namespace" style={noteCardStyle}>
          <AnchorLink id="maui-iap-1-0-1-openiap-namespace" level="h4">
            May 8, 2026 — maui-iap v1.0.2 OpenIap namespace update
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Publishes a corrective <strong>maui-iap 1.0.2</strong> patch so the
            public C# namespace matches the package name and documentation.
            Generated OpenIAP types now live under <code>OpenIap</code>. Apps
            import <code>OpenIap.Maui</code> and access the MAUI facade as{' '}
            <code>Iap.Instance</code>. See{' '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/141"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              PR #141
            </a>
            .
          </p>

          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>Namespace cleanup</strong> — C# apps should import{' '}
              <code>using OpenIap;</code> for generated records, enums, and
              resolver interfaces, plus <code>using OpenIap.Maui;</code> for the
              MAUI facade.
            </li>
            <li>
              <strong>Generated type sync</strong> — the C# generator now emits{' '}
              <code>namespace OpenIap;</code>, and the MAUI package copy of{' '}
              <code>Types.cs</code> stays byte-for-byte synced from GQL.
            </li>
            <li>
              <strong>Docs and examples</strong> — MAUI setup, API examples,
              event examples, README snippets, and LLM reference files now show
              the same <code>OpenIap</code> imports users receive from NuGet.
            </li>
          </ul>

          {/* Package Releases */}
          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/maui-iap-1.0.2"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  maui-iap 1.0.2
                </a>{' '}
                (
                <a
                  href="https://www.nuget.org/packages/OpenIap.Maui/1.0.2"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="external-link"
                >
                  NuGet
                </a>
                )
              </li>
            </ul>
          </div>
        </div>
      ),
    },

    // May 6, 2026 — maui-iap 1.0.0 published
    {
      id: 'maui-iap-1-0-0',
      date: new Date('2026-05-06'),
      element: (
        <div key="maui-iap-1-0-0" style={noteCardStyle}>
          <AnchorLink id="maui-iap-1-0-0" level="h4">
            May 6, 2026 — maui-iap v1.0.0 .NET MAUI release
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Published the first official{' '}
            <Link to="/docs/setup/framework/maui">maui-iap</Link>{' '}
            <strong>1.0.0</strong> package on NuGet. This gives .NET MAUI apps
            the same OpenIAP product, purchase, subscription, listener, and
            verification model used by the existing framework SDKs, backed by
            the current native Apple and Google packages.
          </p>

          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>maui-iap 1.0.0</strong> — new NuGet package{' '}
              <code>OpenIap.Maui</code> for iOS, Android, and macCatalyst apps
              using .NET MAUI / C# 12.
            </li>
            <li>
              <strong>Single-package MAUI install</strong> — Android and iOS
              native bindings are private implementation details packed into the
              main NuGet, so apps only reference <code>OpenIap.Maui</code>.
            </li>
            <li>
              <strong>Example parity</strong> — the MAUI example mirrors the
              Expo sample flows for all products, purchase flow, subscription
              flow, available purchases, alternative billing, and offer codes.
            </li>
            <li>
              <strong>IAPKit helper parity</strong> — MAUI exposes{' '}
              <code>Iap.KitApi</code> so apps can use the same status,
              entitlements, and bind-user flow as the TypeScript SDKs.
            </li>
          </ul>

          {/* Package Releases */}
          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/maui-iap-1.0.0"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  maui-iap 1.0.0
                </a>{' '}
                (
                <a
                  href="https://www.nuget.org/packages/OpenIap.Maui/1.0.0"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="external-link"
                >
                  NuGet
                </a>
                )
              </li>
            </ul>
          </div>
        </div>
      ),
    },

    // May 7, 2026 — non-Godot SDK parity + native API wiring guardrails
    {
      id: 'apple-2-1-6-google-2-1-4-sdk-parity',
      date: new Date('2026-05-07'),
      element: (
        <div key="apple-2-1-6-google-2-1-4-sdk-parity" style={noteCardStyle}>
          <AnchorLink id="apple-2-1-6-google-2-1-4-sdk-parity" level="h4">
            May 7, 2026 — Non-Godot SDK parity patch releases
          </AnchorLink>

          <p
            style={{
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Tightens the non-Godot SDK surface around the{' '}
            <Link to="/docs/setup/framework/expo">expo-iap</Link> example SSOT.
            Apple and Google now expose the native wiring needed by the
            framework examples, while CI gains a parity audit that fails when a
            new library, route, product id, generated operation, or shared
            generated helper drifts from the SSOT. See{' '}
            <a
              href="https://github.com/hyodotdev/openiap/pull/134"
              target="_blank"
              rel="noopener noreferrer"
              className="external-link"
            >
              PR #134
            </a>
            .
          </p>

          <ul
            style={{
              marginBottom: '1rem',
              paddingLeft: '1.25rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>openiap-apple 2.1.6</strong> — adds the cross-platform{' '}
              <Link to="/docs/apis/get-storefront">
                <code>getStorefront()</code>
              </Link>{' '}
              protocol/store/module path and ObjC bridge wrappers, with{' '}
              <Link to="/docs/apis/get-storefront">
                <code>getStorefrontIOS()</code>
              </Link>{' '}
              delegating to the unified method for backward compatibility.
            </li>
            <li>
              <strong>openiap-google 2.1.4</strong> — wires Play and Horizon
              handler bundles for{' '}
              <Link to="/docs/apis/get-storefront">
                <code>getStorefront</code>
              </Link>
              , legacy alternative billing helpers, and Billing Programs APIs
              such as{' '}
              <Link to="/docs/apis/android/is-billing-program-available-android">
                <code>isBillingProgramAvailableAndroid</code>
              </Link>
              ,{' '}
              <Link to="/docs/apis/android/launch-external-link-android">
                <code>launchExternalLinkAndroid</code>
              </Link>
              , and{' '}
              <Link to="/docs/apis/android/create-billing-program-reporting-details-android">
                <code>createBillingProgramReportingDetailsAndroid</code>
              </Link>
              . This release also improves Android <code>QueryProduct</code>{' '}
              failures with Billing response code, debug message, queried
              product IDs, product type, and empty-result diagnostics.
            </li>
            <li>
              <strong>Example parity</strong> — Expo, React Native classic,
              React Native Expo, Flutter, KMP, MAUI, Apple, and Google examples
              now share the same product ids, route set, storefront usage, and
              alternative billing flow.
            </li>
            <li>
              <strong>Framework SDK patches</strong> — Expo, React Native,
              Flutter, and KMP patch releases pick up the new native
              Apple/Google versions and ship the synchronized examples and
              tests. React Native's latest published patch for this rollout is{' '}
              <code>15.2.1</code>. No breaking JS, Dart, or Kotlin API changes
              are required for this parity patch.
            </li>
            <li>
              <strong>SSOT enforcement</strong> — new{' '}
              <code>bun run audit:parity</code> check compares the Expo example,
              generated GraphQL operations, generated type copies, and non-Godot
              library registry; the root CI workflow runs it on SDK/API/example
              changes.
            </li>
          </ul>

          <p
            style={{
              marginBottom: 0,
              fontSize: '0.9rem',
              color: 'var(--text-secondary)',
            }}
          >
            Godot remains intentionally excluded from this parity gate until its
            example parity and automated verification are brought into the same
            release lane.
          </p>

          {/* Package Releases */}
          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
              marginTop: '1rem',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/2.1.6"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  openiap-apple 2.1.6
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/google-2.1.4"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  openiap-google 2.1.4
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/react-native-iap-15.2.1"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  react-native-iap 15.2.1
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/expo-iap-4.2.5"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  expo-iap 4.2.5
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/flutter-iap-9.2.5"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  flutter_inapp_purchase 9.2.5
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/kmp-iap-2.2.5"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  kmp-iap 2.2.5
                </a>
              </li>
            </ul>
          </div>
        </div>
      ),
    },

    // May 5, 2026 — IAPKit kit-api shipped to all SDKs
    {
      id: 'releases-2026-05-05',
      date: new Date('2026-05-05'),
      element: (
        <div key="releases-2026-05-05" style={noteCardStyle}>
          <AnchorLink id="releases-2026-05-05" level="h4">
            May 5, 2026
          </AnchorLink>

          <div style={{ marginTop: '0.75rem', marginBottom: '1.5rem' }}>
            <h5 style={{ margin: '0 0 0.5rem 0' }}>
              IAPKit <code>kit-api</code> wired across every SDK
            </h5>
            <p
              style={{
                marginBottom: '1rem',
                color: 'var(--text-secondary)',
              }}
            >
              Picks up the kit hosted backend rollout (
              <a
                href="https://github.com/hyodotdev/openiap/pull/124"
                target="_blank"
                rel="noopener noreferrer"
                className="external-link"
              >
                PR #124
              </a>
              ): every wrapper SDK and both native packages now expose a typed{' '}
              <code>kit-api</code> client for hosted purchase verification,
              subscription state, and product sync.
            </p>

            <ul
              style={{
                marginBottom: '1rem',
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <strong>OpenIAP client specification</strong> — added the{' '}
                <code>kit-api</code> typed client. Spec bumped to{' '}
                <code>2.1.0</code>.
              </li>
              <li>
                <strong>packages/apple</strong> — <code>Types.swift</code>{' '}
                regenerated with kit-api request and response shapes.
              </li>
              <li>
                <strong>packages/google</strong> — <code>Types.kt</code>{' '}
                regenerated and exposes the same kit-api surface as Apple.
              </li>
              <li>
                <strong>expo-iap</strong> &amp;{' '}
                <strong>react-native-iap</strong> — added{' '}
                <code>kit-api.ts</code>.
              </li>
              <li>
                <strong>flutter_inapp_purchase</strong> —{' '}
                <code>types.dart</code> now mirrors the kit-api shapes generated
                from the OpenIAP client specification.
              </li>
              <li>
                <strong>kmp-iap</strong> — expanded <code>Types.kt</code> for
                the new kit-api payloads.
              </li>
              <li>
                <strong>godot-iap</strong> — regenerated <code>types.gd</code>;
                the addon now ships with the same kit verification path the
                other SDKs use.
              </li>
            </ul>

            <p
              style={{
                marginBottom: 0,
                fontSize: '0.9rem',
                color: 'var(--text-secondary)',
              }}
            >
              The legacy{' '}
              <a
                href="https://api.iapkit.com"
                target="_blank"
                rel="noopener noreferrer"
              >
                <code>api.iapkit.com</code>
              </a>{' '}
              redirect still forwards to{' '}
              <a
                href="https://kit.openiap.dev"
                target="_blank"
                rel="noopener noreferrer"
              >
                <code>kit.openiap.dev</code>
              </a>{' '}
              until <strong>August 12, 2026</strong> — apps that pick up these
              package versions move off the redirect in one upgrade.
            </p>
          </div>

          {/* Package Releases */}
          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/2.1.5"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  openiap-apple 2.1.5
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/google-2.1.2"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  openiap-google 2.1.2
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/expo-iap-4.2.4"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  expo-iap 4.2.4
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/flutter-iap-9.2.4"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  flutter_inapp_purchase 9.2.4
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/kmp-iap-2.2.4"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  kmp-iap 2.2.4
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/godot-iap-2.2.4"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  godot-iap 2.2.4
                </a>
              </li>
            </ul>
          </div>
        </div>
      ),
    },

    // May 4, 2026 — Kit CI/BuildKit hardening
    {
      id: 'releases-2026-05-04',
      date: new Date('2026-05-04'),
      element: (
        <div key="releases-2026-05-04" style={noteCardStyle}>
          <AnchorLink id="releases-2026-05-04" level="h4">
            May 4, 2026
          </AnchorLink>

          <div style={{ marginTop: '0.75rem', marginBottom: '1.5rem' }}>
            <h5 style={{ margin: '0 0 0.5rem 0' }}>
              IAPKit CI and BuildKit hardening
            </h5>
            <p
              style={{
                marginBottom: '0.75rem',
                fontSize: '0.9rem',
                color: 'var(--text-secondary)',
              }}
            >
              <strong>Build &amp; deploy:</strong>{' '}
              <code>VITE_KIT_MIXPANEL_TOKEN</code> is now passed as a BuildKit
              secret (<code>--build-secret</code>) instead of an{' '}
              <code>ARG</code>/<code>ENV</code> pair, with a{' '}
              <code>VITE_KIT_MIXPANEL_TOKEN_HASH</code> cache-bust ARG expanded
              inside the <code>RUN</code> command so token rotations actually
              invalidate the cached <code>bun run build:all</code> layer.{' '}
              <code>deploy-prod.sh</code> now prefers <code>sha256sum</code>{' '}
              with a <code>shasum -a 256</code> fallback for macOS.
            </p>

            <p
              style={{
                marginBottom: 0,
                fontSize: '0.9rem',
                color: 'var(--text-secondary)',
              }}
            >
              <strong>CI bumps:</strong> <code>actions/checkout@v4</code> →{' '}
              <code>v6</code>, <code>docker/setup-buildx-action@v3</code> →{' '}
              <code>v4</code>, <code>docker/build-push-action@v6</code> →{' '}
              <code>v7</code>.
            </p>
          </div>
        </div>
      ),
    },

    // April 25, 2026 — SDK parity patch: wire every type-declared handler end-to-end
    {
      id: 'releases-2026-04-25',
      date: new Date('2026-04-25'),
      element: (
        <div key="releases-2026-04-25" style={noteCardStyle}>
          <AnchorLink id="releases-2026-04-25" level="h4">
            April 25, 2026
          </AnchorLink>

          <div style={{ marginTop: '0.75rem', marginBottom: '1.5rem' }}>
            <h5 style={{ margin: '0 0 0.5rem 0' }}>
              SDK parity patch — every type-declared handler now has a runtime
              path
            </h5>
            <p
              style={{
                marginBottom: '1rem',
                color: 'var(--text-secondary)',
              }}
            >
              Closes{' '}
              <a
                href="https://github.com/hyodotdev/openiap/issues/104"
                target="_blank"
                rel="noopener noreferrer"
                className="external-link"
              >
                issue #104
              </a>{' '}
              (Flutter <code>beginRefundRequestIOS</code> declared but never
              implemented) and every other instance of the same pattern found
              via a systematic 3-pass audit across all five wrapper SDKs. After
              this release, every handler declared in each library's generated
              types file has a complete runtime path (public API + native bridge
              + handlers-bundle wiring where applicable).
            </p>

            <ul
              style={{
                marginBottom: '1rem',
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <strong>packages/apple</strong> — added <code>@objc</code>{' '}
                bridge for <code>requestPurchaseOnPromotedProductIOS</code> and{' '}
                <code>deepLinkToSubscriptions</code> so kmp-iap cinterop can
                reach them.
              </li>
              <li>
                <strong>flutter_inapp_purchase</strong> — added 7 missing iOS
                query handlers (<code>beginRefundRequestIOS</code>,{' '}
                <code>currentEntitlementIOS</code>,{' '}
                <code>latestTransactionIOS</code>,{' '}
                <code>isTransactionVerifiedIOS</code>,{' '}
                <code>getTransactionJwsIOS</code>,{' '}
                <code>getReceiptDataIOS</code>,{' '}
                <code>canPresentExternalPurchaseNoticeIOS</code>), fixed
                channel-name drift on <code>syncIOS</code>/
                <code>subscriptionStatusIOS</code>/
                <code>getAppTransactionIOS</code>, and wired{' '}
                <code>verifyPurchase</code> plus three Android billing-program
                handlers into the <code>MutationHandlers</code> bundle.
              </li>
              <li>
                <strong>kmp-iap</strong> — replaced 5{' '}
                <code>UnsupportedOperationException</code> stubs in{' '}
                <code>iosMain</code> with real ObjC bridge calls for{' '}
                <code>beginRefundRequestIOS</code>, <code>syncIOS</code>,{' '}
                <code>getAllTransactionsIOS</code>,{' '}
                <code>requestPurchaseOnPromotedProductIOS</code>, and{' '}
                <code>deepLinkToSubscriptions</code>.
              </li>
              <li>
                <strong>expo-iap</strong> — exported{' '}
                <code>consumePurchaseAndroid</code> (previously asymmetric vs{' '}
                <code>acknowledgePurchaseAndroid</code>) and{' '}
                <code>getStorefrontIOS</code> deprecated alias.
              </li>
              <li>
                <strong>react-native-iap</strong> — exported{' '}
                <code>validateReceiptIOS</code> deprecated alias.
              </li>
              <li>
                <strong>godot-iap</strong> — added <code>validate_receipt</code>
                , <code>validate_receipt_ios</code>, and three iOS 18.1+{' '}
                <code>ExternalPurchaseCustomLink</code> methods across the
                GDExtension Swift bridge and GDScript public API.
              </li>
            </ul>

            <p
              style={{
                marginBottom: 0,
                fontSize: '0.9rem',
                color: 'var(--text-secondary)',
              }}
            >
              The knowledge base gained an{' '}
              <a
                href="https://github.com/hyodotdev/openiap/blob/main/knowledge/internal/04-platform-packages.md#sdk-parity-checklist-critical--prevents-declared-but-not-implemented"
                target="_blank"
                rel="noopener noreferrer"
                className="external-link"
              >
                SDK Parity Checklist
              </a>{' '}
              so future schema additions cannot reintroduce phantom interfaces.
              See{' '}
              <a
                href="https://github.com/hyodotdev/openiap/pull/105"
                target="_blank"
                rel="noopener noreferrer"
                className="external-link"
              >
                PR #105 (https://github.com/hyodotdev/openiap/pull/105)
              </a>{' '}
              for the full diff.
            </p>
          </div>

          {/* Package Releases */}
          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/2.1.4"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  openiap-apple 2.1.4
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/expo-iap-4.2.3"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  expo-iap 4.2.3
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/flutter-iap-9.2.3"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  flutter_inapp_purchase 9.2.3
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/kmp-iap-2.2.3"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  kmp-iap 2.2.3
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/godot-iap-2.2.3"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  godot-iap 2.2.3
                </a>
              </li>
            </ul>
          </div>
        </div>
      ),
    },

    // April 24, 2026 — IAPKit verification host migration shipped in native patches
    {
      id: 'releases-2026-04-24',
      date: new Date('2026-04-24'),
      element: (
        <div key="releases-2026-04-24" style={noteCardStyle}>
          <AnchorLink id="releases-2026-04-24" level="h4">
            April 24, 2026
          </AnchorLink>

          <div style={{ marginTop: '0.75rem', marginBottom: '1.5rem' }}>
            <h5 style={{ margin: '0 0 0.5rem 0' }}>
              IAPKit verification host migrated to{' '}
              <a
                href="https://kit.openiap.dev"
                target="_blank"
                rel="noopener noreferrer"
              >
                <code>kit.openiap.dev</code>
              </a>
            </h5>
            <p
              style={{
                marginBottom: '1rem',
                color: 'var(--text-secondary)',
              }}
            >
              The IAPKit purchase verification service moved from{' '}
              <a
                href="https://api.iapkit.com"
                target="_blank"
                rel="noopener noreferrer"
              >
                <code>api.iapkit.com</code>
              </a>{' '}
              to{' '}
              <a
                href="https://kit.openiap.dev"
                target="_blank"
                rel="noopener noreferrer"
              >
                <code>kit.openiap.dev</code>
              </a>
              . Only the host changed — the request/response shape,
              authentication (<code>Authorization: Bearer &lt;apiKey&gt;</code>
              ), and the <code>/v1/purchase/verify</code> path are identical. No
              client code changes are required once you pick up the latest
              package versions.
            </p>
            <ul
              style={{
                marginBottom: '1rem',
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <strong>Old:</strong>{' '}
                <a
                  href="https://api.iapkit.com/v1/purchase/verify"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <code>https://api.iapkit.com/v1/purchase/verify</code>
                </a>
              </li>
              <li>
                <strong>New:</strong>{' '}
                <a
                  href="https://kit.openiap.dev/v1/purchase/verify"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <code>https://kit.openiap.dev/v1/purchase/verify</code>
                </a>
              </li>
              <li>
                API keys are now issued from{' '}
                <a
                  href="https://kit.openiap.dev"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="external-link"
                >
                  kit.openiap.dev
                </a>
                .
              </li>
            </ul>
            <p
              style={{
                marginBottom: 0,
                fontSize: '0.9rem',
                color: 'var(--text-secondary)',
              }}
            >
              The legacy{' '}
              <a
                href="https://api.iapkit.com"
                target="_blank"
                rel="noopener noreferrer"
              >
                <code>api.iapkit.com</code>
              </a>{' '}
              host redirects to{' '}
              <a
                href="https://kit.openiap.dev"
                target="_blank"
                rel="noopener noreferrer"
              >
                <code>kit.openiap.dev</code>
              </a>{' '}
              until <strong>August 12, 2026</strong>. Upgrade before that date
              to avoid verification failures.
            </p>
          </div>

          {/* Package Releases */}
          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/2.1.3"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  openiap-apple 2.1.3
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/google-2.1.1"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  openiap-google 2.1.1
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/expo-iap-4.2.2"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  expo-iap 4.2.2
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/flutter-iap-9.2.2"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  flutter_inapp_purchase 9.2.2
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/kmp-iap-2.2.2"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  kmp-iap 2.2.2
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/godot-iap-2.2.2"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  godot-iap 2.2.2
                </a>
              </li>
            </ul>
          </div>
        </div>
      ),
    },

    // April 17, 2026 — Advanced Commerce & Transaction History
    {
      id: 'releases-2026-04-17',
      date: new Date('2026-04-17'),
      element: (
        <div key="releases-2026-04-17" style={noteCardStyle}>
          <AnchorLink id="releases-2026-04-17" level="h4">
            April 17, 2026
          </AnchorLink>

          <div style={{ marginTop: '0.75rem', marginBottom: '1.5rem' }}>
            <h5 style={{ margin: '0 0 0.5rem 0' }}>
              Advanced Commerce API &amp; Transaction History
            </h5>

            <p style={{ marginBottom: '1rem', fontSize: '0.9rem' }}>
              <strong>iOS — Advanced Commerce Info (iOS 18.4+):</strong>
            </p>
            <ul
              style={{
                marginBottom: '1rem',
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                New <code>AdvancedCommerceInfoIOS</code> type with nested{' '}
                <code>AdvancedCommerceItemIOS</code>,{' '}
                <code>AdvancedCommerceItemDetailsIOS</code>, and{' '}
                <code>AdvancedCommerceRefundIOS</code> types.
              </li>
              <li>
                New <code>advancedCommerceInfoIOS</code> field on{' '}
                <Link to="/docs/types/purchase">
                  <code>PurchaseIOS</code>
                </Link>{' '}
                — present only for transactions using the Advanced Commerce API
                with generic SKU purchases.
              </li>
              <li>
                Contains item details, tax info, and refund data from{' '}
                <code>Transaction.AdvancedCommerceInfo</code>.
              </li>
            </ul>

            <p style={{ marginBottom: '1rem', fontSize: '0.9rem' }}>
              <strong>
                iOS — Full Transaction History (
                <code>getAllTransactionsIOS</code>):
              </strong>
            </p>
            <ul
              style={{
                marginBottom: '1rem',
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                New{' '}
                <Link to="/docs/apis/ios/get-all-transactions-ios">
                  <code>getAllTransactionsIOS()</code>
                </Link>{' '}
                query returns the full StoreKit 2 transaction history as{' '}
                <Link to="/docs/types/purchase">
                  <code>PurchaseIOS</code>
                </Link>{' '}
                values.
              </li>
              <li>
                Requires the{' '}
                <code>SKIncludeConsumableInAppPurchaseHistory</code> Info.plist
                key for finished consumables to be included (iOS 18+).
              </li>
              <li>
                Unlike <code>getAvailablePurchases</code>, always returns the
                iOS-specific{' '}
                <Link to="/docs/types/purchase">
                  <code>PurchaseIOS</code>
                </Link>{' '}
                shape.
              </li>
            </ul>

            <p style={{ marginBottom: '1rem', fontSize: '0.9rem' }}>
              <strong>References:</strong>
            </p>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <a href="/docs/types/purchase">AdvancedCommerceInfoIOS Type</a>
              </li>
              <li>
                <a href="/docs/apis/ios/get-all-transactions-ios">
                  getAllTransactionsIOS API
                </a>
              </li>
            </ul>
          </div>

          {/* Package Releases */}
          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/2.1.2"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  openiap-apple 2.1.2
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/expo-iap-4.2.1"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  expo-iap 4.2.1
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/flutter-iap-9.2.1"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  flutter_inapp_purchase 9.2.1
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/kmp-iap-2.2.1"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  kmp-iap 2.2.1
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/godot-iap-2.2.1"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  godot-iap 2.2.1
                </a>
              </li>
            </ul>
          </div>
        </div>
      ),
    },

    // April 16, 2026 — combined release note
    {
      id: 'releases-2026-04-16',
      date: new Date('2026-04-16'),
      element: (
        <div key="releases-2026-04-16" style={noteCardStyle}>
          <AnchorLink id="releases-2026-04-16" level="h4">
            April 16, 2026
          </AnchorLink>

          {/* subscriptionBillingIssue event */}
          <div style={{ marginTop: '0.75rem', marginBottom: '1.5rem' }}>
            <h5 style={{ margin: '0 0 0.5rem 0' }}>
              Cross-platform <code>subscriptionBillingIssue</code> event
            </h5>
            <p
              style={{
                marginBottom: '1rem',
                color: 'var(--text-secondary)',
              }}
            >
              Until now, catching a failed payment before the platform silently
              downgrades or cancels a subscription required running your own
              server and polling Apple/Google Server-to-Server Notifications.
              With the new <code>subscriptionBillingIssue</code> event, apps can
              detect billing problems purely on the client — no backend
              infrastructure needed. Listen for the event, deep-link the user to
              the platform&apos;s subscription management screen via{' '}
              <code>deepLinkToSubscriptions</code>, and turn involuntary churn
              into a recoverable moment.
            </p>

            <ul
              style={{
                marginBottom: '1rem',
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <strong>Schema:</strong> new{' '}
                <code>IapEvent.SubscriptionBillingIssue</code> enum value and{' '}
                <code>subscriptionBillingIssue: Purchase!</code> subscription in{' '}
                <code>event.graphql</code>. Payload is the affected{' '}
                <Link to="/docs/types/purchase">
                  <code>Purchase</code>
                </Link>
                .
              </li>
              <li>
                <strong>iOS:</strong> registered via{' '}
                <code>subscriptionBillingIssueListener</code> on{' '}
                <code>OpenIapModule</code>. Starts a{' '}
                <code>StoreKit.Message.messages</code> loop (iOS 18+), and on{' '}
                <code>.billingIssue</code> scans{' '}
                <code>Transaction.currentEntitlements</code> for subscriptions
                whose renewal state is <code>.inBillingRetryPeriod</code> or{' '}
                <code>.inGracePeriod</code>, emitting one event per match.
                Silent no-op on iOS 17 and earlier, and on macOS / tvOS /
                watchOS / visionOS.
              </li>
              <li>
                <strong>Android (Play flavor):</strong> registered via{' '}
                <code>addSubscriptionBillingIssueListener</code>. Fires during{' '}
                <code>getAvailablePurchases</code> for each purchase with{' '}
                <code>isSuspendedAndroid == true</code>; deduped by purchase
                token across the session.
              </li>
              <li>
                <strong>Android (Horizon flavor):</strong> explicit no-op — the
                Horizon Billing Compatibility SDK targets Play Billing 7.0 and
                does not expose a suspended-subscription signal. Calling{' '}
                <code>addSubscriptionBillingIssueListener</code> logs a warning
                and returns; the listener is never invoked.
              </li>
              <li>
                <strong>Recommended UX:</strong> on fire, direct the user to{' '}
                <code>deepLinkToSubscriptions</code> so they can update payment
                method in the platform subscription center.
              </li>
            </ul>
          </div>

          {/* Version bumps */}
          <div
            style={{
              paddingTop: '1rem',
              marginBottom: '1.5rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>Package Releases</h5>
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.25rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/2.1.0"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  openiap-apple 2.1.0
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/google-2.1.0"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  openiap-google 2.1.0
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/react-native-iap-15.2.0"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  react-native-iap 15.2.0
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/expo-iap-4.1.0"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  expo-iap 4.1.0
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/flutter-iap-9.2.0"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  flutter_inapp_purchase 9.2.0
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/kmp-iap-2.2.0"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  kmp-iap 2.2.0
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/godot-iap-2.2.0"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  godot-iap 2.2.0
                </a>
              </li>
            </ul>
          </div>

          {/* Android minSdk lint fix */}
          <div
            style={{
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h5 style={{ margin: '0 0 0.5rem 0' }}>
              Android: minSdk 23 Lint Fix
            </h5>
            <p style={{ color: 'var(--text-secondary)' }}>
              Fixed an Android lint error in <code>openiap-google</code> where{' '}
              <code>ConcurrentHashMap.newKeySet()</code> (API 24+) was used
              while <code>minSdk</code> is 23. Replaced with{' '}
              <code>Collections.newSetFromMap(ConcurrentHashMap())</code> which
              is available from API 1. This was introduced in the{' '}
              <code>subscriptionBillingIssue</code> event feature.
            </p>
          </div>
        </div>
      ),
    },
    // Subscription replacement + debug message diagnostics - Apr 15, 2026
    {
      id: 'subscription-replacement-and-debug-message-2026-04-15',
      date: new Date('2026-04-15'),
      element: (
        <div
          key="subscription-replacement-and-debug-message-2026-04-15"
          style={noteCardStyle}
        >
          <AnchorLink
            id="subscription-replacement-and-debug-message-2026-04-15"
            level="h4"
          >
            Subscription Replacement Wiring & Billing Debug Messages - April 15,
            2026
          </AnchorLink>

          <p
            style={{
              marginTop: '0.75rem',
              marginBottom: '1.5rem',
              color: 'var(--text-secondary)',
            }}
          >
            Two connected Android fixes. First, the newer per-product
            subscription replacement path now actually reaches the native layer
            on flutter_inapp_purchase. Second, Google Play&apos;s raw{' '}
            <code>BillingResult.debugMessage</code> is now forwarded through{' '}
            <code>PurchaseError</code>, so callers can read the specific reason
            Play rejected a replacement flow instead of just seeing a generic
            &quot;Invalid arguments&quot;.
          </p>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.5rem 0' }}>
              <a
                href="https://github.com/hyodotdev/openiap/releases/tag/google-2.0.0"
                target="_blank"
                rel="noopener noreferrer"
              >
                openiap-google 2.0.0
              </a>
            </h5>
            <ul
              style={{ margin: 0, paddingLeft: '1.25rem', fontSize: '0.9rem' }}
            >
              <li>
                <strong>
                  Breaking: <code>OpenIapError</code> error types are now data
                  classes
                </strong>{' '}
                — every error returned by <code>fromBillingResponseCode</code> (
                <code>DeveloperError</code>, <code>PurchaseFailed</code>,{' '}
                <code>UserCancelled</code>, <code>ServiceUnavailable</code>,{' '}
                <code>BillingUnavailable</code>, <code>ItemUnavailable</code>,{' '}
                <code>BillingError</code>, <code>ItemAlreadyOwned</code>,{' '}
                <code>ItemNotOwned</code>, <code>ServiceDisconnected</code>,{' '}
                <code>FeatureNotSupported</code>, <code>ServiceTimeout</code>,{' '}
                <code>UnknownError</code>) now accepts an optional{' '}
                <code>debugMessage: String?</code>. This is a source-breaking
                change for direct Kotlin consumers: references like{' '}
                <code>throw OpenIapError.DeveloperError</code> must become{' '}
                <code>throw OpenIapError.DeveloperError()</code>. Companion{' '}
                <code>.CODE</code> / <code>.MESSAGE</code> accesses and{' '}
                <code>is OpenIapError.X</code> type checks are unchanged. Hence
                the major version bump.
              </li>
              <li>
                <strong>
                  Feat: surface Google Play&apos;s{' '}
                  <code>BillingResult.debugMessage</code>
                </strong>{' '}
                — <code>fromBillingResponseCode</code> forwards Play&apos;s raw
                debug text into the error instance for every response code, and{' '}
                <code>OpenIapError.toJSON()</code> emits a{' '}
                <code>debugMessage</code> key so downstream framework libraries
                can surface the reason Play rejected a purchase (offer token
                mismatch, subscription group conflict, etc.). The{' '}
                <code>launchBillingFlow</code> sync-failure path now also
                produces <code>DeveloperError</code> (matching the{' '}
                <code>onPurchasesUpdated</code> async path) instead of a generic{' '}
                <code>PurchaseFailed</code> for <code>DEVELOPER_ERROR</code>{' '}
                response codes.
              </li>
              <li>
                <strong>
                  Schema: add <code>ServiceTimeout</code> to the shared{' '}
                  <code>ErrorCode</code> enum
                </strong>{' '}
                so the code comes from{' '}
                <code>ErrorCode.ServiceTimeout.rawValue</code> like every other
                entry instead of a hand-typed string literal.
              </li>
            </ul>
            <p
              style={{
                margin: '0.5rem 0 0',
                fontSize: '0.85rem',
                color: 'var(--text-secondary)',
              }}
            >
              <a
                href="https://central.sonatype.com/artifact/io.github.hyochan.openiap/openiap-google/2.0.0"
                target="_blank"
                rel="noopener noreferrer"
              >
                openiap-google
              </a>{' '}
              ·{' '}
              <a
                href="https://central.sonatype.com/artifact/io.github.hyochan.openiap/openiap-google-horizon/2.0.0"
                target="_blank"
                rel="noopener noreferrer"
              >
                openiap-google-horizon
              </a>
            </p>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.5rem 0' }}>
              <a
                href="https://github.com/hyodotdev/openiap/releases/tag/2.0.0"
                target="_blank"
                rel="noopener noreferrer"
              >
                openiap-apple 2.0.0
              </a>
            </h5>
            <ul
              style={{ margin: 0, paddingLeft: '1.25rem', fontSize: '0.9rem' }}
            >
              <li>
                <strong>
                  Breaking: <code>ErrorCode</code> gains{' '}
                  <code>.serviceTimeout</code>
                </strong>{' '}
                — the shared spec schema adds <code>ServiceTimeout</code>, so
                the Swift <code>ErrorCode</code> enum picks up a new case. Any
                Swift consumer that does an exhaustive <code>switch</code> on{' '}
                <code>ErrorCode</code> without a <code>default:</code> branch
                will need to add a <code>.serviceTimeout</code> case (or a
                fallback), hence the major bump per SemVer. The enum is not{' '}
                <code>@frozen</code>, so switches with{' '}
                <code>@unknown default</code> keep working without changes.
              </li>
              <li>
                <strong>
                  Feat: <code>PurchaseError.debugMessage</code>
                </strong>{' '}
                — the generated <code>PurchaseError</code> struct gains an
                optional <code>debugMessage: String?</code> field that mirrors
                the Android side. <code>makePurchaseError(...)</code> accepts a{' '}
                <code>debugMessage:</code> parameter, and the StoreKit catch
                sites (product query, promoted product, promotional offer
                failure) now forward <code>error.localizedDescription</code>{' '}
                into it so iOS callers get the same structured diagnostic shape.
              </li>
              <li>
                The Swift codegen plugin emits <code>= nil</code> defaults on
                nullable struct properties so existing memberwise-init call
                sites keep compiling when new optional fields land.
              </li>
            </ul>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.5rem 0' }}>
              flutter_inapp_purchase{' '}
              <a
                href="https://github.com/hyodotdev/openiap/releases/tag/flutter-iap-9.0.3"
                target="_blank"
                rel="noopener noreferrer"
              >
                9.0.3
              </a>{' '}
              &amp;{' '}
              <a
                href="https://github.com/hyodotdev/openiap/releases/tag/flutter-iap-9.1.0"
                target="_blank"
                rel="noopener noreferrer"
              >
                9.1.0
              </a>
            </h5>
            <ul
              style={{ margin: 0, paddingLeft: '1.25rem', fontSize: '0.9rem' }}
            >
              <li>
                <strong>
                  9.0.3 · Fix: forward{' '}
                  <code>subscriptionProductReplacementParams</code> on Android
                </strong>{' '}
                — the field was declared on{' '}
                <Link to="/docs/types/request-purchase-props">
                  <code>RequestSubscriptionAndroidProps</code>
                </Link>{' '}
                and parsed correctly by the native plugin, but{' '}
                <code>flutter_inapp_purchase.dart</code> was dropping it when
                building the method-channel payload, so the native side received{' '}
                <code>null</code> and Google Play applied its default
                replacement mode (<code>WITHOUT_PRORATION</code>) regardless of
                what callers passed from Dart. The Billing Library 8.1.0+
                per-product replacement path now works end-to-end. (
                <a href="https://github.com/hyodotdev/openiap/pull/97">#97</a>)
                A new channel test asserts that <code>oldProductId</code> and{' '}
                <code>replacementMode</code> reach the native{' '}
                <code>requestPurchase</code> call, so the wiring can&apos;t
                silently regress again.
              </li>
              <li>
                <strong>
                  9.1.0 · Feat: surface Google Play&apos;s{' '}
                  <code>debugMessage</code> through <code>PurchaseError</code>
                </strong>{' '}
                — <code>convertToPurchaseError</code> was only forwarding{' '}
                <code>code</code> and <code>message</code> from the native error
                payload, so the raw <code>BillingResult.debugMessage</code>,{' '}
                <code>responseCode</code>, and the resolved{' '}
                <code>platform</code> were being dropped. Combined with the
                openiap-google 2.0.0 change, Dart callers inspecting{' '}
                <code>PurchaseError.debugMessage</code> now see Play&apos;s
                exact rejection reason — useful for diagnosing{' '}
                <code>DEVELOPER_ERROR</code> surfaces such as{' '}
                <code>DEFERRED</code> replacement failures without having to
                attach adb.
              </li>
              <li>
                <strong>9.1.0</strong> picks up openiap-google 2.0.0 (debug
                message + data class error types) and openiap-apple 2.0.0 on
                iOS.
              </li>
            </ul>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.5rem 0' }}>
              <a
                href="https://github.com/hyodotdev/openiap/releases/tag/react-native-iap-15.1.0"
                target="_blank"
                rel="noopener noreferrer"
              >
                react-native-iap 15.1.0
              </a>
            </h5>
            <ul
              style={{ margin: 0, paddingLeft: '1.25rem', fontSize: '0.9rem' }}
            >
              <li>
                Regenerated types pick up{' '}
                <code>PurchaseError.debugMessage</code> and the new{' '}
                <code>ErrorCode.ServiceTimeout</code> enum value. JS consumers
                reading <code>error.debugMessage</code> now receive Play&apos;s
                raw rejection reason on Android when one is surfaced.
              </li>
              <li>
                Picks up openiap-google 2.0.0 via the Nitro bridge (no JS API
                breakage).
              </li>
            </ul>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.5rem 0' }}>
              <a
                href="https://github.com/hyodotdev/openiap/releases/tag/expo-iap-4.1.0"
                target="_blank"
                rel="noopener noreferrer"
              >
                expo-iap 4.1.0
              </a>
            </h5>
            <ul
              style={{ margin: 0, paddingLeft: '1.25rem', fontSize: '0.9rem' }}
            >
              <li>
                Same type-regen story as react-native-iap —{' '}
                <code>PurchaseError.debugMessage</code> and{' '}
                <code>ErrorCode.ServiceTimeout</code> reach JS consumers, and
                the Expo Modules bridge picks up openiap-google 2.0.0 without
                breaking the Expo-facing API.
              </li>
            </ul>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.5rem 0' }}>
              <a
                href="https://github.com/hyodotdev/openiap/releases/tag/kmp-iap-2.1.0"
                target="_blank"
                rel="noopener noreferrer"
              >
                kmp-iap 2.1.0
              </a>
            </h5>
            <ul
              style={{ margin: 0, paddingLeft: '1.25rem', fontSize: '0.9rem' }}
            >
              <li>
                Regenerated <code>commonMain</code> <code>Types.kt</code> picks
                up <code>PurchaseError.debugMessage</code> and the new{' '}
                <code>ErrorCode.ServiceTimeout</code> /{' '}
                <code>ErrorCode.DuplicatePurchase</code> entries. Auto-synced
                from the spec schema via the extended{' '}
                <code>sync-to-platforms</code> script (package declaration and
                enum-companion semicolons are injected automatically, no hand
                edits).
              </li>
              <li>
                <code>ErrorMapping.legacyCodeMap</code> gains{' '}
                <code>E_SERVICE_TIMEOUT</code> / <code>SERVICE_TIMEOUT</code>{' '}
                and <code>E_DUPLICATE_PURCHASE</code> /{' '}
                <code>DUPLICATE_PURCHASE</code> aliases so legacy Android codes
                no longer collapse to <code>ErrorCode.Unknown</code>.
              </li>
              <li>
                Picks up openiap-google 2.0.0. The KMP-facing API is unchanged;
                consumers continue to interact with <code>kmpIapInstance</code>{' '}
                as before.
              </li>
            </ul>
          </div>

          <div style={{ marginBottom: '0.5rem' }}>
            <h5 style={{ margin: '0 0 0.5rem 0' }}>
              <a
                href="https://github.com/hyodotdev/openiap/releases/tag/godot-iap-2.1.0"
                target="_blank"
                rel="noopener noreferrer"
              >
                godot-iap 2.1.0
              </a>
            </h5>
            <ul
              style={{ margin: 0, paddingLeft: '1.25rem', fontSize: '0.9rem' }}
            >
              <li>
                The GDScript codegen now declares nullable scalars as{' '}
                <code>var field: Variant = null</code> instead of{' '}
                typed-with-sentinel-default. This preserves the schema&apos;s
                null-vs-default distinction so legitimate <code>false</code>,{' '}
                <code>0</code>, and <code>&quot;&quot;</code> values round-trip
                through <code>from_dict</code> / <code>to_dict</code> without
                being conflated with &quot;unset&quot;. <code>to_dict()</code>{' '}
                omits the key entirely when the value is still <code>null</code>
                .
              </li>
              <li>
                Regenerated types pick up{' '}
                <code>PurchaseError.debug_message</code>,{' '}
                <code>ErrorCode.ServiceTimeout</code>, and the nullable-scalar
                representation change.
              </li>
            </ul>
          </div>
        </div>
      ),
    },
    // Monorepo patch releases - Apr 14, 2026
    {
      id: 'monorepo-2026-04-14',
      date: new Date('2026-04-14'),
      element: (
        <div key="monorepo-2026-04-14" style={noteCardStyle}>
          <AnchorLink id="monorepo-2026-04-14" level="h4">
            Monorepo Patch Releases - April 14, 2026
          </AnchorLink>

          <p
            style={{
              marginTop: '0.75rem',
              marginBottom: '1.5rem',
              color: 'var(--text-secondary)',
            }}
          >
            Two Android fixes: a subscription replacement mode integer mapping
            and a double-resume race in the purchase callback path. The Kotlin
            replacement-mode mapping now sources its integers from the native
            Google Play Billing constants so this class of drift cannot recur.
          </p>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.5rem 0' }}>
              <a
                href="https://github.com/hyodotdev/openiap/releases/tag/google-1.3.31"
                target="_blank"
                rel="noopener noreferrer"
              >
                openiap-google 1.3.31
              </a>
            </h5>
            <ul
              style={{ margin: 0, paddingLeft: '1.25rem', fontSize: '0.9rem' }}
            >
              <li>
                <strong>
                  Fix: Subscription replacement mode DEFERRED int value
                </strong>{' '}
                — <code>DEFERRED</code> was mapped to <code>4</code>, which is
                not a valid{' '}
                <code>SubscriptionUpdateParams.ReplacementMode</code> constant.
                Corrected to <code>6</code> to match the legacy Billing API
                consumed by <code>setSubscriptionReplacementMode(int)</code>. (
                <a href="https://github.com/hyodotdev/openiap/issues/92">#92</a>
                )
              </li>
              <li>
                <strong>
                  Internal: Replacement-mode mapping uses native Billing
                  constants
                </strong>{' '}
                — <code>SubscriptionReplacementModeAndroidExt.kt</code> moved
                into the <code>play/</code> source set and now references{' '}
                <code>
                  BillingFlowParams.ProductDetailsParams.SubscriptionProductReplacementParams.ReplacementMode
                </code>{' '}
                directly instead of hand-typed <code>0..6</code> literals.
                Matching tests assert against the native constants so the
                mapping tracks the Billing Library if Google ever renumbers
                them.
              </li>
              <li>
                <strong>
                  Fix: <code>IllegalStateException: Already resumed</code> in
                  purchase flow
                </strong>{' '}
                — <code>currentPurchaseCallback</code> is now an{' '}
                <code>AtomicReference</code> and is managed via{' '}
                <code>compareAndSet(null, callback)</code> on store and{' '}
                <code>compareAndSet(callback, null)</code> on cancellation. A
                concurrent second <code>requestPurchase</code> fails fast with{' '}
                <code>OpenIapError.DeveloperError</code> instead of overwriting
                the in-flight continuation, and a cancelled request can no
                longer clear a newer request's callback slot. Applied
                symmetrically to Play and Horizon flavors. (
                <a href="https://github.com/hyodotdev/openiap/issues/94">#94</a>
                )
              </li>
            </ul>
            <p
              style={{
                margin: '0.5rem 0 0',
                fontSize: '0.85rem',
                color: 'var(--text-secondary)',
              }}
            >
              Maven Central:{' '}
              <a
                href="https://central.sonatype.com/artifact/io.github.hyochan.openiap/openiap-google/1.3.31"
                target="_blank"
                rel="noopener noreferrer"
              >
                openiap-google
              </a>{' '}
              ·{' '}
              <a
                href="https://central.sonatype.com/artifact/io.github.hyochan.openiap/openiap-google-horizon/1.3.31"
                target="_blank"
                rel="noopener noreferrer"
              >
                openiap-google-horizon
              </a>
            </p>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.5rem 0' }}>
              <a
                href="https://github.com/hyodotdev/openiap/releases/tag/flutter-iap-9.0.2"
                target="_blank"
                rel="noopener noreferrer"
              >
                flutter_inapp_purchase 9.0.2
              </a>
            </h5>
            <ul
              style={{ margin: 0, paddingLeft: '1.25rem', fontSize: '0.9rem' }}
            >
              <li>
                <strong>
                  Fix: <code>AndroidReplacementMode.deferred.value</code> now
                  returns <code>6</code>
                </strong>{' '}
                (was <code>4</code>), matching the legacy{' '}
                <code>SubscriptionUpdateParams.ReplacementMode</code> consumed
                by the native side. <code>chargeFullPrice</code> remains{' '}
                <code>5</code>. Full enum coverage added to{' '}
                <code>enums_unit_test.dart</code>.
              </li>
              <li>Picks up openiap-google 1.3.31 (callback race fix).</li>
            </ul>
          </div>

          <div style={{ marginBottom: '0.5rem' }}>
            <h5 style={{ margin: '0 0 0.5rem 0' }}>
              Framework Library Patches
            </h5>
            <p
              style={{
                margin: '0.25rem 0',
                fontSize: '0.9rem',
                color: 'var(--text-secondary)',
              }}
            >
              The remaining framework libraries receive a patch release to pick
              up the openiap-google 1.3.31 fixes:
            </p>
            <ul
              style={{ margin: 0, paddingLeft: '1.25rem', fontSize: '0.9rem' }}
            >
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/react-native-iap-15.0.2"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  react-native-iap v15.0.2
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/expo-iap-4.0.2"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  expo-iap v4.0.2
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/kmp-iap-2.0.2"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  kmp-iap v2.0.2
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/godot-iap-2.0.2"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  godot-iap v2.0.2
                </a>
              </li>
            </ul>
          </div>
        </div>
      ),
    },

    // Monorepo patch releases - Apr 13, 2026
    {
      id: 'monorepo-2026-04-13',
      date: new Date('2026-04-13'),
      element: (
        <div key="monorepo-2026-04-13" style={noteCardStyle}>
          <AnchorLink id="monorepo-2026-04-13" level="h4">
            Monorepo Patch Releases - April 13, 2026
          </AnchorLink>

          <p
            style={{
              marginTop: '0.75rem',
              marginBottom: '1.5rem',
              color: 'var(--text-secondary)',
            }}
          >
            First patch releases from the OpenIAP monorepo. Includes a critical
            Android crash fix and godot-iap initialization guard.
          </p>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.5rem 0' }}>openiap-google 1.3.30</h5>
            <ul
              style={{ margin: 0, paddingLeft: '1.25rem', fontSize: '0.9rem' }}
            >
              <li>
                <strong>Fix: Android crash in ProductManager.getOrQuery</strong>{' '}
                — Guard coroutine continuation with <code>isActive</code> before
                resume to prevent{' '}
                <code>IllegalStateException: Already resumed</code> when the
                billing callback arrives after coroutine cancellation. (
                <a href="https://github.com/hyodotdev/openiap/issues/88">#88</a>
                )
              </li>
              <li>
                Cache is now updated before the <code>isActive</code> check so
                cancelled queries still warm the ProductDetails cache,
                preventing redundant network requests.
              </li>
              <li>
                Same guard added to <code>queryPurchases</code> in Helpers.kt.
              </li>
            </ul>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.5rem 0' }}>godot-iap 2.0.1</h5>
            <ul
              style={{ margin: 0, paddingLeft: '1.25rem', fontSize: '0.9rem' }}
            >
              <li>
                <strong>Fix: Double initialization guard</strong> — Added{' '}
                <code>static var _is_initialized</code> in <code>_ready()</code>{' '}
                to prevent duplicate native plugin initialization when the
                plugin is both enabled in ProjectSettings and attached as an
                AutoLoad node. (
                <a href="https://github.com/hyochan/godot-iap/issues/24">
                  hyochan/godot-iap#24
                </a>
                )
              </li>
            </ul>
          </div>

          <div style={{ marginBottom: '0.5rem' }}>
            <h5 style={{ margin: '0 0 0.5rem 0' }}>
              Framework Library Patches
            </h5>
            <p
              style={{
                margin: '0.25rem 0',
                fontSize: '0.9rem',
                color: 'var(--text-secondary)',
              }}
            >
              All framework libraries receive a patch release to pick up the
              openiap-google 1.3.30 fix:
            </p>
            <ul
              style={{ margin: 0, paddingLeft: '1.25rem', fontSize: '0.9rem' }}
            >
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/react-native-iap-15.0.1"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  react-native-iap v15.0.1
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/expo-iap-4.0.1"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  expo-iap v4.0.1
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/flutter-iap-9.0.1"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  flutter_inapp_purchase v9.0.1
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/kmp-iap-2.0.1"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  kmp-iap v2.0.1
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/releases/tag/godot-iap-2.0.1"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  godot-iap v2.0.1
                </a>{' '}
                (includes init guard fix above)
              </li>
            </ul>
          </div>
        </div>
      ),
    },

    // Apple 1.3.15 - Feb 12, 2026
    {
      id: 'apple-1-3-15',
      date: new Date('2026-02-12'),
      element: (
        <div key="apple-1-3-15" style={noteCardStyle}>
          <AnchorLink id="apple-1-3-15" level="h4">
            📅 openiap-apple v1.3.15 - iOS 15 Compatibility & watchOS Support
          </AnchorLink>

          <p
            style={{
              marginTop: '0.75rem',
              marginBottom: '1.5rem',
              color: 'var(--text-secondary)',
            }}
          >
            Fixed iOS 15 compatibility for currency code retrieval, unified
            platform availability annotations, and added watchOS support.
          </p>

          {/* Section 1: iOS 15 Compatibility */}
          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>
              1. iOS 15 Compatibility Fix
            </h5>
            <p
              style={{
                margin: '0.25rem 0',
                fontSize: '0.9rem',
                color: 'var(--text-secondary)',
              }}
            >
              Fixed potential crash when using{' '}
              <code>priceFormatStyle.currencyCode</code> on iOS 15 devices. Now
              uses <code>product.priceFormatStyle.locale.currencyCode</code> as
              fallback to get the correct App Store currency.
            </p>
            <CodeBlock language="swift">{`// iOS 16+: Direct API
product.priceFormatStyle.currencyCode

// iOS 15: Fallback using product's locale
product.priceFormatStyle.locale.currencyCode`}</CodeBlock>
          </div>

          {/* Section 2: watchOS Support */}
          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>
              2. watchOS Support Added
            </h5>
            <p
              style={{
                margin: '0.25rem 0',
                fontSize: '0.9rem',
                color: 'var(--text-secondary)',
              }}
            >
              Added <code>watchOS 8.0+</code> deployment target to podspec and
              unified all <code>@available</code> annotations.
            </p>
            <CodeBlock language="swift">{`@available(iOS 15.0, macOS 14.0, tvOS 16.0, watchOS 8.0, *)`}</CodeBlock>
          </div>

          {/* Section 3: Documentation Links */}
          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>
              3. Apple Documentation Links
            </h5>
            <p
              style={{
                margin: '0.25rem 0',
                fontSize: '0.9rem',
                color: 'var(--text-secondary)',
              }}
            >
              Added <code>SeeAlso</code> documentation links to all main types
              for easier navigation to Apple's official StoreKit documentation.
            </p>
          </div>

          {/* References */}
          <details open style={{ marginTop: '1rem' }}>
            <summary
              style={{
                cursor: 'pointer',
                fontWeight: '600',
                color: 'var(--text-secondary)',
              }}
            >
              References
            </summary>
            <ul
              style={{
                marginTop: '0.5rem',
                paddingLeft: '1.25rem',
                fontSize: '0.875rem',
              }}
            >
              <li>
                <a
                  href="https://developer.apple.com/documentation/storekit/product"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  StoreKit Product Documentation
                </a>
              </li>
              <li>
                <a
                  href="https://developer.apple.com/documentation/storekit/in-app_purchase"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  In-App Purchase Documentation
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/pull/80"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  PR #80 (https://github.com/hyodotdev/openiap/pull/80)
                </a>
              </li>
            </ul>
          </details>
        </div>
      ),
    },
    // Spec 1.3.17 / Google 1.3.28 - Feb 11, 2026
    {
      id: 'spec-1-3-17-google-1-3-28',
      date: new Date('2026-02-11'),
      element: (
        <div key="spec-1-3-17-google-1-3-28" style={noteCardStyle}>
          <AnchorLink id="spec-1-3-17-google-1-3-28" level="h4">
            📅 openiap-spec v1.3.17 / openiap-google v1.3.28 - Android
            BillingClient Enhancement
          </AnchorLink>

          <p
            style={{
              marginTop: '0.75rem',
              marginBottom: '1.5rem',
              color: 'var(--text-secondary)',
            }}
          >
            Added new fields from Google Play Billing Library 5.0+ and 7.0+ for
            offer details, installment plans, and pending subscription updates.
          </p>

          {/* Section 1: purchaseOptionId */}
          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>
              1. <code>purchaseOptionId</code> for One-Time Purchase Offers
            </h5>
            <p
              style={{
                margin: '0.25rem 0',
                fontSize: '0.9rem',
                color: 'var(--text-secondary)',
              }}
            >
              Identifies which purchase option the user selected for one-time
              products with multiple offers.
            </p>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '0.5rem',
                marginTop: '0.5rem',
              }}
            >
              <a
                href="/docs/types/discount-offer"
                style={{ fontSize: '0.85rem', minWidth: 0 }}
              >
                <code>
                  ProductAndroidOneTimePurchaseOfferDetail.purchaseOptionId
                </code>
              </a>
              <a
                href="/docs/types/discount-offer"
                style={{ fontSize: '0.85rem', minWidth: 0 }}
              >
                <code>DiscountOffer.purchaseOptionIdAndroid</code>
              </a>
            </div>
          </div>

          {/* Section 2: InstallmentPlanDetailsAndroid */}
          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>
              2. <code>InstallmentPlanDetailsAndroid</code> for Subscriptions
            </h5>
            <p
              style={{
                margin: '0.25rem 0',
                fontSize: '0.9rem',
                color: 'var(--text-secondary)',
              }}
            >
              Subscription installment plans - users pay over a commitment
              period (e.g., 12 monthly payments).
            </p>
            <CodeBlock language="graphql">{`type InstallmentPlanDetailsAndroid {
  commitmentPaymentsCount: Int!           # Initial commitment payments
  subsequentCommitmentPaymentsCount: Int! # Renewal commitment (0 = reverts to normal)
}`}</CodeBlock>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '0.5rem',
                marginTop: '0.5rem',
              }}
            >
              <a
                href="/docs/types/subscription-offer"
                style={{ fontSize: '0.85rem', minWidth: 0 }}
              >
                <code>
                  ProductSubscriptionAndroidOfferDetails.installmentPlanDetails
                </code>
              </a>
              <a
                href="/docs/types/subscription-offer"
                style={{ fontSize: '0.85rem', minWidth: 0 }}
              >
                <code>SubscriptionOffer.installmentPlanDetailsAndroid</code>
              </a>
            </div>
          </div>

          {/* Section 3: PendingPurchaseUpdateAndroid */}
          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>
              3.{' '}
              <Link to="/docs/types/purchase">
                <code>PendingPurchaseUpdateAndroid</code>
              </Link>{' '}
              for Upgrades/Downgrades
            </h5>
            <p
              style={{
                margin: '0.25rem 0',
                fontSize: '0.9rem',
                color: 'var(--text-secondary)',
              }}
            >
              Track pending subscription plan changes that take effect at the
              end of the current billing period.
            </p>
            <CodeBlock language="graphql">{`type PendingPurchaseUpdateAndroid {
  products: [String!]!   # New product IDs user is switching to
  purchaseToken: String! # Token for the pending transaction
}`}</CodeBlock>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '0.5rem',
                marginTop: '0.5rem',
              }}
            >
              <a
                href="/docs/types/purchase"
                style={{ fontSize: '0.85rem', minWidth: 0 }}
              >
                <code>PurchaseAndroid.pendingPurchaseUpdateAndroid</code>
              </a>
            </div>
          </div>

          {/* References */}
          <details open style={{ marginTop: '1rem' }}>
            <summary
              style={{
                cursor: 'pointer',
                fontWeight: '600',
                color: 'var(--text-secondary)',
              }}
            >
              References
            </summary>
            <ul
              style={{
                marginTop: '0.5rem',
                paddingLeft: '1.25rem',
                fontSize: '0.875rem',
              }}
            >
              <li>
                <a
                  href="https://developer.android.com/reference/com/android/billingclient/api/ProductDetails.OneTimePurchaseOfferDetails#getPurchaseOptionId()"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  getPurchaseOptionId() (7.0+)
                </a>
              </li>
              <li>
                <a
                  href="https://developer.android.com/reference/com/android/billingclient/api/ProductDetails.InstallmentPlanDetails"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  InstallmentPlanDetails (7.0+)
                </a>
              </li>
              <li>
                <a
                  href="https://developer.android.com/reference/com/android/billingclient/api/Purchase.PendingPurchaseUpdate"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  PendingPurchaseUpdate (5.0+)
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/issues/77"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Issue #77
                </a>
              </li>
            </ul>
          </details>
        </div>
      ),
    },
    // Spec 1.3.16 / Apple 1.3.14 - Jan 26, 2026
    {
      id: 'spec-1-3-16-apple-1-3-14',
      date: new Date('2026-01-26'),
      element: (
        <div key="spec-1-3-16-apple-1-3-14" style={noteCardStyle}>
          <AnchorLink id="spec-1-3-16-apple-1-3-14" level="h4">
            📅 openiap-spec v1.3.16 / openiap-apple v1.3.14 -
            ExternalPurchaseCustomLink Support (iOS 18.1+)
          </AnchorLink>

          <p
            style={{
              marginTop: '0.75rem',
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Added full support for Apple's{' '}
            <code>ExternalPurchaseCustomLink</code> API (iOS 18.1+) for apps
            using custom external purchase links with token-based reporting.
          </p>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>1. New APIs</h5>
            <ul
              style={{
                margin: '0.25rem 0',
                paddingLeft: '1.5rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <code>isEligibleForExternalPurchaseCustomLinkIOS()</code> -
                Check if app can use ExternalPurchaseCustomLink API
              </li>
              <li>
                <code>getExternalPurchaseCustomLinkTokenIOS(tokenType)</code> -
                Get token for reporting to Apple's External Purchase Server API
              </li>
              <li>
                <code>showExternalPurchaseCustomLinkNoticeIOS(noticeType)</code>{' '}
                - Show CustomLink-specific disclosure notice sheet
              </li>
            </ul>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>2. New Types</h5>
            <ul
              style={{
                margin: '0.25rem 0',
                paddingLeft: '1.5rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <code>ExternalPurchaseCustomLinkTokenTypeIOS</code> - Token
                types: <code>acquisition</code>, <code>services</code>
              </li>
              <li>
                <code>ExternalPurchaseCustomLinkNoticeTypeIOS</code> - Notice
                types: <code>browser</code>
              </li>
              <li>
                <code>ExternalPurchaseCustomLinkTokenResultIOS</code> - Token
                result with <code>token</code> and <code>error</code>
              </li>
              <li>
                <code>ExternalPurchaseCustomLinkNoticeResultIOS</code> - Notice
                result with <code>continued</code> and <code>error</code>
              </li>
            </ul>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>
              3. Improved{' '}
              <Link to="/docs/apis/ios/present-external-purchase-notice-sheet-ios">
                <code>presentExternalPurchaseNoticeSheetIOS()</code>
              </Link>
            </h5>
            <p
              style={{
                margin: '0.25rem 0',
                fontSize: '0.9rem',
                color: 'var(--text-secondary)',
              }}
            >
              Now returns <code>externalPurchaseToken</code> field when user
              continues. This token is required for reporting transactions to
              Apple's External Purchase Server API.
            </p>
            <CodeBlock language="typescript">{`// Before
result.result  // "continue" or "dismissed"
result.error   // optional error

// After (v1.3.14+)
result.result                 // "continue" or "dismissed"
result.externalPurchaseToken  // Token string (when result is "continue")
result.error                  // optional error`}</CodeBlock>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>4. API Comparison</h5>
            <p
              style={{
                margin: '0.25rem 0',
                fontSize: '0.9rem',
                color: 'var(--text-secondary)',
              }}
            >
              <code>ExternalPurchase</code> (17.4+): Basic external purchase
              notice | <code>ExternalPurchaseCustomLink</code> (18.1+): Custom
              links with token-based reporting
            </p>
          </div>

          <details open style={{ marginTop: '1rem' }}>
            <summary
              style={{
                cursor: 'pointer',
                fontWeight: '600',
                color: 'var(--text-secondary)',
              }}
            >
              References
            </summary>
            <ul
              style={{
                marginTop: '0.5rem',
                paddingLeft: '1.25rem',
                fontSize: '0.875rem',
              }}
            >
              <li>
                <a
                  href="https://developer.apple.com/documentation/storekit/externalpurchasecustomlink"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Apple ExternalPurchaseCustomLink Documentation
                </a>
              </li>
              <li>
                <a
                  href="https://developer.apple.com/documentation/storekit/externalpurchasecustomlink/token(for:)"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  token(for:) API Reference
                </a>
              </li>
              <li>
                <a
                  href="https://developer.apple.com/documentation/storekit/externalpurchasecustomlink/shownotice(type:)"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  showNotice(type:) API Reference
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hyochan/react-native-iap/discussions/3135"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Feature Request Discussion #3135
                </a>
              </li>
            </ul>
          </details>
        </div>
      ),
    },
    // Spec 1.3.15 / Google 1.3.27 / Apple 1.3.13 - Jan 21, 2026
    {
      id: 'spec-1-3-15-google-1-3-27-apple-1-3-13',
      date: new Date('2026-01-21'),
      element: (
        <div key="spec-1-3-15-google-1-3-27-apple-1-3-13" style={noteCardStyle}>
          <AnchorLink id="spec-1-3-15-google-1-3-27-apple-1-3-13" level="h4">
            📅 openiap-spec v1.3.15 / openiap-google v1.3.27 / openiap-apple
            v1.3.13 - Bug Fix
          </AnchorLink>

          <p
            style={{
              marginTop: '0.75rem',
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Fixed incorrect <code>replacementModeConstant</code> mapping in{' '}
            <code>applySubscriptionProductReplacementParams</code>. The function
            was using values from the legacy{' '}
            <code>SubscriptionUpdateParams.ReplacementMode</code> API instead of
            the new{' '}
            <code>SubscriptionProductReplacementParams.ReplacementMode</code>{' '}
            API (Billing Library 8.1.0+). Issue:{' '}
            <a
              href="https://github.com/hyodotdev/openiap/issues/71"
              target="_blank"
              rel="noopener noreferrer"
            >
              #71
            </a>
          </p>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>Mode Value Changes</h5>
            <ul
              style={{
                margin: '0.25rem 0',
                paddingLeft: '1.5rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <code>CHARGE_FULL_PRICE</code>: 5 → 4
              </li>
              <li>
                <code>DEFERRED</code>: 6 → 5
              </li>
              <li>
                <code>KEEP_EXISTING</code>: 7 → 6
              </li>
            </ul>
          </div>

          <details open style={{ marginTop: '1rem' }}>
            <summary
              style={{
                cursor: 'pointer',
                fontWeight: '600',
                color: 'var(--text-secondary)',
              }}
            >
              References
            </summary>
            <ul
              style={{
                marginTop: '0.5rem',
                paddingLeft: '1.25rem',
                fontSize: '0.875rem',
              }}
            >
              <li>
                <a
                  href="https://developer.android.com/reference/com/android/billingclient/api/BillingFlowParams.ProductDetailsParams.SubscriptionProductReplacementParams.ReplacementMode"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  SubscriptionProductReplacementParams.ReplacementMode (Billing
                  8.1.0+)
                </a>
              </li>
              <li>
                <a
                  href="https://developer.android.com/reference/com/android/billingclient/api/BillingFlowParams.SubscriptionUpdateParams.ReplacementMode"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  SubscriptionUpdateParams.ReplacementMode (Legacy)
                </a>
              </li>
            </ul>
          </details>
        </div>
      ),
    },
    // Spec 1.3.14 / Google 1.3.25 / Apple 1.3.13 - Jan 19, 2026
    {
      id: 'spec-1-3-14-google-1-3-25-apple-1-3-13',
      date: new Date('2026-01-19'),
      element: (
        <div key="spec-1-3-14-google-1-3-25-apple-1-3-13" style={noteCardStyle}>
          <AnchorLink id="spec-1-3-14-google-1-3-25-apple-1-3-13" level="h4">
            📅 openiap-spec v1.3.14 / openiap-google v1.3.25 / openiap-apple
            v1.3.13 - Breaking Changes & Bug Fixes
          </AnchorLink>

          <p
            style={{
              marginTop: '0.75rem',
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Breaking changes for iOS subscription props, bug fixes for Android
            displayPrice, and Objective-C bridge updates.
          </p>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>
              1. iOS - Subscription-Only Props Cleanup (Breaking Change)
            </h5>
            <p
              style={{
                margin: '0.25rem 0',
                fontSize: '0.9rem',
                color: 'var(--text-secondary)',
              }}
            >
              Removed subscription-specific fields from{' '}
              <Link to="/docs/types/request-purchase-props">
                <code>RequestPurchaseIosProps</code>
              </Link>
              . These fields now only exist in{' '}
              <Link to="/docs/types/request-purchase-props">
                <code>RequestSubscriptionIosProps</code>
              </Link>
              .
            </p>
            <ul
              style={{
                margin: '0.25rem 0',
                paddingLeft: '1.5rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <code>introductoryOfferEligibility</code> - Removed
              </li>
              <li>
                <code>promotionalOfferJWS</code> - Removed
              </li>
              <li>
                <code>winBackOffer</code> - Removed
              </li>
            </ul>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              Migration: Use <code>requestSubscription()</code> API.
            </p>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>
              2. Known Issue - <code>introductoryOfferEligibility</code> API (
              <a
                href="https://github.com/hyodotdev/openiap/issues/68"
                target="_blank"
                rel="noopener noreferrer"
              >
                #68
              </a>
              )
            </h5>
            <p
              style={{
                margin: '0.25rem 0',
                fontSize: '0.9rem',
                color: 'var(--text-secondary)',
              }}
            >
              Current field uses <code>Boolean</code> type, but Apple's{' '}
              <a
                href="https://developer.apple.com/documentation/storekit/product/purchaseoption/introductoryoffereligibility(compactjws:)"
                target="_blank"
                rel="noopener noreferrer"
              >
                introductoryOfferEligibility(compactJWS:)
              </a>{' '}
              API requires a JWS string. Will be corrected in future release.
            </p>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>
              3. Android - Fix <code>displayPrice</code> for Subscriptions with
              Free Trials
            </h5>
            <p
              style={{
                margin: '0.25rem 0',
                fontSize: '0.9rem',
                color: 'var(--text-secondary)',
              }}
            >
              Fixed <code>displayPrice</code> returning "Free" or "$0.00"
              instead of actual base/recurring price.
            </p>
            <CodeBlock language="typescript">{`// Before (bug): displayPrice = "Free", price = 0.0
// After (fixed): displayPrice = "$9.99", price = 9.99
// Free trial info available in: subscriptionOffers[0].displayPrice`}</CodeBlock>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>
              4. Apple v1.3.13 - Objective-C Bridge Updates
            </h5>
            <p
              style={{
                margin: '0.25rem 0',
                fontSize: '0.9rem',
                color: 'var(--text-secondary)',
              }}
            >
              Updated <code>OpenIapModule+ObjC.swift</code> to expose new Swift
              async functions to Objective-C. Critical for kmp-iap. See{' '}
              <a
                href="https://github.com/hyodotdev/openiap/blob/main/knowledge/internal/04-platform-packages.md#objective-c-bridge-critical-for-kmp-iap"
                target="_blank"
                rel="noopener noreferrer"
              >
                Objective-C Bridge Documentation
              </a>
              .
            </p>
          </div>

          <details open style={{ marginTop: '1rem' }}>
            <summary
              style={{
                cursor: 'pointer',
                fontWeight: '600',
                color: 'var(--text-secondary)',
              }}
            >
              References
            </summary>
            <ul
              style={{
                marginTop: '0.5rem',
                paddingLeft: '1.25rem',
                fontSize: '0.875rem',
              }}
            >
              <li>
                <a
                  href="https://github.com/hyodotdev/openiap/issues/68"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Issue #68 - introductoryOfferEligibility API Correction
                </a>
              </li>
              <li>
                <a href="/docs/types/purchase">Purchase Types Documentation</a>
              </li>
            </ul>
          </details>
        </div>
      ),
    },
    // Spec 1.3.13 / Google 1.3.24 / Apple 1.3.11 - Jan 18, 2026
    {
      id: 'spec-1-3-13-google-1-3-24-apple-1-3-11',
      date: new Date('2026-01-18'),
      element: (
        <div key="spec-1-3-13-google-1-3-24-apple-1-3-11" style={noteCardStyle}>
          <AnchorLink id="spec-1-3-13-google-1-3-24-apple-1-3-11" level="h4">
            📅 openiap-spec v1.3.13 / openiap-google v1.3.24 / openiap-apple
            v1.3.11 - Platform API Gap Analysis
          </AnchorLink>

          <p
            style={{
              marginTop: '0.75rem',
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            New iOS win-back offers, JWS promotional offers, and Android product
            status codes.
          </p>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>
              1. iOS - Win-Back Offers (iOS 18+)
            </h5>
            <p
              style={{
                margin: '0.25rem 0',
                fontSize: '0.9rem',
                color: 'var(--text-secondary)',
              }}
            >
              Added support for{' '}
              <a
                href="https://developer.apple.com/documentation/storekit/product/subscriptionoffer"
                target="_blank"
                rel="noopener noreferrer"
              >
                win-back offers
              </a>{' '}
              to re-engage churned subscribers.
            </p>
            <ul
              style={{
                margin: '0.25rem 0',
                paddingLeft: '1.5rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <code>winBackOffer</code> - New field in purchase props
              </li>
              <li>
                <code>WinBackOfferInputIOS</code> - Input type with{' '}
                <code>offerId</code> field
              </li>
              <li>
                <code>SubscriptionOfferTypeIOS.WinBack</code> - New enum value
              </li>
            </ul>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>
              2. iOS - JWS Promotional Offers (iOS 15+, WWDC 2025)
            </h5>
            <p
              style={{
                margin: '0.25rem 0',
                fontSize: '0.9rem',
                color: 'var(--text-secondary)',
              }}
            >
              New signature format using compact JWS string for promotional
              offers. Back-deployed to iOS 15. Requires Xcode 16.4+.
            </p>
            <ul
              style={{
                margin: '0.25rem 0',
                paddingLeft: '1.5rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <code>promotionalOfferJWS</code> - New field in purchase props
              </li>
              <li>
                <code>PromotionalOfferJWSInputIOS</code> - Input type with{' '}
                <code>offerId</code> and <code>jws</code> fields
              </li>
            </ul>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>
              3. iOS - Introductory Offer Eligibility Override (iOS 15+, WWDC
              2025)
            </h5>
            <p
              style={{
                margin: '0.25rem 0',
                fontSize: '0.9rem',
                color: 'var(--text-secondary)',
              }}
            >
              <code>introductoryOfferEligibility</code> - Override system
              eligibility check. Set <code>true</code>/<code>false</code>/
              <code>nil</code> for system default. Requires Xcode 16.4+.
            </p>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>
              4. Android - Product Status Codes (Billing 8.0+)
            </h5>
            <p
              style={{
                margin: '0.25rem 0',
                fontSize: '0.9rem',
                color: 'var(--text-secondary)',
              }}
            >
              Product-level status codes indicating why products couldn't be
              fetched.
            </p>
            <ul
              style={{
                margin: '0.25rem 0',
                paddingLeft: '1.5rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <code>ProductStatusAndroid</code> - Wire values: <code>ok</code>
                , <code>not-found</code>, <code>no-offers-available</code>,{' '}
                <code>unknown</code>
              </li>
              <li>
                <code>productStatusAndroid</code> - New field on{' '}
                <Link to="/docs/types/product">
                  <code>ProductAndroid</code>
                </Link>
              </li>
            </ul>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>
              5. Android - Auto Service Reconnection
            </h5>
            <p
              style={{
                margin: '0.25rem 0',
                fontSize: '0.9rem',
                color: 'var(--text-secondary)',
              }}
            >
              <code>enableAutoServiceReconnection()</code> is now always enabled
              internally since OpenIAP uses Billing Library 8.3.0+.
            </p>
          </div>

          <details open style={{ marginTop: '1rem' }}>
            <summary
              style={{
                cursor: 'pointer',
                fontWeight: '600',
                color: 'var(--text-secondary)',
              }}
            >
              References
            </summary>
            <ul
              style={{
                marginTop: '0.5rem',
                paddingLeft: '1.25rem',
                fontSize: '0.875rem',
              }}
            >
              <li>
                <a
                  href="https://developer.apple.com/documentation/storekit/product/subscriptionoffer"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Apple StoreKit 2 - SubscriptionOffer
                </a>
              </li>
              <li>
                <a
                  href="https://developer.android.com/google/play/billing/release-notes#8-0-0"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Google Play Billing 8.0.0 Release Notes
                </a>
              </li>
              <li>
                <a href="/docs/types/product">Product Types Documentation</a>
              </li>
            </ul>
          </details>
        </div>
      ),
    },
    // Spec 1.3.12 / Google 1.3.22 / Apple 1.3.10 - Jan 17, 2026
    {
      id: 'spec-1-3-12-google-1-3-22-apple-1-3-10',
      date: new Date('2026-01-17'),
      element: (
        <div key="spec-1-3-12-google-1-3-22-apple-1-3-10" style={noteCardStyle}>
          <AnchorLink id="spec-1-3-12-google-1-3-22-apple-1-3-10" level="h4">
            📅 openiap-spec v1.3.12 / openiap-google v1.3.22 / openiap-apple
            v1.3.10 - Standardized Offer Types
          </AnchorLink>

          <p
            style={{
              marginTop: '0.75rem',
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Introduced standardized{' '}
            <Link to="/docs/types/discount-offer">
              <code>DiscountOffer</code>
            </Link>{' '}
            and{' '}
            <Link to="/docs/types/subscription-offer">
              <code>SubscriptionOffer</code>
            </Link>{' '}
            types for unified handling across iOS and Android.
          </p>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>
              1.{' '}
              <Link to="/docs/types/discount-offer">
                <code>DiscountOffer</code>
              </Link>{' '}
              (One-time products)
            </h5>
            <ul
              style={{
                margin: '0.25rem 0',
                paddingLeft: '1.5rem',
                fontSize: '0.9rem',
              }}
            >
              <li>Cross-platform type for one-time purchase discounts</li>
              <li>
                Android fields: <code>offerTokenAndroid</code>,{' '}
                <code>fullPriceMicrosAndroid</code>,{' '}
                <code>percentageDiscountAndroid</code>
              </li>
              <li>
                Replaces deprecated{' '}
                <code>ProductAndroidOneTimePurchaseOfferDetail</code>
              </li>
            </ul>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>
              2.{' '}
              <Link to="/docs/types/subscription-offer">
                <code>SubscriptionOffer</code>
              </Link>
            </h5>
            <ul
              style={{
                margin: '0.25rem 0',
                paddingLeft: '1.5rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                Cross-platform type for subscription offers (introductory,
                promotional)
              </li>
              <li>
                Includes <code>paymentMode</code>: FreeTrial, PayAsYouGo,
                PayUpFront
              </li>
              <li>
                Replaces deprecated{' '}
                <code>ProductSubscriptionAndroidOfferDetails</code>,{' '}
                <Link to="/docs/types/subscription-offer">
                  <code>DiscountOfferIOS</code>
                </Link>
                ,{' '}
                <Link to="/docs/types/subscription-offer">
                  <code>DiscountIOS</code>
                </Link>
              </li>
            </ul>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>
              3. New Fields on Product Types
            </h5>
            <ul
              style={{
                margin: '0.25rem 0',
                paddingLeft: '1.5rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <code>discountOffers: [DiscountOffer!]</code> - One-time product
                discounts
              </li>
              <li>
                <code>subscriptionOffers: [SubscriptionOffer!]</code> -
                Subscription offers
              </li>
            </ul>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>
              4. PaymentMode Logic Fix (Android)
            </h5>
            <ul
              style={{
                margin: '0.25rem 0',
                paddingLeft: '1.5rem',
                fontSize: '0.9rem',
              }}
            >
              <li>Zero price → FreeTrial (regardless of recurrenceMode)</li>
              <li>NON_RECURRING (3) with paid → PayUpFront</li>
              <li>
                FINITE_RECURRING (2) / INFINITE_RECURRING (1) with paid →
                PayAsYouGo
              </li>
            </ul>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>5. Deprecated Types</h5>
            <ul
              style={{
                margin: '0.25rem 0',
                paddingLeft: '1.5rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <del>
                  <code>ProductAndroidOneTimePurchaseOfferDetail</code>
                </del>{' '}
                →{' '}
                <Link to="/docs/types/discount-offer">
                  <code>DiscountOffer</code>
                </Link>
              </li>
              <li>
                <del>
                  <code>ProductSubscriptionAndroidOfferDetails</code>
                </del>{' '}
                →{' '}
                <Link to="/docs/types/subscription-offer">
                  <code>SubscriptionOffer</code>
                </Link>
              </li>
              <li>
                <del>
                  <code>oneTimePurchaseOfferDetailsAndroid</code>
                </del>{' '}
                → <code>discountOffers</code>
              </li>
              <li>
                <del>
                  <code>subscriptionOfferDetailsAndroid</code>
                </del>{' '}
                → <code>subscriptionOffers</code>
              </li>
            </ul>
          </div>

          <details open style={{ marginTop: '1rem' }}>
            <summary
              style={{
                cursor: 'pointer',
                fontWeight: '600',
                color: 'var(--text-secondary)',
              }}
            >
              References
            </summary>
            <ul
              style={{
                marginTop: '0.5rem',
                paddingLeft: '1.25rem',
                fontSize: '0.875rem',
              }}
            >
              <li>
                <a href="/docs/types">Offer Types Documentation</a>
              </li>
              <li>
                <a href="/docs/features/discount">Discount Feature Guide</a>
              </li>
            </ul>
          </details>
        </div>
      ),
    },
    // Spec 1.3.11 / Google 1.3.21 / Apple 1.3.9 - Dec 28, 2025
    {
      id: 'spec-1-3-11-google-1-3-21-apple-1-3-9',
      date: new Date('2025-12-28'),
      element: (
        <div key="spec-1-3-11-google-1-3-21-apple-1-3-9" style={noteCardStyle}>
          <span id="spec-1-3-11-google-1-3-20-apple-1-3-9" aria-hidden="true" />
          <AnchorLink id="spec-1-3-11-google-1-3-21-apple-1-3-9" level="h4">
            📅 openiap-spec v1.3.11 / openiap-google v1.3.21 / openiap-apple
            v1.3.9 - PurchaseState Cleanup
          </AnchorLink>

          <p
            style={{
              marginTop: '0.75rem',
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Simplified PurchaseState enum and deprecated
            AlternativeBillingModeAndroid in favor of BillingProgramAndroid.
          </p>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>
              1. PurchaseState Simplified
            </h5>
            <p
              style={{
                margin: '0.25rem 0',
                fontSize: '0.9rem',
                color: 'var(--text-secondary)',
              }}
            >
              Removed unused <code>Failed</code>, <code>Restored</code>,{' '}
              <code>Deferred</code> states. Now: <code>Pending</code>,{' '}
              <code>Purchased</code>, <code>Unknown</code>
            </p>
            <ul
              style={{
                margin: '0.25rem 0',
                paddingLeft: '1.5rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <code>Failed</code> - Platforms return errors instead
              </li>
              <li>
                <code>Restored</code> - Returns as <code>Purchased</code> state
              </li>
              <li>
                <code>Deferred</code> - StoreKit 2 has no transaction state;
                Android uses <code>Pending</code>
              </li>
            </ul>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>
              2. API Consolidation - BillingProgramAndroid
            </h5>
            <p
              style={{
                margin: '0.25rem 0',
                fontSize: '0.9rem',
                color: 'var(--text-secondary)',
              }}
            >
              Deprecated{' '}
              <Link to="/docs/types/alternative-billing-types">
                <code>AlternativeBillingModeAndroid</code>
              </Link>{' '}
              in favor of unified{' '}
              <Link to="/docs/types/billing-programs">
                <code>BillingProgramAndroid</code>
              </Link>{' '}
              enum.
            </p>
            <ul
              style={{
                margin: '0.25rem 0',
                paddingLeft: '1.5rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <code>BillingProgramAndroid.USER_CHOICE_BILLING</code> - New
                enum value (7.0+)
              </li>
              <li>
                <del>
                  <Link to="/docs/types/alternative-billing-types">
                    <code>AlternativeBillingModeAndroid</code>
                  </Link>
                </del>{' '}
                - Deprecated
              </li>
              <li>
                <del>
                  <code>
                    InitConnectionConfig.alternativeBillingModeAndroid
                  </code>
                </del>{' '}
                - Deprecated
              </li>
            </ul>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>3. Migration</h5>
            <ul
              style={{
                margin: '0.25rem 0',
                paddingLeft: '1.5rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <code>alternativeBillingModeAndroid: USER_CHOICE</code> →{' '}
                <code>enableBillingProgramAndroid: USER_CHOICE_BILLING</code>
              </li>
              <li>
                <code>alternativeBillingModeAndroid: ALTERNATIVE_ONLY</code> →{' '}
                <code>enableBillingProgramAndroid: EXTERNAL_OFFER</code>
              </li>
            </ul>
          </div>

          <details open style={{ marginTop: '1rem' }}>
            <summary
              style={{
                cursor: 'pointer',
                fontWeight: '600',
                color: 'var(--text-secondary)',
              }}
            >
              References
            </summary>
            <ul
              style={{
                marginTop: '0.5rem',
                paddingLeft: '1.25rem',
                fontSize: '0.875rem',
              }}
            >
              <li>
                <a
                  href="https://developer.android.com/reference/com/android/billingclient/api/Purchase.PurchaseState"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Google Play Billing - Purchase.PurchaseState
                </a>
              </li>
              <li>
                <a
                  href="https://developer.apple.com/documentation/storekit/product/purchaseresult"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Apple StoreKit 2 - Product.PurchaseResult
                </a>
              </li>
            </ul>
          </details>
        </div>
      ),
    },
    // Combined Release - Dec 28, 2025
    {
      id: 'release-dec-28-2025',
      date: new Date('2025-12-28'),
      element: (
        <div key="release-dec-28-2025" style={noteCardStyle}>
          <AnchorLink id="release-dec-28-2025" level="h4">
            📅 openiap-spec v1.3.10 / openiap-google v1.3.19 / openiap-apple
            v1.3.8 -{' '}
            <a
              href="https://developer.android.com/google/play/billing/release-notes#8-3-0"
              target="_blank"
              rel="noopener noreferrer"
            >
              Google Play Billing 8.3.0 External Payments
            </a>
          </AnchorLink>

          <p
            style={{
              marginTop: '0.75rem',
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            InitConnectionConfig enhancement, auto connection management for
            iOS, and External Payments program support.
          </p>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>
              1. Spec v1.3.10 - InitConnectionConfig Enhancement
            </h5>
            <p
              style={{
                margin: '0.25rem 0',
                fontSize: '0.9rem',
                color: 'var(--text-secondary)',
              }}
            >
              Added{' '}
              <code>enableBillingProgramAndroid: BillingProgramAndroid</code>{' '}
              field for easier billing program setup during{' '}
              <Link to="/docs/apis/init-connection">
                <code>initConnection()</code>
              </Link>
              .
            </p>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>
              2. Apple v1.3.8 - Auto Connection Management
            </h5>
            <p
              style={{
                margin: '0.25rem 0',
                fontSize: '0.9rem',
                color: 'var(--text-secondary)',
              }}
            >
              All API methods now automatically call{' '}
              <Link to="/docs/apis/init-connection">
                <code>initConnection()</code>
              </Link>{' '}
              internally. No need to manually call it before using any API.
              Backward compatible.
            </p>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>
              3. Google v1.3.19 - External Payments Program (Japan Only)
            </h5>
            <p
              style={{
                margin: '0.25rem 0',
                fontSize: '0.9rem',
                color: 'var(--text-secondary)',
              }}
            >
              Billing Library 8.3.0 introduces side-by-side choice between
              Google Play Billing and developer's external payment.
            </p>
            <ul
              style={{
                margin: '0.25rem 0',
                paddingLeft: '1.5rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <code>BillingProgramAndroid.EXTERNAL_PAYMENTS</code> - New
                billing program type
              </li>
              <li>
                <code>DeveloperBillingOptionParamsAndroid</code> - Configure
                external payment option
              </li>
              <li>
                <code>DeveloperProvidedBillingDetailsAndroid</code> - Contains
                externalTransactionToken
              </li>
              <li>
                <code>IapEvent.DeveloperProvidedBillingAndroid</code> - New
                event
              </li>
            </ul>
          </div>

          <details open style={{ marginTop: '1rem' }}>
            <summary
              style={{
                cursor: 'pointer',
                fontWeight: '600',
                color: 'var(--text-secondary)',
              }}
            >
              References
            </summary>
            <ul
              style={{
                marginTop: '0.5rem',
                paddingLeft: '1.25rem',
                fontSize: '0.875rem',
              }}
            >
              <li>
                <a
                  href="https://developer.android.com/google/play/billing/externalpaymentlinks"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  External Payment Links Documentation
                </a>
              </li>
              <li>
                <a href="/docs/features/external-purchase#external-payments-830---japan-only">
                  External Payments Implementation Guide
                </a>
              </li>
            </ul>
          </details>
        </div>
      ),
    },

    // v1.3.16 Billing Library 8.2.1 - Dec 24, 2025
    {
      id: 'v1.3.16-billing-821',
      date: new Date('2025-12-24'),
      element: (
        <div key="v1.3.16-billing-821" style={noteCardStyle}>
          <AnchorLink id="v1.3.16-billing-821" level="h4">
            📅 openiap-google v1.3.16 -{' '}
            <a
              href="https://developer.android.com/google/play/billing/release-notes#8-2-1"
              target="_blank"
              rel="noopener noreferrer"
            >
              Google Play Billing 8.2.1
            </a>
          </AnchorLink>

          <p
            style={{
              marginTop: '0.75rem',
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Upgraded from 8.1.0 to 8.2.1 with new Billing Programs API. Skipped
            8.2.0 due to bugs in <code>isBillingProgramAvailableAsync</code> and{' '}
            <code>createBillingProgramReportingDetailsAsync</code>.
          </p>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>1. New APIs</h5>
            <ul
              style={{
                margin: '0.25rem 0',
                paddingLeft: '1.5rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <code>enableBillingProgram()</code> - Setup BillingClient for
                billing programs
              </li>
              <li>
                <code>isBillingProgramAvailableAsync()</code> - Determine user
                eligibility
              </li>
              <li>
                <code>createBillingProgramReportingDetailsAsync()</code> -
                Create external transaction token
              </li>
              <li>
                <code>launchExternalLink()</code> - Initiate external link
              </li>
            </ul>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>2. Deprecated APIs</h5>
            <ul
              style={{
                margin: '0.25rem 0',
                paddingLeft: '1.5rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                <del>
                  <code>enableExternalOffer()</code>
                </del>{' '}
                →{' '}
                <code>
                  enableBillingProgram(BillingProgramAndroid.ExternalOffer)
                </code>
              </li>
              <li>
                <del>
                  <code>isExternalOfferAvailableAsync()</code>
                </del>{' '}
                → <code>isBillingProgramAvailable()</code>
              </li>
              <li>
                <del>
                  <code>createExternalOfferReportingDetailsAsync()</code>
                </del>{' '}
                → <code>createBillingProgramReportingDetails()</code>
              </li>
              <li>
                <del>
                  <code>showExternalOfferInformationDialog()</code>
                </del>{' '}
                → <code>launchExternalLink()</code>
              </li>
            </ul>
          </div>

          <details open style={{ marginTop: '1rem' }}>
            <summary
              style={{
                cursor: 'pointer',
                fontWeight: '600',
                color: 'var(--text-secondary)',
              }}
            >
              References
            </summary>
            <ul
              style={{
                marginTop: '0.5rem',
                paddingLeft: '1.25rem',
                fontSize: '0.875rem',
              }}
            >
              <li>
                <a
                  href="https://developer.android.com/google/play/billing/release-notes#8-2-0"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Billing Library 8.2.0 Release Notes
                </a>
              </li>
              <li>
                <a href="/docs/features/external-purchase">
                  External Purchase Guide
                </a>
              </li>
            </ul>
          </details>
        </div>
      ),
    },

    // v1.3.8 Kotlin null-safe casting - Dec 24, 2025
    {
      id: 'v1.3.8-kotlin-null-safe',
      date: new Date('2025-12-24'),
      element: (
        <div key="v1.3.8-kotlin-null-safe" style={noteCardStyle}>
          <AnchorLink id="v1.3.8-kotlin-null-safe" level="h4">
            📅 openiap-spec v1.3.8 - Kotlin Null-Safe Casting
          </AnchorLink>

          <p
            style={{
              marginTop: '0.75rem',
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Fixed potential <code>TypeCastException</code> in generated Kotlin
            types by using safe casts (<code>as?</code>) instead of unsafe casts
            (<code>as</code>).
          </p>

          <ul
            style={{
              margin: '0.25rem 0',
              paddingLeft: '1.5rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              Lists now use <code>mapNotNull</code> with safe element casting
            </li>
            <li>
              Non-nullable fields provide sensible defaults (empty string,
              false, 0, emptyList)
            </li>
            <li>
              Prevents crashes when JSON keys are missing or contain unexpected
              null values
            </li>
          </ul>
        </div>
      ),
    },

    // v1.3.7 Advanced Commerce Data - Dec 23, 2025
    {
      id: 'v1.3.7-advanced-commerce',
      date: new Date('2025-12-23'),
      element: (
        <div key="v1.3.7-advanced-commerce" style={noteCardStyle}>
          <AnchorLink id="v1.3.7-advanced-commerce" level="h4">
            📅 openiap-spec v1.3.7 / openiap-apple v1.3.7 / openiap-google
            v1.3.15 - Advanced Commerce Data
          </AnchorLink>

          <p
            style={{
              marginTop: '0.75rem',
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Added support for{' '}
            <a
              href="https://developer.apple.com/documentation/storekit/product/purchaseoption/custom(key:value:)"
              target="_blank"
              rel="noopener noreferrer"
            >
              StoreKit 2's Product.PurchaseOption.custom API
            </a>{' '}
            to pass attribution data during purchases.
          </p>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>
              1. <code>advancedCommerceData</code> Field
            </h5>
            <ul
              style={{
                margin: '0.25rem 0',
                paddingLeft: '1.5rem',
                fontSize: '0.9rem',
              }}
            >
              <li>
                New optional field in{' '}
                <Link to="/docs/types/request-purchase-props">
                  <code>RequestPurchaseIosProps</code>
                </Link>{' '}
                and{' '}
                <Link to="/docs/types/request-purchase-props">
                  <code>RequestSubscriptionIosProps</code>
                </Link>
              </li>
              <li>
                Use cases: Campaign attribution, affiliate marketing,
                promotional code tracking
              </li>
            </ul>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>
              2. Deprecated{' '}
              <Link to="/docs/events/ios/promoted-product-listener-ios">
                <code>requestPurchaseOnPromotedProductIOS()</code>
              </Link>
            </h5>
            <p
              style={{
                margin: '0.25rem 0',
                fontSize: '0.9rem',
                color: 'var(--text-secondary)',
              }}
            >
              In StoreKit 2, use <code>promotedProductListenerIOS</code> +{' '}
              <Link to="/docs/apis/request-purchase">
                <code>requestPurchase()</code>
              </Link>{' '}
              directly.
            </p>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <h5 style={{ margin: '0 0 0.25rem 0' }}>
              3. Android: <code>google</code> Field Support
            </h5>
            <p
              style={{
                margin: '0.25rem 0',
                fontSize: '0.9rem',
                color: 'var(--text-secondary)',
              }}
            >
              Now supports <code>google</code> field with fallback to deprecated{' '}
              <code>android</code> field.
            </p>
          </div>
        </div>
      ),
    },

    // v1.3.5 Tag Management - Dec 16, 2025
    {
      id: 'v1.3.5-tag',
      date: new Date('2025-12-16'),
      element: (
        <div key="v1.3.5-tag" style={noteCardStyle}>
          <AnchorLink id="v1.3.5-tag" level="h4">
            📅 openiap-spec v1.3.5 / openiap-apple v1.3.5 - GitHub Release Tag
            Management Update
          </AnchorLink>

          <p
            style={{
              marginTop: '0.75rem',
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            No API changes. Updated GitHub release tag management for Swift
            Package Manager (SPM) compatibility.
          </p>

          <ul
            style={{
              margin: '0.25rem 0',
              paddingLeft: '1.5rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <strong>Apple</strong>: Uses semver tags directly (e.g.,{' '}
              <code>1.3.5</code>) - Required for SPM
            </li>
            <li>
              <strong>Spec</strong>: Uses <code>spec-</code> prefix (e.g.,{' '}
              <code>spec-1.3.5</code>)
            </li>
            <li>
              <strong>Google</strong>: Uses <code>google-</code> prefix (e.g.,{' '}
              <code>google-1.3.5</code>)
            </li>
          </ul>
        </div>
      ),
    },

    // v1.3.4 Platform-Specific Verification - Dec 10, 2025
    {
      id: 'v1.3.4-verify',
      date: new Date('2025-12-10'),
      element: (
        <div key="v1.3.4-verify" style={noteCardStyle}>
          <AnchorLink id="v1.3.4-verify" level="h4">
            📅 openiap-spec v1.3.4 / openiap-google v1.3.14 / openiap-apple
            v1.3.2 - Platform-Specific Verification
          </AnchorLink>

          <p
            style={{
              marginTop: '0.75rem',
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            <code>verifyPurchase</code> API refactored (Breaking Change). Now
            requires platform-specific options. <code>sku</code> moved inside
            each platform options.
          </p>

          <ul
            style={{
              margin: '0.25rem 0',
              paddingLeft: '1.5rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <code>VerifyPurchaseAppleOptions</code> - Apple App Store
              verification
            </li>
            <li>
              <code>VerifyPurchaseGoogleOptions</code> - Google Play with
              packageName, purchaseToken, accessToken
            </li>
            <li>
              <code>VerifyPurchaseHorizonOptions</code> - Meta Horizon (Quest)
              via S2S API
            </li>
            <li>
              <del>
                <code>androidOptions</code>
              </del>{' '}
              → Use <code>google</code> instead
            </li>
          </ul>

          <p style={{ fontSize: '0.9rem' }}>
            See:{' '}
            <a href="/docs/features/validation#verify-purchase">
              verifyPurchase API
            </a>
          </p>
        </div>
      ),
    },

    // v1.3.12 Billing Programs API - Dec 5, 2025
    {
      id: 'v1.3.12-billing',
      date: new Date('2025-12-05'),
      element: (
        <div key="v1.3.12-billing" style={noteCardStyle}>
          <AnchorLink id="v1.3.12-billing" level="h4">
            📅 openiap-google v1.3.12 / openiap-spec v1.3.2 -{' '}
            <a
              href="https://developer.android.com/google/play/billing/release-notes#8-2-0"
              target="_blank"
              rel="noopener noreferrer"
            >
              Google Play Billing 8.2.0
            </a>{' '}
            Billing Programs API
          </AnchorLink>

          <p
            style={{
              marginTop: '0.75rem',
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            New Billing Programs API (8.2.0+) and deprecated alternative billing
            APIs.
          </p>

          <ul
            style={{
              margin: '0.25rem 0',
              paddingLeft: '1.5rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <code>enableBillingProgram()</code>,{' '}
              <code>isBillingProgramAvailable()</code>,{' '}
              <code>createBillingProgramReportingDetails()</code>,{' '}
              <code>launchExternalLink()</code>
            </li>
            <li>
              <del>
                <code>checkAlternativeBillingAvailability()</code>
              </del>{' '}
              → <code>isBillingProgramAvailable()</code>
            </li>
            <li>
              <del>
                <code>showAlternativeBillingInformationDialog()</code>
              </del>{' '}
              → <code>launchExternalLink()</code>
            </li>
          </ul>

          <p style={{ fontSize: '0.9rem' }}>
            See:{' '}
            <a href="/docs/features/external-purchase">
              External Purchase Guide
            </a>
          </p>
        </div>
      ),
    },

    // v1.3.11 Billing 8.1.0 Support - Nov 15, 2025
    {
      id: 'v1.3.11-billing',
      date: new Date('2025-11-15'),
      element: (
        <div key="v1.3.11-billing" style={noteCardStyle}>
          <AnchorLink id="v1.3.11-billing" level="h4">
            📅 openiap-google v1.3.11 / openiap-spec v1.3.1 -{' '}
            <a
              href="https://developer.android.com/google/play/billing/release-notes#8-1-0"
              target="_blank"
              rel="noopener noreferrer"
            >
              Google Play Billing 8.1.0
            </a>
          </AnchorLink>

          <p
            style={{
              marginTop: '0.75rem',
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Billing Library 8.0.0 → 8.1.0, minSdk 21 → 23, Kotlin 2.0.21 →
            2.2.0.
          </p>

          <ul
            style={{
              margin: '0.25rem 0',
              paddingLeft: '1.5rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <code>isSuspendedAndroid</code> - Detect suspended subscriptions
              due to payment failures
            </li>
            <li>
              <code>PreorderDetailsAndroid</code> - New type for pre-order
              products
            </li>
            <li>
              <code>oneTimePurchaseOfferDetailsAndroid</code> - Changed to array
              type
            </li>
          </ul>
        </div>
      ),
    },

    // v1.3.0 Platform Props - Oct 15, 2025
    {
      id: 'v1.3.0-platform',
      date: new Date('2025-10-15'),
      element: (
        <div key="v1.3.0-platform" style={noteCardStyle}>
          <AnchorLink id="v1.3.0-platform" level="h4">
            📅 openiap v1.3.0 - Platform Props & Store Field Updates
          </AnchorLink>

          <p
            style={{
              marginTop: '0.75rem',
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Breaking Changes:{' '}
            <del>
              <code>Purchase.platform</code>
            </del>{' '}
            → <code>store</code>,{' '}
            <del>
              <code>ios/android</code>
            </del>{' '}
            props → <code>apple/google</code>.
          </p>

          <ul
            style={{
              margin: '0.25rem 0',
              paddingLeft: '1.5rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              New: <code>verifyPurchaseWithProvider</code> - Verification with
              external providers like IAPKit
            </li>
          </ul>
        </div>
      ),
    },

    // v1.2.6 validateReceipt → verifyPurchase - Sep 20, 2025
    {
      id: 'v1.2.6-verify',
      date: new Date('2025-09-20'),
      element: (
        <div key="v1.2.6-verify" style={noteCardStyle}>
          <AnchorLink id="v1.2.6-verify" level="h4">
            📅 openiap v1.2.6 - <del>validateReceipt</del> → verifyPurchase
          </AnchorLink>

          <p
            style={{
              marginTop: '0.75rem',
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Terminology alignment with modern StoreKit 2. "Receipt Validation"
            was Apple's legacy term. Unified interface across iOS and Android.
          </p>
        </div>
      ),
    },

    // v1.2.0 Version Alignment - Sep 1, 2025
    {
      id: 'v1.2.0-alignment',
      date: new Date('2025-09-01'),
      element: (
        <div key="v1.2.0-alignment" style={noteCardStyle}>
          <AnchorLink id="v1.2.0-alignment" level="h4">
            📅 openiap v1.2.0 - Version Alignment & Alternative Billing
          </AnchorLink>

          <p
            style={{
              marginTop: '0.75rem',
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            Version jumped from 1.0.12 to 1.2.0 to align with native libraries.
            iOS External Purchase & Android Alternative Billing support.
          </p>
        </div>
      ),
    },

    // openiap-spec 1.0.12 - External Purchase Support - Aug 25, 2025
    {
      id: 'spec-1.0.12-external',
      date: new Date('2025-08-25'),
      element: (
        <div key="spec-1.0.12-external" style={noteCardStyle}>
          <AnchorLink id="spec-1.0.12-external" level="h4">
            📅 openiap-spec 1.0.12 - External Purchase Support
          </AnchorLink>

          <p
            style={{
              marginTop: '0.75rem',
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            iOS External Purchase (iOS 17.4+, 18.2+) and Android Alternative
            Billing (Billing Library 6.2+/7.0+).
          </p>

          <ul
            style={{
              margin: '0.25rem 0',
              paddingLeft: '1.5rem',
              fontSize: '0.9rem',
            }}
          >
            <li>
              <Link to="/docs/apis/ios/can-present-external-purchase-notice-ios">
                <code>canPresentExternalPurchaseNoticeIOS()</code>
              </Link>
              ,{' '}
              <Link to="/docs/apis/ios/present-external-purchase-notice-sheet-ios">
                <code>presentExternalPurchaseNoticeSheetIOS()</code>
              </Link>
              ,{' '}
              <Link to="/docs/apis/ios/present-external-purchase-link-ios">
                <code>presentExternalPurchaseLinkIOS()</code>
              </Link>
            </li>
          </ul>
        </div>
      ),
    },

    // Subscription Status APIs - Aug 15, 2025
    {
      id: 'subscription-status-apis',
      date: new Date('2025-08-15'),
      element: (
        <div key="subscription-status-apis" style={noteCardStyle}>
          <AnchorLink id="subscription-status-apis" level="h4">
            📅 August 2025 - Subscription Status APIs
          </AnchorLink>

          <p
            style={{
              marginTop: '0.75rem',
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            New standardized APIs:{' '}
            <Link to="/docs/apis/get-active-subscriptions">
              <code>getActiveSubscriptions()</code>
            </Link>
            ,{' '}
            <Link to="/docs/apis/has-active-subscriptions">
              <code>hasActiveSubscriptions()</code>
            </Link>{' '}
            - automatic detection without requiring product IDs.
          </p>
        </div>
      ),
    },

    // Billing Library v5 Deprecated - Aug 31, 2024
    {
      id: 'billing-v5-deprecated',
      date: new Date('2024-08-31'),
      element: (
        <div key="billing-v5-deprecated" style={noteCardStyle}>
          <AnchorLink id="billing-v5-deprecated" level="h4">
            📅 August 31, 2024 - Billing Library v5 Deprecated
          </AnchorLink>

          <p
            style={{
              marginTop: '0.75rem',
              marginBottom: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            All apps must use Google Play Billing Library v6.0.1 or later.
            Deadline extended to November 1, 2024.
          </p>
        </div>
      ),
    },
  ];

  // Sort by date (newest first)
  const sortedNotes = [...allNotes].sort(
    (a, b) => b.date.getTime() - a.date.getTime()
  );

  const itemsPerPage = 5;

  return (
    <div className="doc-page">
      <SEO
        title="Releases"
        description="Release notes for OpenIAP packages and framework libraries - new features, bug fixes, and breaking changes."
        path="/docs/updates/releases"
        keywords="IAP updates, validateReceipt, verifyPurchase, receipt validation, purchase verification, migration guide"
      />
      <h1>Releases</h1>
      <p>Release notes for OpenIAP packages and framework libraries.</p>

      <Pagination itemsPerPage={itemsPerPage}>
        {sortedNotes.map((note) => (
          <section key={note.id} className="release-note">
            {note.element}
          </section>
        ))}
      </Pagination>
    </div>
  );
}

export default Releases;
