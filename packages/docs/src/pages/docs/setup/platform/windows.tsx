import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import AnchorLink from '../../../../components/AnchorLink';
import Callout from '../../../../components/Callout';
import CodeBlock from '../../../../components/CodeBlock';
import DataTable, {
  type DataTableColumn,
} from '../../../../components/DataTable';
import SEO from '../../../../components/SEO';
import { useScrollToHash } from '../../../../hooks/useScrollToHash';

const REPO = 'https://github.com/hyodotdev/openiap/tree/main/packages';
const MICROSOFT_DOCS = 'https://learn.microsoft.com/en-us/windows/uwp/monetize';

interface Route {
  aspect: string;
  microsoft: ReactNode;
  direct: ReactNode;
}

const ROUTES: Route[] = [
  {
    aspect: 'Store',
    microsoft: 'Microsoft Store',
    direct: 'Stripe or Paddle',
  },
  {
    aspect: 'SDK',
    microsoft: 'openiap-win crate',
    direct: '@hyodotdev/openiap-web',
  },
  {
    aspect: 'Payment UI',
    microsoft: 'Store purchase sheet',
    direct: 'System browser, which returns to a loopback address',
  },
  {
    aspect: 'Types',
    microsoft: 'ProductWindows, ProductSubscriptionWindows, PurchaseWindows',
    direct: 'ProductWeb, ProductSubscriptionWeb, PurchaseWeb',
  },
  {
    aspect: 'Start at',
    microsoft: <a href="#partner-center">Set up Partner Center</a>,
    direct: <a href="#direct">Sell outside the Store</a>,
  },
];

const ROUTE_COLUMNS: DataTableColumn<Route>[] = [
  { header: 'How the app is distributed', cell: (row) => row.aspect },
  { header: 'Microsoft Store', cell: (row) => row.microsoft },
  { header: 'App you distribute yourself', cell: (row) => row.direct },
];

interface Capability {
  capability: string;
  microsoft: string;
  hosted: string;
}

const CAPABILITIES: Capability[] = [
  {
    capability: 'Non-consumable',
    microsoft: 'Yes, a durable add-on',
    hosted: 'Yes',
  },
  {
    capability: 'Consumable',
    microsoft: 'Yes, fulfilled when finished',
    hosted: 'Yes, consumed when finished',
  },
  {
    capability: 'Subscription',
    microsoft: 'Yes, a subscription add-on',
    hosted: 'Yes',
  },
  {
    capability: 'Change the plan',
    microsoft: 'No. Each plan is a separate add-on',
    hosted: 'Upgrade now, downgrade at renewal',
  },
  {
    capability: 'Manage or cancel',
    microsoft: 'On the Microsoft account page',
    hosted: 'In the app, or on the provider’s page',
  },
  {
    capability: 'Restore',
    microsoft: 'Read from the Store, by Microsoft account',
    hosted: 'Read from your server, by app account',
  },
  {
    capability: 'Receipt for your server',
    microsoft: 'None. Store ID keys take its place',
    hosted: 'Not needed: your server confirms the payment',
  },
  {
    capability: 'Offers, trials, and offer codes',
    microsoft: 'No. Buyers redeem codes in the Store',
    hosted: 'No',
  },
];

const CAPABILITY_COLUMNS: DataTableColumn<Capability>[] = [
  { header: 'Capability', cell: (row) => row.capability },
  { header: 'Microsoft Store', cell: (row) => row.microsoft },
  { header: 'App you distribute yourself', cell: (row) => row.hosted },
];

interface AddOn {
  addOn: string;
  kind: string;
  finish: string;
}

const ADD_ONS: AddOn[] = [
  {
    addOn: 'Durable',
    kind: 'non-consumable',
    finish: 'The license stays with the Microsoft account',
  },
  {
    addOn: 'Subscription',
    kind: 'subscription',
    finish: 'The license carries its expiry date',
  },
  {
    addOn: 'Developer-managed consumable',
    kind: 'consumable',
    finish:
      'Your app keeps the balance. The Store does not sell it again until you fulfill it',
  },
  {
    addOn: 'Store-managed consumable',
    kind: 'consumable',
    finish:
      'The Store keeps the balance. Your app reports the units as they are used',
  },
];

const ADD_ON_COLUMNS: DataTableColumn<AddOn>[] = [
  { header: 'Add-on in Partner Center', cell: (row) => row.addOn },
  { header: 'OpenIAP kind', cell: (row) => <code>{row.kind}</code> },
  { header: 'After the purchase', cell: (row) => row.finish },
];

interface Problem {
  symptom: ReactNode;
  cause: string;
  fix: ReactNode;
}

const PROBLEMS: Problem[] = [
  {
    symptom: (
      <>
        Error <code>0x803F6107</code>
      </>
    ),
    cause:
      'The package identity does not match a Partner Center app, or this PC has no license for it',
    fix: 'Check the identity name and publisher, then install the Store build once and run it',
  },
  {
    symptom: 'The catalog is empty',
    cause: 'The app or its add-ons are not published yet',
    fix: 'Publish them; a hidden listing is enough',
  },
  {
    symptom: 'Some add-ons are missing',
    cause:
      'A requested Store ID is mistyped, unpublished, or belongs to another app',
    fix: (
      <>
        Compare the request with the answer using <code>missing_store_ids</code>
      </>
    ),
  },
  {
    symptom: 'app_ownership returns Unknown',
    cause: 'The process runs without package identity',
    fix: 'Start the installed MSIX package, not the exe from the build folder',
  },
  {
    symptom: 'Windows refuses to register a development package',
    cause:
      'A Store build of the same identity has the same or a higher version',
    fix: 'Register a higher version, or uninstall the Store build',
  },
];

const PROBLEM_COLUMNS: DataTableColumn<Problem>[] = [
  { header: 'Symptom', cell: (row) => row.symptom },
  { header: 'Cause', cell: (row) => row.cause },
  { header: 'Fix', cell: (row) => row.fix },
];

const CARGO_EXAMPLE = `[target.'cfg(windows)'.dependencies]
openiap-win = "0.0.1"
windows = { version = "0.62", features = ["Win32_Foundation"] }`;

const REGISTER_EXAMPLE = `# In packages/win, with Developer Mode on and the identity in .env.local
bun run store:register -Example

# A package to upload in Partner Center, which signs it
bun run store:register -Pack -Example -Version 1.2.0.0`;

export default function WindowsSetup() {
  useScrollToHash();
  return (
    <div className="doc-page">
      <SEO
        title="Windows Setup"
        description="Experimental: set up a Windows app to sell durable, consumable, and subscription add-ons from the Microsoft Store with the OpenIAP Rust adapter (Partner Center, add-on types, the crate, the example app, troubleshooting), or through hosted checkout in an app you distribute yourself."
        path="/docs/setup/platform/windows"
        keywords="Windows in-app purchase, Microsoft Store in-app purchase, Windows.Services.Store, StoreContext, Rust, Tauri, MSIX, add-on, Partner Center, 0x803F6107, direct download, hosted checkout"
      />
      <h1>Windows Setup Guide</h1>
      <p>
        A Windows app installed from the Microsoft Store can sell add-ons
        through the Store’s own purchase sheet. The Rust crate{' '}
        <code>openiap-win</code> wraps <code>Windows.Services.Store</code> and
        returns OpenIAP product kinds and error codes. A Windows app you
        distribute yourself has no store, and sells through hosted checkout
        instead.
      </p>
      <Callout kind="important" title="Experimental">
        The crate is an alpha, and its API can change. Paid add-ons, and a
        subscription that renews or lapses by itself, have not been tested;{' '}
        <a href="#status">What is verified</a> lists what has.
      </Callout>

      <section>
        <AnchorLink id="routes" level="h2">
          Pick a route
        </AnchorLink>
        <DataTable
          columns={ROUTE_COLUMNS}
          rows={ROUTES}
          rowKey={(row) => row.aspect}
        />
        <p>
          The platform names the purchase API, not the operating system: the
          Store route is the <code>windows</code> platform, and an app you
          distribute yourself reports <code>web</code>.
        </p>
        <AnchorLink id="capabilities" level="h3">
          What each route supports
        </AnchorLink>
        <DataTable
          columns={CAPABILITY_COLUMNS}
          rows={CAPABILITIES}
          rowKey={(row) => row.capability}
        />
      </section>

      <section>
        <AnchorLink id="direct" level="h2">
          Sell outside the Store
        </AnchorLink>
        <p>
          An app you distribute yourself uses the same client and checkout
          server as a web page. Follow{' '}
          <Link to="/docs/setup/platform/web">Web and Linux Setup</Link>:
        </p>
        <ol>
          <li>
            <Link to="/docs/setup/platform/web#server">
              Run the checkout server
            </Link>
            .
          </li>
          <li>
            <Link to="/docs/features/purchase#hosted-checkout-desktop">
              Buy from a desktop app
            </Link>
            : the app opens checkout in the system browser and waits for the
            return on a loopback address.
          </li>
        </ol>
        <p>The rest of this page is the Microsoft Store route.</p>
      </section>

      <section>
        <AnchorLink id="partner-center" level="h2">
          Set up Partner Center
        </AnchorLink>
        <ol>
          <li>Reserve the app’s name in Partner Center.</li>
          <li>
            Copy the package identity name and publisher from{' '}
            <strong>Product identity</strong> into your MSIX manifest. The Store
            works only in a process with that identity.
          </li>
          <li>
            Create the add-ons, and note each one’s 12-character Store ID.
          </li>
          <li>
            Submit the app and the add-ons. For testing, hide the listing so
            that it cannot be found in the Store.
          </li>
          <li>
            Install the app from the Store once and run it. That gives the PC a
            license, and builds with the same identity can then use the Store.
          </li>
        </ol>
        <p>
          Microsoft describes the same steps in{' '}
          <a
            href={`${MICROSOFT_DOCS}/in-app-purchases-and-trials`}
            target="_blank"
            rel="noopener noreferrer"
          >
            In-app purchases and trials
          </a>
          .
        </p>
      </section>

      <section>
        <AnchorLink id="add-on-types" level="h2">
          Choose the add-on type
        </AnchorLink>
        <DataTable
          columns={ADD_ON_COLUMNS}
          rows={ADD_ONS}
          rowKey={(row) => row.addOn}
        />
        <p>
          Two plans of one subscription are two separate add-ons. An app cannot
          switch or cancel a plan: the buyer does that on the{' '}
          <a
            href="https://account.microsoft.com/services"
            target="_blank"
            rel="noopener noreferrer"
          >
            Microsoft account page
          </a>
          .
        </p>
      </section>

      <section>
        <AnchorLink id="install" level="h2">
          Add the crate
        </AnchorLink>
        <p>
          Add the crate from{' '}
          <a href="https://crates.io/crates/openiap-win">crates.io</a>:
        </p>
        <CodeBlock language="toml" children={CARGO_EXAMPLE} />
      </section>

      <section>
        <AnchorLink id="package" level="h2">
          Try the example app
        </AnchorLink>
        <p>
          The <a href={`${REPO}/win`}>Windows package</a> has a Tauri example
          app. The same build sells through the Store when it runs with package
          identity, and through hosted checkout when it does not.
        </p>
        <CodeBlock language="bash" children={REGISTER_EXAMPLE} />
        <p>
          The Store requires a version that ends in <code>.0</code>. Buyers get
          an update only when its version is higher than theirs. The{' '}
          <a href={`${REPO}/win#store-submission`}>package README</a> lists the
          identity values and what the script checks.
        </p>
      </section>

      <section>
        <AnchorLink id="next" level="h2">
          Next: sell an add-on
        </AnchorLink>
        <p>The app is set up. How to call the Store is on these pages:</p>
        <ul>
          <li>
            <Link to="/docs/features/purchase#microsoft-store">Purchase</Link>:
            list the add-ons, buy, and fulfill, in the{' '}
            <strong>Rust → Windows</strong> tabs
          </li>
          <li>
            <Link to="/docs/features/subscription#microsoft-store-subscriptions">
              Subscriptions
            </Link>
          </li>
          <li>
            <Link to="/docs/features/validation#microsoft-store">
              Verify on a server
            </Link>
          </li>
          <li>
            <Link to="/docs/guides/microsoft-store-reference">
              Microsoft Store reference
            </Link>
            : the calls and error codes
          </li>
        </ul>
      </section>

      <section>
        <AnchorLink id="troubleshooting" level="h2">
          Troubleshooting
        </AnchorLink>
        <DataTable
          columns={PROBLEM_COLUMNS}
          rows={PROBLEMS}
          rowKey={(row) => row.cause}
        />
      </section>

      <section>
        <AnchorLink id="status" level="h2">
          What is verified
        </AnchorLink>
        <p>
          Free add-ons of every type were bought from a hidden Store listing.
          Both kinds of consumable were fulfilled, and the durable and the
          subscriptions read back as owned. A subscription was cancelled through
          Microsoft.
        </p>
        <p>
          The Stripe and Paddle sandbox runs of the example app are listed with
          the rest of hosted checkout under{' '}
          <Link to="/docs/setup/platform/web#status">Web and Linux Setup</Link>.
          To try either route, see{' '}
          <Link to="/docs/guides/testing#web-desktop-testing">
            Testing web and desktop
          </Link>
          .
        </p>
      </section>
    </div>
  );
}
