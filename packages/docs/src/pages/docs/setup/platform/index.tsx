import { Link } from 'react-router-dom';
import AnchorLink from '../../../../components/AnchorLink';
import Callout from '../../../../components/Callout';
import SEO from '../../../../components/SEO';
import { useScrollToHash } from '../../../../hooks/useScrollToHash';

interface PlatformRow {
  to: string;
  name: string;
  store: string;
  covers: string;
}

const PLATFORMS: PlatformRow[] = [
  {
    to: '/docs/setup/platform/ios',
    name: 'iOS',
    store: 'App Store',
    covers: 'App Store Connect, the Xcode configuration, and sandbox testing',
  },
  {
    to: '/docs/setup/platform/android',
    name: 'Android',
    store: 'Google Play',
    covers: 'Play Console, the project configuration, and license testers',
  },
  {
    to: '/docs/setup/platform/web',
    name: 'Web (experimental)',
    store: 'None: Stripe or Paddle hosted checkout takes the payment',
    covers: 'The checkout server, the client, subscriptions, and verification',
  },
  {
    to: '/docs/setup/platform/windows',
    name: 'Windows (experimental)',
    store: 'Microsoft Store',
    covers:
      'Partner Center add-ons and purchases from the Microsoft Store, or hosted checkout in an app you distribute yourself',
  },
  {
    to: '/docs/setup/platform/linux',
    name: 'Linux (experimental)',
    store: 'None: hosted checkout, as on the web',
    covers: 'Hosted checkout opened in the default browser',
  },
];

function PlatformSetup() {
  useScrollToHash();

  return (
    <div className="doc-page">
      <SEO
        title="Platform Setup"
        description="Set up in-app purchases for one platform and its default store: iOS and the App Store, Android and Google Play, Windows and the Microsoft Store, and hosted checkout on the web and Linux."
        path="/docs/setup/platform"
        keywords="OpenIAP, Platform Setup, iOS setup, Android setup, web checkout, Windows, Linux, App Store, Google Play, Microsoft Store"
      />
      <h1>Platform Setup</h1>
      <p>
        A platform guide covers what one platform and its default store need
        before a purchase works: the store console, the project configuration,
        and test purchases.
      </p>

      <Callout kind="tip" title="Using a cross-platform framework?">
        Start from <Link to="/docs/setup/framework">Framework Setup</Link>{' '}
        instead. Your framework’s guide links the iOS and Android steps on this
        page when it reaches them.
      </Callout>

      <section>
        <AnchorLink id="platforms" level="h2">
          Platforms
        </AnchorLink>
        <table className="doc-table">
          <thead>
            <tr>
              <th>Platform</th>
              <th>Default store</th>
              <th>The guide covers</th>
            </tr>
          </thead>
          <tbody>
            {PLATFORMS.map((row) => (
              <tr key={row.to}>
                <td>
                  <Link to={row.to}>
                    <strong>{row.name}</strong>
                  </Link>
                </td>
                <td>{row.store}</td>
                <td>{row.covers}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          Selling through a different store on one of these platforms, such as
          the Amazon Appstore on Fire OS? Add that store in{' '}
          <Link to="/docs/setup/store">Store Setup</Link>.
        </p>
      </section>
    </div>
  );
}

export default PlatformSetup;
