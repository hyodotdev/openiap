import {
  Navigate,
  Route,
  Routes,
  NavLink,
  Link,
  useLocation,
} from 'react-router-dom';
import DocsShell from '../../components/DocsShell';
import { MenuDropdown, type MenuEntry } from '../../components/MenuDropdown';
import NotFound from '../404';
import ProtocolsOverview from './overview';
import ClientProtocol from './client';
import Overview from './commerce/overview';
import Authentication from './commerce/authentication';
import Capabilities from './commerce/capabilities';
import Conformance from './commerce/conformance';
import Graphql from './commerce/graphql';
import Operations from './commerce/operations';
import Profiles from './commerce/profiles';
import Rest from './commerce/rest';
import Versioning from './commerce/versioning';
import Webhooks from './commerce/webhooks';
import Ecosystem from './commerce/ecosystem';
import GettingStarted from './commerce/getting-started';
import Implementation from './commerce/implementation';
import Client from './commerce/client';
import Whitepaper from './commerce/whitepaper';

const COMMERCE = '/protocols/commerce';

const COMMERCE_GUIDES: MenuEntry[] = [
  { to: `${COMMERCE}/client`, label: 'From your app' },
  { to: `${COMMERCE}/getting-started`, label: 'Call a provider' },
  { to: `${COMMERCE}/implementation`, label: 'Build your backend' },
  { to: `${COMMERCE}/ecosystem`, label: 'Join the ecosystem' },
];

const COMMERCE_REFERENCE = [
  {
    label: 'Terms & responsibilities',
    items: [
      {
        to: `${COMMERCE}/profiles`,
        label: 'Profiles · service responsibilities',
      },
      { to: `${COMMERCE}/operations`, label: 'Operations · API calls' },
      {
        to: `${COMMERCE}/authentication`,
        label: 'Authentication · who may call',
      },
    ],
  },
  {
    label: 'APIs & event delivery',
    items: [
      { to: `${COMMERCE}/rest`, label: 'REST' },
      { to: `${COMMERCE}/graphql`, label: 'GraphQL' },
      { to: `${COMMERCE}/webhooks`, label: 'Events & Webhooks' },
    ],
  },
  {
    label: 'Compatibility',
    items: [
      {
        to: `${COMMERCE}/capabilities`,
        label: 'Capabilities · supported features',
      },
      {
        to: `${COMMERCE}/conformance`,
        label: 'Conformance · contract checks',
      },
      { to: `${COMMERCE}/versioning`, label: 'Versioning' },
    ],
  },
];

const WHITEPAPER = { to: `${COMMERCE}/whitepaper`, label: 'Whitepaper' };

/** The two contracts OpenIAP governs: their own section, not pages of the SDK docs. */
function Protocols() {
  const { pathname, search, hash } = useLocation();

  const isReference =
    pathname === WHITEPAPER.to ||
    COMMERCE_REFERENCE.some((group) =>
      group.items.some((item) => item.to === pathname)
    );

  // A trailing slash renders the page but leaves NavLink's exact match
  // unsatisfied, so the sidebar highlights nothing. Canonicalise instead.
  const canonical = pathname.replace(/\/+$/, '');
  if (canonical !== pathname) {
    return <Navigate to={{ pathname: canonical, search, hash }} replace />;
  }

  return (
    <DocsShell
      navLabel="protocols navigation"
      wide={pathname === COMMERCE}
      nav={(closeSidebar) => (
        <ul>
          <li>
            <NavLink
              to="/protocols"
              end
              className={({ isActive }) => (isActive ? 'active' : '')}
              onClick={closeSidebar}
            >
              Overview
            </NavLink>
          </li>
          <li>
            <NavLink
              to="/protocols/client"
              className={({ isActive }) => (isActive ? 'active' : '')}
              onClick={closeSidebar}
            >
              Client Protocol
            </NavLink>
          </li>
          <MenuDropdown
            title="Commerce Protocol"
            titleTo={COMMERCE}
            items={[...COMMERCE_GUIDES, ...COMMERCE_REFERENCE, WHITEPAPER]}
            defaultExpanded
            onItemClick={closeSidebar}
          />
        </ul>
      )}
    >
      {isReference && (
        <div className="commerce-reference-context">
          <span>Reference</span>
          <Link to={`${COMMERCE}/getting-started`}>
            Follow the purchase walkthrough →
          </Link>
        </div>
      )}
      <Routes>
        <Route index element={<ProtocolsOverview />} />
        <Route path="client" element={<ClientProtocol />} />
        <Route path="commerce" element={<Overview />} />
        <Route path="commerce/ecosystem" element={<Ecosystem />} />
        <Route path="commerce/client" element={<Client />} />
        <Route path="commerce/getting-started" element={<GettingStarted />} />
        <Route path="commerce/implementation" element={<Implementation />} />
        <Route path="commerce/whitepaper" element={<Whitepaper />} />
        <Route path="commerce/profiles" element={<Profiles />} />
        <Route path="commerce/operations" element={<Operations />} />
        <Route path="commerce/rest" element={<Rest />} />
        <Route path="commerce/graphql" element={<Graphql />} />
        <Route path="commerce/webhooks" element={<Webhooks />} />
        <Route path="commerce/authentication" element={<Authentication />} />
        <Route path="commerce/capabilities" element={<Capabilities />} />
        <Route path="commerce/conformance" element={<Conformance />} />
        <Route path="commerce/versioning" element={<Versioning />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </DocsShell>
  );
}

export default Protocols;
