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

interface AddOn {
  addOn: string;
  kind: string;
  finish: string;
}

const ADD_ONS: AddOn[] = [
  {
    addOn: 'Durable',
    kind: 'non-consumable',
    finish: 'Nothing to report. The license stays with the Microsoft account',
  },
  {
    addOn: 'Subscription',
    kind: 'subscription',
    finish: 'Nothing to report. The license carries its expiry date',
  },
  {
    addOn: 'Developer-managed consumable',
    kind: 'consumable',
    finish:
      'Report a quantity of 1 after you deliver. The Store does not sell it again before that',
  },
  {
    addOn: 'Store-managed consumable',
    kind: 'consumable',
    finish:
      'Report the number of units used. The Store keeps the remaining balance',
  },
];

const ADD_ON_COLUMNS: DataTableColumn<AddOn>[] = [
  { header: 'Add-on in Partner Center', cell: (row) => row.addOn },
  { header: 'OpenIAP kind', cell: (row) => <code>{row.kind}</code> },
  { header: 'Finishing the purchase', cell: (row) => row.finish },
];

interface Method {
  call: string;
  answers: ReactNode;
}

const METHODS: Method[] = [
  {
    call: 'MicrosoftStore::new(window)',
    answers:
      'Binds the Store to your app’s top-level window. It refuses a child or console window and a process running as administrator.',
  },
  {
    call: 'fetch_products(&store_ids)',
    answers:
      'The add-ons with these Store IDs, or every add-on of the app for an empty list.',
  },
  {
    call: 'request_purchase(store_id)',
    answers: (
      <>
        Opens the Store’s sheet and returns when it closes, with the status{' '}
        <code>Succeeded</code>, <code>Cancelled</code>, or <code>Failed</code>.
      </>
    ),
  },
  {
    call: 'fulfill_consumable(store_id, quantity, tracking_id)',
    answers:
      'Finishes a consumable. Save the tracking id before the first call and reuse it on a retry, so the Store counts the report once.',
  },
  {
    call: 'unfulfilled_consumables()',
    answers:
      'Consumables the account bought and the app has not fulfilled. Read it at startup to recover a purchase that was interrupted.',
  },
  {
    call: 'store_ownership()',
    answers:
      'Durable and subscription licenses of the signed-in Microsoft account, with each expiry. Their store_id ends in a /SKU suffix.',
  },
  {
    call: 'app_ownership()',
    answers: (
      <>
        The app’s own license: <code>Licensed</code>, <code>Trial</code>,{' '}
        <code>Unlicensed</code>, or <code>Unknown</code> without package
        identity.
      </>
    ),
  },
  {
    call: 'store_id_keys(collections_ticket, purchase_ticket, publisher_user_id)',
    answers: (
      <>
        The keys a server needs to <a href="#verify">verify a purchase</a> with
        the Store.
      </>
    ),
  },
];

const METHOD_COLUMNS: DataTableColumn<Method>[] = [
  { header: 'Call', cell: (row) => <code>{row.call}</code> },
  { header: 'What it does', cell: (row) => row.answers },
];

interface ErrorRow {
  code: string;
  when: string;
  action: string;
}

const ERRORS: ErrorRow[] = [
  {
    code: 'user-cancelled',
    when: 'The buyer closed the sheet',
    action: 'Show nothing, or offer the product again',
  },
  {
    code: 'already-owned',
    when: 'The Microsoft account owns the add-on, or a consumable is not fulfilled yet',
    action:
      'Read the licenses, or fulfill the consumable from unfulfilled_consumables',
  },
  {
    code: 'item-not-owned',
    when: 'The fulfilled quantity is more than the account has left',
    action: 'Read unfulfilled_consumables and report no more than that',
  },
  {
    code: 'network-error',
    when: 'The Store could not be reached',
    action: 'Retry; reuse the tracking id when fulfilling',
  },
  {
    code: 'service-error',
    when: 'The Store failed, or issued no Store ID key because nobody is signed in',
    action: 'Retry later, or ask the buyer to sign in to the Microsoft Store',
  },
  {
    code: 'developer-error',
    when: 'The package is not associated with a Partner Center app, the process has no package identity or runs as administrator, or an argument is wrong, such as a blank Store ID',
    action: 'Fix the cause the message names',
  },
];

const ERROR_COLUMNS: DataTableColumn<ErrorRow>[] = [
  { header: 'Code', cell: (row) => <code>{row.code}</code> },
  { header: 'When', cell: (row) => row.when },
  { header: 'What to do', cell: (row) => row.action },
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
openiap-microsoft-store = { path = "../openiap/packages/win" }
windows = { version = "0.62", features = ["Win32_Foundation"] }`;

const PRODUCTS_EXAMPLE = `use openiap_microsoft_store::store::MicrosoftStore;
use openiap_microsoft_store::PurchaseError;
use windows::Win32::Foundation::HWND;

fn show_products(window: HWND) -> Result<(), PurchaseError> {
    let store = MicrosoftStore::new(window)?;
    // An empty list asks for every add-on of this app.
    for product in store.fetch_products(&[])? {
        println!(
            "{} ({}): {} {}",
            product.title,
            product.kind.as_str(),
            product.display_price,
            product.store_id, // the 12-character ID request_purchase takes
        );
    }
    Ok(())
}`;

const PURCHASE_EXAMPLE = `use openiap_microsoft_store::store::{tracking_id, MicrosoftStore};
use openiap_microsoft_store::{PurchaseError, PurchaseStatus};
use windows::Win32::Foundation::HWND;

/// Buys a developer-managed consumable. Returns false when the buyer closed the sheet.
/// \`saved_tracking_id\` is a GUID you stored before this purchase began.
fn buy_coins(
    window: HWND,
    store_id: &str,
    saved_tracking_id: &str,
) -> Result<bool, PurchaseError> {
    let store = MicrosoftStore::new(window)?;

    // Blocks until the Store's sheet closes, so run it off the UI thread.
    let result = store.request_purchase(store_id);
    match result.status {
        PurchaseStatus::Succeeded => {}
        PurchaseStatus::Cancelled => return Ok(false),
        PurchaseStatus::Failed => {
            return Err(result
                .error
                .unwrap_or_else(|| PurchaseError::developer("no error was given")))
        }
    }

    // Your own code: add the coins once per tracking id.
    deliver_once(saved_tracking_id);

    // Until this succeeds, the Store does not sell the add-on again.
    store.fulfill_consumable(store_id, 1, tracking_id(saved_tracking_id)?)?;
    Ok(true)
}`;

const OWNERSHIP_EXAMPLE = `use openiap_microsoft_store::store::MicrosoftStore;
use openiap_microsoft_store::PurchaseError;

/// The product ids whose license is active on the signed-in Microsoft account.
fn active_product_ids(store: &MicrosoftStore) -> Result<Vec<String>, PurchaseError> {
    Ok(store
        .store_ownership()?
        .into_iter()
        .filter(|license| license.is_active)
        .map(|license| license.product_id)
        .collect())
}`;

const REGISTER_EXAMPLE = `# In packages/win, with Developer Mode on and the identity in .env.local
bun run store:register -Example

# A package to upload in Partner Center, which signs it
bun run store:register -Pack -Example -Version 1.2.0.0`;

export default function MicrosoftStoreGuide() {
  useScrollToHash();
  return (
    <div className="doc-page">
      <SEO
        title="Microsoft Store"
        description="Experimental: sell durable, consumable, and subscription add-ons in a Windows app from the Microsoft Store with the OpenIAP Rust adapter: Partner Center setup, purchases, fulfillment, ownership, and verification."
        path="/docs/guides/web-desktop/microsoft-store"
        keywords="Microsoft Store in-app purchase, Windows.Services.Store, StoreContext, Rust, Tauri, MSIX, add-on, consumable fulfillment, Partner Center, 0x803F6107"
      />
      <h1>Microsoft Store</h1>
      <p>
        A Windows app installed from the Microsoft Store can sell add-ons
        through the Store’s own purchase sheet. The Rust crate{' '}
        <code>openiap-microsoft-store</code> wraps{' '}
        <code>Windows.Services.Store</code> and returns OpenIAP product kinds
        and error codes. A Windows app you distribute yourself uses{' '}
        <Link to="/docs/guides/web-desktop#desktop">hosted checkout</Link>{' '}
        instead.
      </p>
      <Callout kind="important" title="Experimental, not published yet">
        The crate is not on crates.io, and its API can change. Free add-ons have
        been bought, fulfilled, and read back from a hidden Store listing. Paid
        add-ons, and a subscription that renews or lapses by itself, have not
        been tested.
      </Callout>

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
          Until it is published, clone the repository and depend on the crate by
          path:
        </p>
        <CodeBlock language="toml" children={CARGO_EXAMPLE} />
      </section>

      <section>
        <AnchorLink id="products" level="h2">
          List the add-ons
        </AnchorLink>
        <CodeBlock language="text" children={PRODUCTS_EXAMPLE} />
        <p>
          A product has two ids. <code>id</code> is the product id you chose in
          Partner Center; <code>store_id</code> is the one the Store calls take.
        </p>
      </section>

      <section>
        <AnchorLink id="purchase" level="h2">
          Buy and fulfill
        </AnchorLink>
        <CodeBlock language="text" children={PURCHASE_EXAMPLE} />
        <p>
          A durable or a subscription needs no fulfillment: stop after{' '}
          <code>Succeeded</code>. If the app closes between the purchase and the
          report, <code>unfulfilled_consumables</code> still lists the
          consumable at the next start. Deliver and fulfill it then, with the
          same saved tracking id.
        </p>
      </section>

      <section>
        <AnchorLink id="ownership" level="h2">
          Read what the buyer owns
        </AnchorLink>
        <CodeBlock language="text" children={OWNERSHIP_EXAMPLE} />
        <p>
          The license belongs to the Microsoft account, not to your app’s
          account. On a shared PC, another user of your app sees the same
          licenses. If your app has its own sign-in, verify the purchase on a
          server and record which account it belongs to.
        </p>
      </section>

      <section>
        <AnchorLink id="methods" level="h2">
          All calls
        </AnchorLink>
        <p>
          <code>MicrosoftStore</code> has these methods. A call to the Store
          blocks until it answers, so run it on a worker thread.
        </p>
        <DataTable
          columns={METHOD_COLUMNS}
          rows={METHODS}
          rowKey={(row) => row.call}
        />
      </section>

      <section>
        <AnchorLink id="errors" level="h2">
          Errors
        </AnchorLink>
        <p>
          A <code>PurchaseError</code> carries the shared code, a message, and
          the Store’s <code>hresult</code> when there is one.
        </p>
        <DataTable
          columns={ERROR_COLUMNS}
          rows={ERRORS}
          rowKey={(row) => row.code}
        />
      </section>

      <section>
        <AnchorLink id="verify" level="h2">
          Verify on a server
        </AnchorLink>
        <p>
          The Store gives the app no receipt. A server checks a purchase with
          the Store’s own services instead, using keys the app makes on the
          device:
        </p>
        <ol>
          <li>
            The server gets service tickets with your Microsoft Entra ID app.
            IAPKit issues them from{' '}
            <code>POST /v1/microsoft/service-tickets</code>.
          </li>
          <li>
            The app passes them to <code>store_id_keys</code> with your own
            anonymous id for the signed-in user. Give the purchase ticket only
            for a subscription.
          </li>
          <li>
            The app sends the keys with the add-on’s product id and Store ID.
            See{' '}
            <Link to="/docs/guides/web-desktop#verify-with-iapkit">
              Verify with IAPKit
            </Link>{' '}
            for the request.
          </li>
        </ol>
        <p>
          Microsoft documents a key as valid for 30 days. Anyone who holds it
          gets the same answer, so treat it as a secret of that user.
        </p>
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
          The Store requires a version that ends in <code>.0</code> and is
          higher than the last submission. The{' '}
          <a href={`${REPO}/win#store-submission`}>package README</a> lists the
          identity values and what the script checks.
        </p>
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
    </div>
  );
}
