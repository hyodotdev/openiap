import { Link } from 'react-router-dom';
import AnchorLink from '../../components/AnchorLink';
import SEO from '../../components/SEO';
import { useScrollToHash } from '../../hooks/useScrollToHash';
import { OPENIAP_PROTOCOLS } from '../../lib/versioning';

const { client, commerce } = OPENIAP_PROTOCOLS;

interface ComparisonRow {
  aspect: string;
  client: React.ReactNode;
  commerce: React.ReactNode;
}

const COMPARISON: ComparisonRow[] = [
  {
    aspect: 'Runs',
    client: 'In the app, against the store on the device or a hosted checkout',
    commerce: 'Between backends: your server and a verification provider',
  },
  {
    aspect: 'Answers',
    client: 'What can be bought, and what did this customer just buy?',
    commerce: 'Is this purchase real, whose is it, and what can they use now?',
  },
  {
    aspect: 'Defines',
    client:
      'Products, purchases, subscriptions, purchase events, and error codes',
    commerce:
      'Verification, binding to a user, entitlements, signed lifecycle events',
  },
  {
    aspect: 'Implemented by',
    client: 'The native packages and every framework SDK',
    commerce: 'A provider such as IAPKit, or your own backend',
  },
  {
    aspect: 'Package',
    client: (
      <a href={client.npm}>
        <code>{client.package}</code>
      </a>
    ),
    commerce: (
      <a href={commerce.npm}>
        <code>{commerce.package}</code>
      </a>
    ),
  },
];

interface ReaderPath {
  reader: string;
  to: string;
  label: string;
}

const READER_PATHS: ReaderPath[] = [
  {
    reader: 'You add purchases to an app',
    to: '/docs/setup',
    label: 'Setup Guide',
  },
  {
    reader: 'You build an SDK or a store provider',
    to: '/protocols/client',
    label: 'Client Protocol',
  },
  {
    reader: 'Your backend verifies purchases and grants access',
    to: '/protocols/commerce/getting-started',
    label: 'Call a provider',
  },
  {
    reader: 'You build a verification provider',
    to: '/protocols/commerce/implementation',
    label: 'Build your backend',
  },
];

function ProtocolsOverview(): React.JSX.Element {
  useScrollToHash();

  return (
    <div className="doc-page">
      <SEO
        title="Protocols"
        description="OpenIAP governs two protocols: the Client Protocol an app calls to sell a product, and the Commerce Protocol backends use to verify a purchase and grant access."
        path="/protocols"
        keywords="OpenIAP, Client Protocol, Commerce Protocol, in-app purchase specification, purchase verification"
      />
      <h1>Protocols</h1>
      <p>
        OpenIAP governs two protocols. The{' '}
        <Link to="/protocols/client">Client Protocol</Link> is the purchase API
        an app calls. The{' '}
        <Link to="/protocols/commerce">Commerce Protocol</Link> is the
        server-side contract a backend uses to verify a purchase and decide
        access. Each has its own package and version, both listed in{' '}
        <Link to="/docs/updates/versions#client-protocol">Versions</Link>, and
        an app can adopt one without the other.
      </p>

      <section>
        <AnchorLink id="compare" level="h2">
          Client and Commerce
        </AnchorLink>
        <table className="doc-table">
          <thead>
            <tr>
              <th></th>
              <th>
                <Link to="/protocols/client">Client Protocol</Link>
              </th>
              <th>
                <Link to="/protocols/commerce">Commerce Protocol</Link>
              </th>
            </tr>
          </thead>
          <tbody>
            {COMPARISON.map((row) => (
              <tr key={row.aspect}>
                <td>
                  <strong>{row.aspect}</strong>
                </td>
                <td>{row.client}</td>
                <td>{row.commerce}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section>
        <AnchorLink id="handoff" level="h2">
          Where They Meet
        </AnchorLink>
        <p>
          A purchase crosses from one protocol to the other once. The store
          returns a purchase to the app through the Client Protocol. The app
          sends that purchase to its own backend, and the backend passes it to a
          provider as Commerce Protocol evidence.{' '}
          <Link to="/protocols/commerce/client">From your app</Link> shows which
          field of each store’s purchase becomes the evidence.
        </p>
        <p>
          Nothing else is shared. A Client Protocol release does not change the
          Commerce Protocol wire contract, and a provider can serve an app built
          on any SDK version.
        </p>
      </section>

      <section>
        <AnchorLink id="start" level="h2">
          Where to Start
        </AnchorLink>
        <table className="doc-table">
          <thead>
            <tr>
              <th>If</th>
              <th>Start at</th>
            </tr>
          </thead>
          <tbody>
            {READER_PATHS.map((row) => (
              <tr key={row.to}>
                <td>{row.reader}</td>
                <td>
                  <Link to={row.to}>{row.label}</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section>
        <AnchorLink id="alpha" level="h2">
          Web, Windows, and Linux
        </AnchorLink>
        <p>
          Both protocols carry the three experimental platforms, in alpha. The
          Client Protocol adds the <code>web</code> and <code>windows</code>{' '}
          platforms and the Stripe, Paddle, and Microsoft Store stores; a Linux
          app uses the <code>web</code> platform through hosted checkout. The
          Commerce Protocol adds{' '}
          <Link to="/protocols/commerce/client#evidence">
            evidence for those three stores
          </Link>
          . Their fields may change or be removed in any release.
        </p>
      </section>
    </div>
  );
}

export default ProtocolsOverview;
