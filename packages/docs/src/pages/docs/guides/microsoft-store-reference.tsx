import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import AnchorLink from '../../../components/AnchorLink';
import Callout from '../../../components/Callout';
import DataTable, { type DataTableColumn } from '../../../components/DataTable';
import SEO from '../../../components/SEO';
import { useScrollToHash } from '../../../hooks/useScrollToHash';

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
    call: 'current_app()',
    answers:
      'The app’s own Store listing. Call it at startup: it fails when the package is not associated with a Partner Center app.',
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
      'Finishes a consumable. The quantity is 1 for a developer-managed one, and the units the buyer used for a Store-managed one. Save the tracking id before the first call and reuse it on a retry, so the Store counts the report once.',
  },
  {
    call: 'unfulfilled_consumables()',
    answers:
      'Consumables the account bought and the app has not fulfilled: quantity is 1 for a developer-managed one, and the remaining balance for a Store-managed one. Read it at startup to recover a purchase that was interrupted.',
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
        The keys a server needs to{' '}
        <Link to="/docs/features/validation#microsoft-store">
          verify a purchase
        </Link>{' '}
        with the Store.
      </>
    ),
  },
];

const FUNCTIONS: Method[] = [
  {
    call: 'store::tracking_id(text)',
    answers: 'The GUID fulfill_consumable takes, from your saved text.',
  },
  {
    call: 'missing_store_ids(&requested, &products)',
    answers: 'The Store IDs you asked for that fetch_products did not return.',
  },
  {
    call: 'store::has_package_identity()',
    answers: 'Whether the process runs from an MSIX package.',
  },
  {
    call: 'store::is_elevated()',
    answers:
      'Whether the process runs as administrator, which MicrosoftStore::new refuses.',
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
    code: 'item-unavailable',
    when: 'The Store has no product with this Store ID, or it is not published',
    action: 'Check the Store ID and that the add-on is published',
  },
  {
    code: 'item-not-owned',
    when: 'The fulfilled quantity is more than the account has left',
    action: 'Read unfulfilled_consumables and report no more than that',
  },
  {
    code: 'network-error',
    when: 'The Store could not be reached, or the device is offline',
    action: 'Retry once online; reuse the tracking id when fulfilling',
  },
  {
    code: 'service-error',
    when: 'The Store failed, nobody is signed in to it, or the app runs as a trial',
    action:
      'Read the message: retry later, ask the buyer to sign in to the Microsoft Store, or offer the full version',
  },
  {
    code: 'feature-not-supported',
    when: 'The Store does not support the operation',
    action: 'Do not retry; log the hresult',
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

export default function MicrosoftStoreReference() {
  useScrollToHash();
  return (
    <div className="doc-page">
      <SEO
        title="Microsoft Store reference"
        description="Experimental: the calls and error codes of the OpenIAP Rust crate openiap-win for Microsoft Store add-ons in a Windows app."
        path="/docs/guides/microsoft-store-reference"
        keywords="openiap-win, MicrosoftStore, fetch_products, request_purchase, fulfill_consumable, unfulfilled_consumables, store_ownership, app_ownership, store_id_keys, Microsoft Store error codes, PurchaseError hresult"
      />
      <h1>Microsoft Store reference</h1>
      <p>
        Look up the calls and error codes of the <code>openiap-win</code> crate
        here. To set the app up, start with{' '}
        <Link to="/docs/setup/platform/windows">Windows Setup</Link>; to build a
        purchase step by step, see{' '}
        <Link to="/docs/features/purchase#microsoft-store">Purchase</Link>.
      </p>
      <Callout kind="important" title="Alpha">
        The crate is an alpha, and anything on this page can change between
        releases.
      </Callout>

      <section>
        <AnchorLink id="methods" level="h2">
          Calls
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
        <p>The crate also has these functions:</p>
        <DataTable
          columns={METHOD_COLUMNS}
          rows={FUNCTIONS}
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
    </div>
  );
}
