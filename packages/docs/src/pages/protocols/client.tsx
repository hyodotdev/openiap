import { Link } from 'react-router-dom';
import AnchorLink from '../../components/AnchorLink';
import Callout from '../../components/Callout';
import PackageInstall from '../../components/PackageInstall';
import SEO from '../../components/SEO';
import { useScrollToHash } from '../../hooks/useScrollToHash';
import { LIBRARIES } from '../../lib/images';
import { OPENIAP_PROTOCOLS } from '../../lib/versioning';

const { client } = OPENIAP_PROTOCOLS;
const SCHEMA_SOURCE =
  'https://github.com/hyodotdev/openiap/tree/main/specs/client/schema';

interface ReferenceRow {
  to: string;
  name: string;
  covers: string;
}

const REFERENCE: ReferenceRow[] = [
  {
    to: '/docs/types',
    name: 'Types',
    covers: 'Products, purchases, subscriptions, and the request arguments',
  },
  {
    to: '/docs/apis',
    name: 'APIs',
    covers:
      'Connecting to the store, fetching products, requesting and finishing a purchase',
  },
  {
    to: '/docs/events',
    name: 'Events',
    covers: 'The purchase update and purchase error an app listens for',
  },
  {
    to: '/docs/errors',
    name: 'Errors',
    covers: 'The error codes every platform maps its failures to',
  },
  {
    to: '/docs/lifecycle',
    name: 'Life Cycle',
    covers: 'The order of calls from connecting to finishing a transaction',
  },
];

interface PlatformRow {
  platform: string;
  stores: string;
  implementation: string;
  setup: string;
}

// Rows follow the IapPlatform enum; stores follow IapStore.
const PLATFORMS: PlatformRow[] = [
  {
    platform: 'ios',
    stores: 'App Store',
    implementation: 'openiap-apple',
    setup: '/docs/setup/platform/ios',
  },
  {
    platform: 'android',
    stores: 'Google Play, Amazon Appstore, Meta Horizon Store',
    implementation: 'openiap-google',
    setup: '/docs/setup/platform/android',
  },
  {
    platform: 'web (alpha)',
    stores: 'Stripe, Paddle',
    implementation: '@hyodotdev/openiap-web',
    setup: '/docs/setup/platform/web',
  },
  {
    platform: 'windows (alpha)',
    stores: 'Microsoft Store',
    implementation: 'openiap-win',
    setup: '/docs/setup/platform/windows',
  },
];

function ClientProtocol(): React.JSX.Element {
  useScrollToHash();

  return (
    <div className="doc-page">
      <SEO
        title="Client Protocol"
        description="The OpenIAP Client Protocol is the purchase API an app calls: one GraphQL contract for products, purchases, subscriptions, events, and errors that every SDK implements."
        path="/protocols/client"
        keywords="OpenIAP, Client Protocol, in-app purchase API, GraphQL schema, generated types, IapPlatform, IapStore"
      />
      <h1>Client Protocol</h1>
      <p>
        The Client Protocol is the purchase API an app calls. It is one GraphQL
        contract for products, purchases, subscriptions, events, and errors, so
        the same call fetches a product or starts a purchase on every platform
        and in every framework.
      </p>
      <p>
        It is published as{' '}
        <a href={client.npm}>
          <code>{client.package}</code>
        </a>
        . <Link to="/docs/updates/versions#client-protocol">Versions</Link>{' '}
        gives the current protocol version next to the native and framework
        releases built on it.
      </p>

      <section>
        <AnchorLink id="reference" level="h2">
          What It Defines
        </AnchorLink>
        <p>The reference lives in the documentation, one section per part.</p>
        <table className="doc-table">
          <thead>
            <tr>
              <th>Part</th>
              <th>Covers</th>
            </tr>
          </thead>
          <tbody>
            {REFERENCE.map((row) => (
              <tr key={row.to}>
                <td>
                  <Link to={row.to}>
                    <strong>{row.name}</strong>
                  </Link>
                </td>
                <td>{row.covers}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section>
        <AnchorLink id="platforms" level="h2">
          Platforms and Stores
        </AnchorLink>
        <p>
          A platform is the purchase API an app talks to. A store is who charges
          the customer. A product carries its platform and a purchase carries
          its store, so an app can tell a Google Play purchase from an Amazon
          one on the same Android code path.
        </p>
        <table className="doc-table">
          <thead>
            <tr>
              <th>Platform</th>
              <th>Stores</th>
              <th>Native implementation</th>
            </tr>
          </thead>
          <tbody>
            {PLATFORMS.map((row) => (
              <tr key={row.platform}>
                <td>
                  <Link to={row.setup}>
                    <code>{row.platform}</code>
                  </Link>
                </td>
                <td>{row.stores}</td>
                <td>
                  <code>{row.implementation}</code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <Callout title="Web and Windows are alpha">
          Their types may change or be removed in any release. A Linux app has
          no platform of its own: it opens hosted checkout through the{' '}
          <code>web</code> platform, as the{' '}
          <Link to="/docs/setup/platform/web#linux">Web and Linux guide</Link>{' '}
          shows.
        </Callout>
      </section>

      <section>
        <AnchorLink id="source" level="h2">
          One Schema, Generated Types
        </AnchorLink>
        <p>
          The contract is written once as{' '}
          <a href={SCHEMA_SOURCE}>GraphQL schema files</a>: common types and
          APIs, the error codes, the events, and one file per platform. Typed
          code for TypeScript, Swift, Kotlin, Dart, GDScript, and C# is
          generated from them and copied into each SDK, so no SDK writes its own
          copy of a type.
        </p>
        <p>
          The native packages and the framework libraries{' '}
          <strong>implement</strong> the protocol. None of them defines it, and
          none may extend the contract locally: a new API starts as a schema
          change here.
        </p>
      </section>

      <section>
        <AnchorLink id="implementations" level="h2">
          Framework SDKs
        </AnchorLink>
        <p>
          An app normally calls the protocol through its framework’s SDK, which
          wraps the native packages above.
        </p>
        <ul>
          {LIBRARIES.map((library) => (
            <li key={library.name}>
              <Link to={library.setupPath}>{library.frameworkName}</Link>:{' '}
              <code>{library.name}</code>
            </li>
          ))}
        </ul>
        <p>
          To sell through a store OpenIAP does not ship, see{' '}
          <Link to="/docs/guides/store-providers">Store Providers</Link>.
        </p>
      </section>

      <section>
        <AnchorLink id="package" level="h2">
          Use the Types Directly
        </AnchorLink>
        <p>
          A backend or a tool that only needs the types and enums installs the
          contract package itself.
        </p>
        <PackageInstall packageName={client.package} />
      </section>

      <section>
        <AnchorLink id="commerce" level="h2">
          After the Purchase
        </AnchorLink>
        <p>
          The Client Protocol ends when the store returns a purchase. Whether
          that purchase is real, and what the customer can use, is the{' '}
          <Link to="/protocols/commerce">Commerce Protocol</Link>’s question.{' '}
          <Link to="/protocols/commerce/client">From your app</Link> shows what
          the app hands to its backend.
        </p>
      </section>
    </div>
  );
}

export default ClientProtocol;
