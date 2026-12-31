import { Link } from 'react-router-dom';
import AnchorLink from '../../../../components/AnchorLink';
import Callout from '../../../../components/Callout';
import CodeBlock from '../../../../components/CodeBlock';
import SEO from '../../../../components/SEO';
import { useScrollToHash } from '../../../../hooks/useScrollToHash';
import { OPENIAP_VERSIONS } from '../../../../lib/versioning';

function StoreSetup() {
  useScrollToHash();

  return (
    <div className="doc-page">
      <SEO
        title="Store Setup"
        description="Configure OpenIAP store targets for Horizon OS, Amazon Fire OS and Vega OS, and Onside across supported framework libraries."
        path="/docs/setup/store"
        keywords="OpenIAP store setup, Horizon OS, Fire OS, Vega OS, Onside, expo-iap, react-native-iap"
      />
      <h1>Store Setup</h1>
      <p>
        Store Setup is only for an app that sells through a store other than its
        platform’s default. The App Store on iOS and Google Play on Android need
        nothing from this section:{' '}
        <Link to="/docs/setup/platform">Platform Setup</Link> covers each
        platform’s default store, so an app that sells only there skips these
        guides.
      </p>
      <p>
        The stores here take the place of the default one on a platform. Fire OS
        and Horizon OS are built on Android, but a Fire device sells through the
        Amazon Appstore and a Meta Quest through the Meta Horizon Store, not
        Google Play. Onside is an alternative marketplace on iOS, beside the App
        Store. The Amazon guide also covers Vega OS, which is not Android.
      </p>
      <p>
        Finish your <Link to="/docs/setup/framework">framework setup</Link>{' '}
        first, then add the store target your release artifact needs. The
        purchase APIs stay identical on every store; only build-time and runtime
        store selection differ. Each store guide lists the exact values you
        need, where to get them, and where each framework reads them.
      </p>

      <section>
        <AnchorLink id="selection" level="h2">
          How the Store Is Selected
        </AnchorLink>
        <p>
          Keep every store credential in the project — the Horizon app id and
          the Amazon <code>AppstoreAuthenticationKey.pem</code> are inert on the
          other stores — and let the build pick the store. The Gradle wrappers
          (React Native, Expo, Crosstive, and Flutter) apply the whole rule,
          first match wins, and so does the OpenIAP Gradle plugin in native
          Android and KMP apps. A Godot export applies it with the{' '}
          <code>openiap/android_store</code> export option as the explicit step
          and no Variant step, and a MAUI build the same way with the{' '}
          <code>OpenIapStore</code> MSBuild property:
        </p>
        <ol>
          <li>
            <strong>Explicit</strong> — <code>openiapStore</code> as a Gradle
            property: <code>-PopeniapStore=horizon</code>,{' '}
            <code>ORG_GRADLE_PROJECT_openiapStore=horizon</code> in an EAS
            profile, or <code>gradle.properties</code>. Pin <code>play</code>,{' '}
            <code>horizon</code>, <code>amazon</code>, or a community id paired
            with <code>openiapProvider</code>; see the{' '}
            <Link to="/docs/guides/store-providers">Store provider guide</Link>{' '}
            for community selection. <code>fireOsEnabled=true</code> declares a
            Fire OS build as <code>openiapStore=amazon</code> does.{' '}
            <code>auto</code> means no pin. The legacy{' '}
            <code>horizonEnabled</code> still pins with a deprecation warning
            and is removed in openiap-google 6.0 (react-native-iap 18.0,
            expo-iap 7.0, and flutter_inapp_purchase 12.0). Only{' '}
            <code>flutter_inapp_purchase</code> accepts{' '}
            <code>openiapStore=none</code> (or the legacy{' '}
            <code>openiapPlatform=none</code>) to build without a store SDK.
          </li>
          <li>
            <strong>Variant</strong> — the requested task names a store flavor:{' '}
            <code>assembleHorizonRelease</code>, <code>installAmazonDebug</code>
            , or <code>flutter build apk --flavor amazon</code> in a Flutter app
            that declares those flavors. Only a spelled-out task name is read:
            once the task graph is ready, an abbreviation such as{' '}
            <code>aHR</code>, a lower-cased name or a prefix that builds another
            store stops the build instead of shipping the wrong SDK. Name one
            store per invocation, and name it <code>play</code>,{' '}
            <code>horizon</code> or <code>amazon</code> — the aliases work in{' '}
            <code>openiapStore</code>, not in a flavor name. An anchor task such
            as <code>assembleDebug</code> or <code>bundleRelease</code> is not a
            second store, and it does not give each flavor its own: the build
            links the one store this rule chose into every flavor the anchor
            produces. To ship a different store per flavor, name one flavor — or
            one pin — per invocation.
          </li>
          <li>
            <strong>Device</strong> — debug builds only (a Godot debug export, a
            MAUI Debug build): the adb device <code>ANDROID_SERIAL</code> names
            (for MAUI, the IDE&apos;s <code>AdbTarget</code> first), or the
            single attached one, is a Quest or a Fire device. Release builds
            never look at a device, and several attached devices select nothing
            unless <code>ANDROID_SERIAL</code> picks one. The device pickers in{' '}
            <code>flutter run -d</code>, <code>expo run:android --device</code>,
            and <code>react-native run-android --deviceId</code> are not passed
            to Gradle, so export <code>ANDROID_SERIAL</code> yourself when
            several devices are attached.
          </li>
          <li>
            <strong>Play</strong> otherwise.
          </li>
        </ol>
        <p>
          The decision is logged once per build as{' '}
          <code>openiap: store=horizon (source=device; ...)</code>, at
          Gradle&apos;s quiet level, so <code>-q</code> runs show it too. A
          store pin against a different task flavor, two flavors in one
          invocation, and a pin against a store flag or{' '}
          <code>openiapPlatform=none</code> each fail the build, so a pinned
          release train cannot quietly ship the wrong billing SDK. The device is
          a fallback rather than a competing signal: a pin or a flavor simply
          outranks it. The device step also works with the configuration cache:
          plugging in a different device reconfigures the build. The aliases{' '}
          <code>google</code>/<code>gplay</code>/<code>googleplay</code>/
          <code>google-play</code>/<code>gms</code>, <code>meta</code>/
          <code>quest</code>, and <code>fire</code>/<code>fireos</code>/
          <code>fire-os</code> normalize to the three store ids.
        </p>
        <Callout
          kind="warning"
          title="MAUI only: shared store libraries in every build"
        >
          Every framework links one store&apos;s SDK per build. A MAUI build
          additionally carries the NuGet libraries any store needs, because
          NuGet fixes a package&apos;s dependencies before the build knows the
          store: Play Services and DataTransport (about 3.1 MB, with their
          manifest entries) and kotlinx-serialization-json (up to 0.9 MB). See{' '}
          <Link to="/docs/setup/framework/maui#android-store">MAUI Setup</Link>.
        </Callout>
        <p>
          Native Android and KMP apps get the rule from the OpenIAP Gradle
          plugin, applied once in <code>settings.gradle.kts</code> with{' '}
          <code>mavenCentral()</code> in the <code>pluginManagement</code>{' '}
          repositories. Depend on <code>openiap-google</code> with a version of
          its own, not one only a BOM or constraint supplies; the plugin links
          the chosen store&apos;s build in its place, and a store artifact
          declared directly must name the same store or the build stops. A
          module that declares its own <code>platform</code> flavors keeps them:
          kmp-iap matches each flavor, and one <code>openiap-google</code>{' '}
          dependency links each flavor&apos;s store.
        </p>
        <CodeBlock language="kotlin">{`// settings.gradle.kts — keep mavenCentral() in pluginManagement.repositories
plugins {
    id("io.github.hyochan.openiap") version "${OPENIAP_VERSIONS.google}"
}`}</CodeBlock>
      </section>
      <section>
        <AnchorLink id="targets" level="h2">
          Store Targets
        </AnchorLink>
        <table className="doc-table">
          <thead>
            <tr>
              <th>Target</th>
              <th>How it is selected</th>
              <th>Setup guide</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Horizon OS</td>
              <td>
                Resolved at build time: an <code>openiapStore=horizon</code>{' '}
                pin, a <code>horizon</code> flavor, or a connected Quest on a
                debug build.
              </td>
              <td>
                <Link to="/docs/setup/store/horizon">Horizon OS Setup</Link>
              </td>
            </tr>
            <tr>
              <td>Amazon Fire OS</td>
              <td>
                Resolved at build time: an <code>openiapStore=amazon</code> pin,
                an <code>amazon</code> flavor, or a connected Fire device on a
                debug build.
              </td>
              <td>
                <Link to="/docs/setup/store/amazon#fire-os">
                  Amazon Store Setup — Fire OS
                </Link>
              </td>
            </tr>
            <tr>
              <td>Amazon Vega OS</td>
              <td>
                Vega devices run apps on Amazon's Kepler JavaScript runtime
                instead of Android; <code>react-native-iap</code>,{' '}
                <code>expo-iap</code> and <code>crosstive-iap</code> switch to
                their Kepler adapter.
              </td>
              <td>
                <Link to="/docs/setup/store/amazon#vega-os">
                  Amazon Store Setup — Vega OS
                </Link>
              </td>
            </tr>
            <tr>
              <td>Onside</td>
              <td>
                iOS alternative marketplace; <code>expo-iap</code> selects the
                Onside runtime automatically (Expo only).
              </td>
              <td>
                <Link to="/docs/setup/store/onside">Onside Setup</Link>
              </td>
            </tr>
            <tr>
              <td>Microsoft Store (experimental)</td>
              <td>
                A Windows app installed from the Store. No framework SDK serves
                it yet: the app calls the <code>openiap-win</code> Rust crate.
              </td>
              <td>
                <Link to="/docs/setup/platform/windows">Windows Setup</Link>
              </td>
            </tr>
            <tr>
              <td>Stripe or Paddle (experimental)</td>
              <td>
                Hosted checkout in a browser, a Linux app, or a Windows app you
                distribute yourself. No framework SDK serves it yet: the app
                uses <code>@hyodotdev/openiap-web</code>.
              </td>
              <td>
                <Link to="/docs/setup/platform/web">Web and Linux Setup</Link>
              </td>
            </tr>
          </tbody>
        </table>
        <p>
          The first four rows are the stores this section sets up. The Microsoft
          Store, Stripe, and Paddle are what the <code>windows</code> and{' '}
          <code>web</code> platforms sell through by default, so their platform
          guides cover them and no <code>openiapStore</code> value selects them.
        </p>
      </section>

      <section>
        <AnchorLink id="framework-model" level="h2">
          Framework Model
        </AnchorLink>
        <p>
          Every store guide shows two setup paths, so know which one your
          project uses. Expo projects declare store values in the Expo config,
          and a config plugin writes the native files during{' '}
          <code>expo prebuild</code>. Crosstive projects set the Horizon app id
          in <code>crosstive.json</code>. Bare React Native, Flutter, KMP, MAUI,
          Godot, and native Android projects edit their native build files
          directly.
        </p>
        <ul>
          <li>
            Fire OS and Vega OS are separate release artifacts even though both
            use Amazon receipt verification — do not reuse one build for the
            other.
          </li>
          <li>
            Onside is currently <code>expo-iap</code> only; other frameworks
            have no Onside build option.
          </li>
        </ul>
      </section>
    </div>
  );
}

export default StoreSetup;
