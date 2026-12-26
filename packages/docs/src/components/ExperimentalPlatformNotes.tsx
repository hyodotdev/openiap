import { Link } from 'react-router-dom';

// One copy of each note the API and type pages share for the experimental platforms.

const FEATURE_PAGES = {
  purchase: {
    to: '/docs/features/purchase#web-and-desktop',
    label: 'Purchase',
  },
  subscription: {
    to: '/docs/features/subscription#web-and-desktop',
    label: 'Subscriptions',
  },
};

export function ExperimentalApiNote({
  feature = 'purchase',
}: {
  feature?: keyof typeof FEATURE_PAGES;
}) {
  const page = FEATURE_PAGES[feature];
  return (
    <p>
      <strong>Web, Linux, and Windows (experimental):</strong>{' '}
      <strong>TypeScript → Web / Linux</strong> and{' '}
      <strong>Rust → Windows</strong> below call{' '}
      <code>@hyodotdev/openiap-web</code> and <code>openiap-win</code>;{' '}
      <Link to={page.to}>{page.label}</Link> says what they do differently.
    </p>
  );
}

export function WebPlatformNote() {
  return (
    <p>
      Experimental. The <code>web</code> platform is the hosted checkout an app
      runs itself, with Stripe or Paddle as the store. It covers a browser,
      Linux, and a desktop app you distribute yourself: <code>platform</code>{' '}
      names the purchase API, not the operating system, and the store is on the
      purchase as <code>store</code> and <code>storeId</code>.
    </p>
  );
}

export function WindowsPlatformNote() {
  return (
    <p>
      Experimental. The <code>windows</code> platform is the Microsoft Store
      only, in a Windows app installed from the Store. A Windows app you
      distribute yourself uses the <code>web</code> platform:{' '}
      <code>platform</code> names the purchase API, not the operating system,
      and the store is on the purchase as <code>store</code> and{' '}
      <code>storeId</code>.
    </p>
  );
}
