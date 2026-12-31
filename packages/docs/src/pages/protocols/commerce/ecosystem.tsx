import { COMMERCE_PROTOCOL_LINKS } from '../../../lib/config';
import { Link } from 'react-router-dom';
import AnchorLink from '../../../components/AnchorLink';
import DataTable from '../../../components/DataTable';
import SEO from '../../../components/SEO';
import { COMMERCE_ROLES } from '../../../lib/commerceEcosystem';
import { useScrollToHash } from '../../../hooks/useScrollToHash';
import CommerceCompositionProof from '../../../components/CommerceCompositionProof';
import '../../../styles/commerce-protocol.css';

function CommerceEcosystemGuide(): React.JSX.Element {
  useScrollToHash(120);
  return (
    <div className="doc-page commerce-ecosystem-guide">
      <SEO
        title="Commerce Protocol: Join the Ecosystem"
        path="/protocols/commerce/ecosystem"
        description="Build a paywall, commerce service, event consumer, or integrated platform around OpenIAP. Connect through defined boundaries and prove the role you supply."
      />
      <h1>Join the ecosystem</h1>
      <p>
        Build the part your business does well, and connect it to compatible
        services. The shared contract covers purchase verification, ownership,
        access, and events. Your product, infrastructure, and customer
        relationship remain yours.
      </p>
      <p className="commerce-actions">
        <a className="btn btn-primary" href="#composition-proof">
          See two backends use the same client
        </a>
        <Link
          className="btn btn-secondary"
          to="/protocols/commerce/implementation#build-brief"
        >
          Build your connection with AI
        </Link>
      </p>
      <div className="commerce-role-benefits">
        {COMMERCE_ROLES.map((role) => (
          <article key={role.id}>
            <h2>{role.title}</h2>
            <p>{role.benefit}</p>
            <Link to={role.start}>Explore this role →</Link>
          </article>
        ))}
      </div>
      <p>
        The <a href={COMMERCE_PROTOCOL_LINKS.example}>example repository</a>{' '}
        gives AI working code and checks for each connection. Choose the role
        your business owns, describe the behavior you want, and review the
        running result.
      </p>
      <section>
        <AnchorLink id="composition-proof" level="h2">
          Two backends, the same user experience
        </AnchorLink>
        <CommerceCompositionProof />
      </section>
      <section>
        <AnchorLink id="roles" level="h2">
          Product roles and connection contracts
        </AnchorLink>
        <DataTable
          rows={[...COMMERCE_ROLES]}
          rowKey={(row) => row.id}
          columns={[
            { header: 'Role', cell: (row) => row.title },
            { header: 'Owns', cell: (row) => row.owns },
            { header: 'Connects through', cell: (row) => row.contract },
          ]}
        />
        <p>
          These are business roles, not new protocol profiles. Paywall layouts,
          targeting, product catalogs, attribution, and financial reporting
          remain product-specific APIs. The commerce data contract standardizes
          verification, ownership, access, and lifecycle delivery.
        </p>
      </section>
      <section>
        <AnchorLink id="experience" level="h2">
          Paywall specialist: keep the existing purchase runtime
        </AnchorLink>
        <p>
          Return a product selection to the host app’s purchase callback. The
          app fetches current store products and calls OpenIAP’s purchase API.
          Your service does not need to become the purchase verifier or account
          authority.
        </p>
        <p>
          The <a href="#composition-proof">composition example</a> includes a
          host callback adapter you can read and run. It shows pending,
          canceled, failed, and fulfilled results, and finishes a purchase only
          after the backend confirms fulfillment. Its purchase callback is a
          fixture; connect your SDK’s purchase and update listeners in a real
          app.
        </p>
        <p>
          <Link to="/protocols/commerce/getting-started#purchase-flow">
            Follow a purchase, one step at a time →
          </Link>
        </p>
        <p>
          Define the product IDs and purchase/result callbacks with the app.
          That small host adapter belongs to the paywall integration; Commerce
          Protocol 1.0 does not define a universal paywall UI API. If your
          product uses lifecycle data, connect its backend with the{' '}
          <Link to="/protocols/commerce/getting-started#receive-events">
            ready receiver
          </Link>
          .
        </p>
      </section>
      <section>
        <AnchorLink id="client-boundary" level="h2">
          The client-to-provider connection
        </AnchorLink>
        <p>
          The app sends store evidence to its backend, and the backend calls the
          protocol. <Link to="/protocols/commerce/client">From your app</Link>{' '}
          maps each store's purchase fields to evidence and explains what{' '}
          <code>verifyPurchaseWithProvider</code> is.
        </p>
      </section>
      <section>
        <AnchorLink id="composition" level="h2">
          Compose services without splitting authority
        </AnchorLink>
        <p>
          Choose one authoritative ownership and entitlement service for an
          app/project. A commerce service can delegate store verification
          internally while serving the complete profiles it declares. Separate
          businesses must agree on opaque user IDs, issuer/project scope,
          credentials, supported stores, and the selected protocol/profile
          versions.
        </p>
        <p>
          An event-only consumer implements receiver rules, not the{' '}
          <code>events</code> emitter profile. A provider implements core
          discovery and each advertised profile completely; account lifecycle
          includes erasure. Moving from a specialist to an integrated platform
          changes service ownership and configuration, while the store purchase
          flow and commerce payload meanings stay the same.
        </p>
        <p>
          <Link to="/protocols/commerce/profiles">Profile obligations</Link> ·{' '}
          <Link to="/protocols/commerce/conformance">Conformance runner</Link> ·{' '}
          <Link to="/protocols/commerce/versioning">
            Versioning and provider switching
          </Link>
        </p>
      </section>
      <section>
        <AnchorLink id="extend-together" level="h2">
          Extend the contract together
        </AnchorLink>
        <p>
          Start with the smallest connection your product needs. New store
          names, optional event members, and declared capabilities have defined
          extension points; existing consumers must handle them according to the
          <Link to="/protocols/commerce/versioning"> versioning rules</Link>.
          The composition example adds a partner metadata string and verifies
          that the unchanged receiver preserves it. Adding metadata does not
          give it a shared business meaning automatically.
        </p>
        <p>
          Propose shared behavior with a concrete use case, a runnable example,
          a rejection case, and its compatibility impact. Describe which
          implementers need to change.
        </p>
        <p>
          <a href="https://github.com/hyodotdev/openiap/issues/new/choose">
            Start a public proposal
          </a>{' '}
          ·{' '}
          <Link to="/docs/foundation/governance#commerce-protocol">
            Review and decision process
          </Link>
        </p>
        <p>
          A useful next contribution is a third provider or consumer with its
          own implementation. Keep the reference client and expected outcomes,
          record every configuration or adapter change, and publish the report
          with source revisions and limits. Participation does not require an
          OpenIAP account, central registry, or hosted validation service.
        </p>
      </section>
      <section>
        <AnchorLink id="acceptance" level="h2">
          What a business delivers to an app team
        </AnchorLink>
        <p>
          Ship the host adapter or backend endpoint, supported-store
          configuration, executable checks, and a short connection example. The
          app team chooses the services and expected behavior. Its AI can use
          your setup instructions, adapter, and executable checks to wire the
          connection and demonstrate the flow. Document what the team must
          decide and what a successful result looks like.
        </p>
        <ul>
          <li>
            Experience: product selection → OpenIAP purchase callback; show
            pending, canceled, failed, and fulfilled results.
          </li>
          <li>
            Commerce: published capabilities plus passing checks for every
            claimed profile/binding; store sandbox and account-isolation
            evidence separately.
          </li>
          <li>
            Data: signed event → durable inbox; prove retries, duplicates,
            malformed input, and unknown optional fields.
          </li>
          <li>
            Integrated platform: all the above for the roles it supplies, with
            one accountable owner for each state transition.
          </li>
        </ul>
        <p>
          The local example proves request mapping, a fixture purchase-to-access
          flow, and event ingestion. It does not certify a paywall UI, real
          store adapter, revenue model, or arbitrary platform as compatible.
        </p>
      </section>
    </div>
  );
}
export default CommerceEcosystemGuide;
