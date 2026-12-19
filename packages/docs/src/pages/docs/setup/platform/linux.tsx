import { Link } from 'react-router-dom';
import AnchorLink from '../../../../components/AnchorLink';
import Callout from '../../../../components/Callout';
import SEO from '../../../../components/SEO';
import { useScrollToHash } from '../../../../hooks/useScrollToHash';

const REPO = 'https://github.com/hyodotdev/openiap/tree/main/packages';

export default function LinuxSetup() {
  useScrollToHash();
  return (
    <div className="doc-page">
      <SEO
        title="Linux Setup"
        description="Experimental: sell consumables, non-consumables, and subscriptions in a Linux desktop app through OpenIAP hosted checkout (Stripe, Paddle), opened in the default browser."
        path="/docs/setup/platform/linux"
        keywords="Linux in-app purchase, Linux desktop app payments, hosted checkout, Stripe, Paddle, Tauri, WebKitGTK, xdg-open, loopback return"
      />
      <h1>Linux Setup Guide</h1>
      <p>
        OpenIAP has no app-store adapter for Linux, so a Linux app always sells
        through hosted checkout with Stripe or Paddle. It uses the same client
        and checkout server as a web page, and this page only adds what is
        specific to Linux.
      </p>
      <Callout kind="important" title="Experimental">
        Linux support is experimental, and <code>@hyodotdev/openiap-web</code>{' '}
        is an alpha.{' '}
        <Link to="/docs/setup/platform/web#install">Web Setup</Link> shows how
        to install it.
      </Callout>

      <section>
        <AnchorLink id="steps" level="h2">
          Follow Web Setup
        </AnchorLink>
        <ol>
          <li>
            <Link to="/docs/setup/platform/web#server">
              Run the checkout server
            </Link>
            .
          </li>
          <li>
            <Link to="/docs/setup/platform/web#desktop">
              Buy from a desktop app
            </Link>
            : the app opens checkout in the default browser and waits for the
            return on a loopback address.
          </li>
          <li>
            <Link to="/docs/setup/platform/web#subscriptions">
              Subscriptions
            </Link>{' '}
            and{' '}
            <Link to="/docs/setup/platform/web#verify-with-iapkit">
              verification with IAPKit
            </Link>{' '}
            work as they do on the web.
          </li>
        </ol>
      </section>

      <section>
        <AnchorLink id="example" level="h2">
          Try the example app
        </AnchorLink>
        <p>
          The <a href={`${REPO}/linux`}>Linux package</a> has a Tauri example
          app on WebKitGTK that opens checkout with <code>xdg-open</code>. Its
          README lists what to install and how to run it, and{' '}
          <Link to="/docs/guides/testing#web-desktop-testing">
            Testing web and desktop
          </Link>{' '}
          covers the sandbox accounts and test cards.
        </p>
      </section>

      <section>
        <AnchorLink id="status" level="h2">
          What is verified
        </AnchorLink>
        <p>
          The example app builds and runs on Ubuntu 24.04 under WSLg
          (WebKitGTK), not on a native Linux machine: it loads the page, reports
          the desktop-direct channel, issues a loopback return URL, opens a
          Stripe checkout URL in the system browser, and refuses other URLs. Its
          Stripe and Paddle sandbox runs are listed with the rest of hosted
          checkout under{' '}
          <Link to="/docs/setup/platform/web#status">Web Setup</Link>.
        </p>
      </section>
    </div>
  );
}
