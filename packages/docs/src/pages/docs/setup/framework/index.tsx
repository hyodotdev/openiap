import { Link } from 'react-router-dom';
import AnchorLink from '../../../../components/AnchorLink';
import SEO from '../../../../components/SEO';
import { useScrollToHash } from '../../../../hooks/useScrollToHash';
import { LIBRARIES } from '../../../../lib/images';

interface FrameworkRow {
  to: string;
  name: string;
  language: string;
  description: string;
}

const FRAMEWORKS: FrameworkRow[] = LIBRARIES.map((library) => ({
  to: library.setupPath,
  name: library.frameworkName,
  language: library.language,
  description: library.setupDescription,
}));

function FrameworkSetup() {
  useScrollToHash();

  return (
    <div className="doc-page">
      <SEO
        title="Framework Setup"
        description="Choose an OpenIAP-powered framework — Expo, React Native, Flutter, Kotlin Multiplatform, .NET MAUI, or Godot — and follow the install guide."
        path="/docs/setup/framework"
        keywords="OpenIAP, Framework Setup, expo-iap, react-native-iap, flutter_inapp_purchase, kmp-iap, maui-iap, godot-iap"
      />
      <h1>Framework Setup</h1>
      <p>
        Choose your app’s framework for install commands and working code. A
        cross-platform app follows only its framework’s guide: the guide covers
        every platform the framework targets and links the store console steps
        it needs. To have an assistant handle setup,{' '}
        <Link to="/docs/guides/ai-assistants">build with AI</Link>.
      </p>

      <section>
        <AnchorLink id="frameworks" level="h2">
          Supported Frameworks
        </AnchorLink>
        <table className="doc-table">
          <thead>
            <tr>
              <th>Framework</th>
              <th>Language</th>
              <th>Description</th>
            </tr>
          </thead>
          <tbody>
            {FRAMEWORKS.map((row) => (
              <tr key={row.to}>
                <td>
                  <Link to={row.to}>
                    <strong>{row.name}</strong>
                  </Link>
                </td>
                <td>
                  <code>{row.language}</code>
                </td>
                <td>{row.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          Selling on the web, or in a Windows or Linux app? None of these SDKs
          covers that yet. Follow the experimental{' '}
          <Link to="/docs/setup/platform/web">Web</Link>,{' '}
          <Link to="/docs/setup/platform/windows">Windows</Link>, or{' '}
          <Link to="/docs/setup/platform/linux">Linux</Link> setup guide.
        </p>
      </section>

      <section>
        <AnchorLink id="before-you-start" level="h2">
          Before You Start
        </AnchorLink>
        <p>Complete your store’s setup before testing purchases:</p>
        <ul>
          <li>
            <Link to="/docs/setup/platform/ios">iOS Setup</Link> — App Store
            Connect agreement, capabilities, sandbox testers
          </li>
          <li>
            <Link to="/docs/setup/platform/android">Android Setup</Link> — Play
            Console account, license testers, test track
          </li>
          <li>
            <Link to="/docs/setup/store">Store Setup</Link> — only for a store
            other than the platform’s default: Horizon OS, Fire OS, Vega OS, or
            Onside
          </li>
        </ul>
      </section>

      <details>
        <summary>API and implementation references</summary>
        <AnchorLink id="cross-cutting" level="h2">
          Shared references
        </AnchorLink>
        <ul>
          <li>
            <Link to="/docs/apis">API Reference</Link> — every function,
            organized by symbol
          </li>
          <li>
            <Link to="/docs/types">Type Definitions</Link> — every type with
            field tables and cross-links
          </li>
          <li>
            <Link to="/docs/events">Events & Listeners</Link> — purchase / error
            / promoted-product event patterns
          </li>
          <li>
            <Link to="/docs/features/validation">Validation</Link> — server
            verification, IAPKit integration
          </li>
          <li>
            <Link to="/docs/errors">Error Handling</Link> — unified{' '}
            <Link to="/docs/errors#error-structure">
              <code>PurchaseError</code>
            </Link>{' '}
            shape and error codes
          </li>
        </ul>
      </details>
    </div>
  );
}

export default FrameworkSetup;
