import { Link } from 'react-router-dom';
import Callout from '../../../../components/Callout';
import CodeBlock from '../../../../components/CodeBlock';
import SEO from '../../../../components/SEO';

function GodotSetup() {
  return (
    <div className="doc-page">
      <SEO
        title="Godot Setup"
        description="Install and configure godot-iap for in-app purchases in Godot 4.x games."
        path="/docs/setup/framework/godot"
        keywords="godot-iap, Godot IAP, in-app purchase, Godot 4, GDScript"
      />
      <h1>Godot Setup</h1>
      <p>
        <code>godot-iap</code> is a Godot 4.x plugin for in-app purchases
        following the OpenIAP Client Protocol. It uses Swift GDExtension for iOS
        and Kotlin AAR for Android.
      </p>

      <Callout kind="important" title="Before you start">
        Complete the store configuration before integrating with your framework:{' '}
        <a href="/docs/setup/platform/ios">iOS Setup</a> |{' '}
        <a href="/docs/setup/platform/android">Android Setup</a>
      </Callout>

      <p>
        For an independent store on Apple or Android, follow the{' '}
        <a href="/docs/guides/store-providers">community provider guide</a>.
        Link its native package and select its factory in your app; purchase
        APIs keep the platform's existing shape and preserve the provider's
        store id.
      </p>

      <section>
        <h2 id="prerequisites" className="anchor-heading">
          Prerequisites
          <a href="#prerequisites" className="anchor-link">
            #
          </a>
        </h2>
        <ul>
          <li>
            <strong>Godot 4.3</strong> or higher
          </li>
          <li>
            iOS: <strong>Xcode 26+</strong>, the minimum App Store Connect
            accepts for uploads, with <strong>iOS 17+</strong> target
          </li>
          <li>
            Android devices: <strong>API level 24+</strong>
          </li>
          <li>
            Android exports: <strong>AGP 8.6.0+</strong>,{' '}
            <strong>Gradle 8.7+</strong>, <strong>Android SDK 35+</strong>, and{' '}
            <strong>JDK 17</strong>. The stock templates of Godot 4.5 and later
            already meet this. godot-iap 4.7.2 and earlier need AGP 8.9.1+,
            Gradle 8.11.1+ and Android SDK 36+.
          </li>
        </ul>
        <Callout kind="warning" title="iOS 17 is required">
          The release zip includes <code>GodotIap.framework</code> and{' '}
          <code>SwiftGodotRuntime.framework</code> built for iOS 17 because
          SwiftGodot requires that deployment target. Set{' '}
          <code>application/min_ios_version</code> to <code>17.0</code> or
          later. A lower export preset does not back-deploy the frameworks and
          can cause the app to terminate before startup.
        </Callout>
      </section>

      <section>
        <h2 id="installation" className="anchor-heading">
          Installation
          <a href="#installation" className="anchor-link">
            #
          </a>
        </h2>

        <h3 id="download-release" className="anchor-heading">
          Download from Releases (Recommended)
          <a href="#download-release" className="anchor-link">
            #
          </a>
        </h3>
        <ol>
          <li>
            Download the latest <code>godot-iap-&#123;version&#125;.zip</code>{' '}
            from{' '}
            <a
              href="https://github.com/hyodotdev/openiap/releases"
              target="_blank"
              rel="noopener noreferrer"
            >
              GitHub Releases
            </a>
          </li>
          <li>
            Extract and copy <code>addons/godot-iap/</code> to your project's{' '}
            <code>addons/</code> folder
          </li>
          <li>
            Enable the plugin in{' '}
            <strong>Project &gt; Project Settings &gt; Plugins</strong>
          </li>
        </ol>
        <p>The zip includes pre-built binaries for both iOS and Android.</p>

        <h3 id="folder-structure" className="anchor-heading">
          Required Folder Structure
          <a href="#folder-structure" className="anchor-link">
            #
          </a>
        </h3>
        <p>
          Copy the whole <code>addons/godot-iap/</code> folder. Copying only the
          GDScript files leaves Android without its plugin, and the editor then
          reports <code>GodotIap singleton not found</code> at runtime.
        </p>
        <CodeBlock language="text">
          {`your-project/
└── addons/
    └── godot-iap/
        ├── android/                     <- Android plugin, required for Android
        │   ├── GodotIap.gdap            <- Android dependencies the export reads
        │   ├── GodotIap.release.aar
        │   └── GodotIap.debug.aar
        ├── bin/                         <- iOS plugin, required for iOS
        │   ├── godot_iap.gdextension
        │   └── ios/
        │       ├── GodotIap.framework/
        │       └── SwiftGodotRuntime.framework/
        ├── scripts/
        │   └── fix_ios_embed.sh
        ├── godot_iap.gd
        ├── godot_iap_plugin.gd
        ├── types.gd
        ├── plugin.cfg
        ├── LICENSE
        └── THIRD_PARTY_NOTICES.md`}
        </CodeBlock>
        <p>
          A <code>bin/macos/</code> folder appears only in releases built with
          notarized macOS binaries. Everything else above ships in every zip.
        </p>

        <h3 id="build-from-source" className="anchor-heading">
          Build from Source
          <a href="#build-from-source" className="anchor-link">
            #
          </a>
        </h3>
        <p>If you need to build from source:</p>
        <CodeBlock language="bash">
          {`git clone https://github.com/hyodotdev/openiap.git
cd openiap/libraries/godot-iap

# Build for iOS
make ios

# Build for Android
make android

# Copy addons/godot-iap/ to your project`}
        </CodeBlock>
        <p>
          The checked-in macOS runtime frameworks are Apple Silicon (
          <code>arm64</code>) only. Custom source builds can override{' '}
          <code>MACOS_ARCHS</code>; <code>make macos</code> requests{' '}
          <code>arm64 x86_64</code> by default, and generated metadata should
          only include architectures that the framework binaries actually
          contain.
        </p>

        <h3 id="xcode-version" className="anchor-heading">
          Apple Framework Toolchain
          <a href="#xcode-version" className="anchor-link">
            #
          </a>
        </h3>
        <p>
          godot-iap 4.0.1 ships iOS frameworks built with Xcode 27. This enables
          local revocation checks in{' '}
          <Link to="/docs/apis/verify-app-ownership">verify_app_ownership</Link>
          . Source builds using an earlier Xcode return unknown with
          backend-verification-required and signed evidence for your server.
        </p>
        <p>
          <Link to="/docs/features/offer-code-redemption">
            Offer-code redemption
          </Link>{' '}
          returns a verified purchase on iOS 27 or later. Older runtimes use the
          non-result system sheet; earlier Xcode builds also use that path on
          iOS 27. For custom device frameworks, use Xcode 27 and{' '}
          <code>make ios</code>; it builds and installs the matched pair.
        </p>

        <h3 id="macos-gatekeeper" className="anchor-heading">
          macOS: Damaged Framework Warning
          <a href="#macos-gatekeeper" className="anchor-link">
            #
          </a>
        </h3>
        <p>
          The default release zip does not include macOS runtime frameworks, so
          most projects can skip this section. It applies only if you build from
          source with macOS support or use a release or custom zip containing{' '}
          <code>addons/godot-iap/bin/macos</code>. If Godot reports that{' '}
          <code>GodotIap.framework</code> or{' '}
          <code>SwiftGodotRuntime.framework</code> is damaged, clear quarantine
          and repair the ad-hoc signature:
        </p>
        <CodeBlock language="bash">
          {`# Run from your Godot project root after copying addons/godot-iap
xattr -dr com.apple.quarantine addons/godot-iap
codesign --force --deep --sign - --timestamp=none addons/godot-iap/bin/macos/SwiftGodotRuntime.framework
codesign --force --deep --sign - --timestamp=none addons/godot-iap/bin/macos/GodotIap.framework`}
        </CodeBlock>
      </section>

      <section>
        <h2 id="platform-setup" className="anchor-heading">
          Platform Setup
          <a href="#platform-setup" className="anchor-link">
            #
          </a>
        </h2>

        <h3 id="godot-export" className="anchor-heading">
          Godot Export Presets
          <a href="#godot-export" className="anchor-link">
            #
          </a>
        </h3>
        <ol>
          <li>
            <strong>Project &gt; Export &gt; Add &gt; iOS</strong> (or Android)
          </li>
          <li>
            Configure your export settings (Bundle Identifier, Team ID, etc.)
          </li>
        </ol>
        <p>
          There is no GodotIap checkbox to tick in the export Plugins section.
          With the addon enabled in Project Settings, an export plugin adds it
          to Android builds and reads its dependencies from{' '}
          <code>addons/godot-iap/android/GodotIap.gdap</code>; on iOS the
          GDExtension in <code>bin/</code> loads on its own.
        </p>
        <Callout kind="important" title="Android needs the Gradle build">
          Turn on <strong>Use Gradle Build</strong> in the Android export
          preset. The plugin ships as an AAR with remote dependencies, and a
          build without Gradle cannot link them. One-click deploy does not use
          the Gradle build by default, so either enable it there too or export
          an APK and install that.
        </Callout>

        <p>
          Update older wrappers, including Godot 4.3&apos;s stock template, to
          the <a href="#prerequisites">Gradle version your release needs</a>{' '}
          before exporting. With a compatible wrapper, the addon raises AGP and
          compile SDK to its minimums during export, keeping newer versions and
          your target SDK. For newer AGP versions, use the Gradle version
          required by that AGP; the export error names the requirement. Keep
          AndroidX dependencies at their shipped versions.
        </p>

        <h3 id="ios-xcode" className="anchor-heading">
          iOS: Xcode Framework Embedding
          <a href="#ios-xcode" className="anchor-link">
            #
          </a>
        </h3>
        <p>
          The GodotIap export plugin registers the iOS frameworks during export
          so they are added to Xcode's <strong>Embed Frameworks</strong> build
          phase automatically, as long as the addon is enabled in Project
          Settings.
        </p>
        <p>
          If you exported with an older plugin version, or if Xcode still shows
          the frameworks as file references instead of framework bundles, run
          the post-export fixer from your Godot project root:
        </p>
        <CodeBlock language="bash">
          {`IOS_EXPORT_DIR=/path/to/ios-export \\
  ./addons/godot-iap/scripts/fix_ios_embed.sh`}
        </CodeBlock>
        <p>
          The script finds the exported <code>.xcodeproj</code>, embeds:
        </p>
        <ul>
          <li>
            <code>GodotIap.framework</code>
          </li>
          <li>
            <code>SwiftGodotRuntime.framework</code>
          </li>
        </ul>
        <p>
          It also converts framework file references to framework bundles and
          restores any missing framework <code>Info.plist</code> files.
        </p>

        <details>
          <summary>Manual Xcode fallback</summary>
          <ol>
            <li>
              Open the exported <code>.xcodeproj</code> in Xcode
            </li>
            <li>
              Select your target &gt; <strong>General</strong> tab
            </li>
            <li>
              Scroll to{' '}
              <strong>Frameworks, Libraries, and Embedded Content</strong>
            </li>
            <li>
              Click <strong>+</strong> and add:
              <ul>
                <li>
                  <code>GodotIap.framework</code>
                </li>
                <li>
                  <code>SwiftGodotRuntime.framework</code>
                </li>
              </ul>
            </li>
            <li>
              Set both to <strong>"Embed &amp; Sign"</strong>
            </li>
          </ol>
          <p>The frameworks are located at:</p>
          <CodeBlock language="text">
            {`[exported_project]/addons/godot-iap/bin/ios/GodotIap.framework
[exported_project]/addons/godot-iap/bin/ios/SwiftGodotRuntime.framework`}
          </CodeBlock>
          <p>Then confirm the runpath:</p>
          <ol>
            <li>
              Go to the <strong>Build Settings</strong> tab
            </li>
            <li>
              Search for <strong>"Runpath Search Paths"</strong> (
              <code>LD_RUNPATH_SEARCH_PATHS</code>)
            </li>
            <li>
              Add <code>@executable_path/Frameworks</code> if not already
              present
            </li>
          </ol>
        </details>

        <Callout kind="warning">
          If the frameworks are not embedded, the app will crash on launch with:{' '}
          <code>Library not loaded: @rpath/GodotIap.framework/GodotIap</code>.
          If the runpath is missing, it can crash with:{' '}
          <code>
            Library not loaded:
            @rpath/SwiftGodotRuntime.framework/SwiftGodotRuntime
          </code>
          .
        </Callout>

        <h3 id="ios-infoplist" className="anchor-heading">
          iOS: Missing Info.plist Fallback
          <a href="#ios-infoplist" className="anchor-link">
            #
          </a>
        </h3>
        <p>
          Due to a{' '}
          <a
            href="https://github.com/godotengine/godot/issues/109075"
            target="_blank"
            rel="noopener noreferrer"
          >
            Godot export bug
          </a>
          , some exports may omit <code>Info.plist</code> files inside embedded
          frameworks. The <code>fix_ios_embed.sh</code> script above copies the
          missing files automatically.
        </p>
        <p>If you still need an Xcode build phase fallback:</p>
        <ol>
          <li>
            Select your target &gt; <strong>Build Phases</strong> tab
          </li>
          <li>
            Click <strong>+</strong> &gt; <strong>New Run Script Phase</strong>
          </li>
          <li>Name it "Copy Framework Info.plist"</li>
          <li>Paste the following script:</li>
        </ol>
        <CodeBlock language="bash">
          {`# Copy missing Info.plist files for GodotIap frameworks
ADDONS_DIR="\${PROJECT_DIR}"
FRAMEWORKS_DIR="\${BUILT_PRODUCTS_DIR}/\${FRAMEWORKS_FOLDER_PATH}"

if [ -f "\${ADDONS_DIR}/addons/godot-iap/bin/ios/GodotIap.framework/Info.plist" ]; then
    cp "\${ADDONS_DIR}/addons/godot-iap/bin/ios/GodotIap.framework/Info.plist" \\
       "\${FRAMEWORKS_DIR}/GodotIap.framework/" 2>/dev/null || true
fi

if [ -f "\${ADDONS_DIR}/addons/godot-iap/bin/ios/SwiftGodotRuntime.framework/Info.plist" ]; then
    cp "\${ADDONS_DIR}/addons/godot-iap/bin/ios/SwiftGodotRuntime.framework/Info.plist" \\
       "\${FRAMEWORKS_DIR}/SwiftGodotRuntime.framework/" 2>/dev/null || true
fi`}
        </CodeBlock>
        <ol start={5}>
          <li>
            Drag this script phase <strong>before</strong> the "Embed
            Frameworks" phase
          </li>
        </ol>
        <p>
          Prefer the post-export fixer when possible; the build phase is only a
          fallback for projects that cannot run the script after export.
        </p>
      </section>

      <section>
        <h2 id="scene-setup" className="anchor-heading">
          Scene Setup
          <a href="#scene-setup" className="anchor-link">
            #
          </a>
        </h2>
        <p>
          The recommended way to use GodotIap is to add{' '}
          <code>GodotIapWrapper</code> as a child node:
        </p>
        <p>
          Enabling the plugin already adds the <code>GodotIapPlugin</code>{' '}
          autoload. Connect purchase signals on one wrapper only (that autoload
          or your own node), because each wrapper re-emits every store event.
        </p>
        <ol>
          <li>
            Open your main scene (or create an autoload scene for IAP
            management)
          </li>
          <li>
            Add a new node: <strong>Add Child Node &gt; Node</strong>
          </li>
          <li>
            Attach the GodotIapWrapper script:{' '}
            <strong>Load &gt; addons/godot-iap/godot_iap.gd</strong>
          </li>
          <li>
            Name it <code>GodotIapWrapper</code>
          </li>
          <li>
            Reference it in your script using{' '}
            <code>@onready var iap = $GodotIapWrapper</code>
          </li>
        </ol>
        <p>Or create the wrapper node programmatically:</p>
        <CodeBlock language="gdscript">
          {`extends Node

const Types = preload("res://addons/godot-iap/types.gd")

var iap

func _ready():
    # Create wrapper node dynamically
    var wrapper = preload("res://addons/godot-iap/godot_iap.gd").new()
    wrapper.name = "GodotIapWrapper"
    add_child(wrapper)
    iap = wrapper

    # Now use iap as normal
    iap.connected.connect(_on_connected)
    iap.init_connection()`}
        </CodeBlock>
      </section>

      <section>
        <h2 id="verify" className="anchor-heading">
          Verify Installation
          <a href="#verify" className="anchor-link">
            #
          </a>
        </h2>
        <p>
          With the <code>GodotIapWrapper</code> node from Scene Setup in place,
          attach this script to confirm the plugin loads and the store connects:
        </p>
        <CodeBlock language="gdscript">
          {`extends Node

const Types = preload("res://addons/godot-iap/types.gd")

@onready var iap = $GodotIapWrapper

func _ready():
    print("Godot IAP is available!")

    # Connect signals
    iap.connected.connect(_on_connected)
    iap.purchase_updated.connect(_on_purchase_updated)
    iap.purchase_error.connect(_on_purchase_error)

    # Initialize connection
    var success = await iap.init_connection()
    print("Init result: ", success)

func _on_connected():
    print("Store connected!")

func _on_purchase_updated(purchase: Dictionary):
    print("Purchase: %s" % purchase.get("productId", ""))

func _on_purchase_error(error: Dictionary):
    print("Error: ", error)`}
        </CodeBlock>
        <Callout kind="note">
          The native plugin is only available on iOS and Android in the default
          release zip. In the editor and on desktop platforms, store calls
          return fallback values or no-op results so you can test your
          integration flow without opening a real store connection.
        </Callout>
      </section>

      <section>
        <h2 id="usage" className="anchor-heading">
          Usage
          <a href="#usage" className="anchor-link">
            #
          </a>
        </h2>
        <p>
          The typical flow is{' '}
          <a href="/docs/apis/init-connection">
            <code>init_connection</code>
          </a>{' '}
          → connect the{' '}
          <a href="/docs/events/purchase-updated-listener">
            <code>purchase_updated</code>
          </a>{' '}
          and{' '}
          <a href="/docs/events/purchase-error-listener">
            <code>purchase_error</code>
          </a>{' '}
          signals →{' '}
          <a href="/docs/apis/fetch-products">
            <code>fetch_products</code>
          </a>{' '}
          →{' '}
          <a href="/docs/apis/request-purchase">
            <code>request_purchase</code>
          </a>{' '}
          →{' '}
          <a href="/docs/apis/finish-transaction">
            <code>finish_transaction</code>
          </a>
          . See the <a href="/docs/features/purchase">Purchase Guide</a> for the
          complete flow.
        </p>
        <p>
          The examples below use the <code>iap</code> reference created in Scene
          Setup (<code>@onready var iap = $GodotIapWrapper</code>).
        </p>

        <p>
          GDScript uses <code>snake_case</code> for all function names (
          <code>init_connection</code>, <code>fetch_products</code>,{' '}
          <code>request_purchase</code>). Return types use <code>Array</code>{' '}
          for lists and <code>Variant</code> for platform-specific single
          results.
        </p>

        <h3 id="signals" className="anchor-heading">
          Signal-Based Architecture
          <a href="#signals" className="anchor-link">
            #
          </a>
        </h3>
        <p>
          Godot IAP uses <strong>signals</strong> for purchase events, following
          Godot's native event pattern:
        </p>
        <CodeBlock language="gdscript">
          {`const Types = preload("res://addons/godot-iap/types.gd")

func _ready():
    # Connect signals
    iap.purchase_received.connect(_on_purchase_received)
    iap.purchase_error.connect(_on_purchase_error)

    # Initialize
    if not await iap.init_connection():
        push_error("Store connection failed")
        return

func _on_purchase_received(purchase):
    # Validate receipt with your backend or IAPKit, then:
    # (second argument: true only for consumable products)
    await iap.finish_transaction(purchase, false)
    print("Purchased: ", purchase.product_id)

func _on_purchase_error(error):
    print("Error: ", error.code, " - ", error.message)`}
        </CodeBlock>
        <p>
          Each call here has a full reference — see the{' '}
          <a href="/docs/events/purchase-updated-listener">
            <code>purchase_updated</code>
          </a>{' '}
          and{' '}
          <a href="/docs/events/purchase-error-listener">
            <code>purchase_error</code>
          </a>{' '}
          signals,{' '}
          <a href="/docs/apis/init-connection">
            <code>init_connection</code>
          </a>
          , and{' '}
          <a href="/docs/apis/finish-transaction">
            <code>finish_transaction</code>
          </a>{' '}
          for parameters and per-store behavior, and{' '}
          <a href="/docs/errors">Error Codes</a> for the <code>error.code</code>{' '}
          values.
        </p>

        <Callout kind="warning" title="Critical">
          Always call <code>finish_transaction</code> after verifying a
          purchase. On Android, unfinished purchases are automatically refunded
          after 3 days.
        </Callout>

        <h3 id="fetch-products" className="anchor-heading">
          Fetching Products
          <a href="#fetch-products" className="anchor-link">
            #
          </a>
        </h3>
        <p>
          Query store metadata with a{' '}
          <a href="/docs/types/product-request">
            <code>ProductRequest</code>
          </a>
          ; results are platform-typed (<code>ProductAndroid</code> on Android,{' '}
          <code>ProductIOS</code> on iOS):
        </p>
        <CodeBlock language="gdscript">
          {`func _load_products():
    var request = Types.ProductRequest.new()
    request.skus.assign(["premium", "coins_100"])
    request.type = Types.ProductQueryType.IN_APP

    var products: Array = await iap.fetch_products(request)
    for product in products:
        # On Android: Types.ProductAndroid
        # On iOS: Types.ProductIOS
        print(product.id, " - ", product.display_price)`}
        </CodeBlock>
        <p>
          See{' '}
          <a href="/docs/apis/fetch-products">
            <code>fetch_products</code>
          </a>{' '}
          for parameters and per-store behavior.
        </p>

        <h3 id="purchase" className="anchor-heading">
          Making a Purchase
          <a href="#purchase" className="anchor-link">
            #
          </a>
        </h3>
        <p>
          Configure both platforms in a single request — the plugin picks the
          branch matching the store the game is running on, so one purchase call
          works everywhere:
        </p>
        <CodeBlock language="gdscript">
          {`func _purchase(sku: String):
    var platforms = Types.RequestPurchasePropsByPlatforms.new()
    platforms.apple = Types.RequestPurchaseIosProps.new()
    platforms.apple.sku = sku
    platforms.google = Types.RequestPurchaseAndroidProps.new()
    var skus: Array[String] = [sku]
    platforms.google.skus = skus
    var props = Types.RequestPurchaseProps.in_app(platforms)
    # Returns Variant (PurchaseAndroid or PurchaseIOS, or null)
    var purchase = await iap.request_purchase(props)`}
        </CodeBlock>
        <p>
          See{' '}
          <a href="/docs/apis/request-purchase">
            <code>request_purchase</code>
          </a>{' '}
          for parameters and per-store behavior.
        </p>
      </section>

      <section>
        <h2 id="troubleshooting" className="anchor-heading">
          Troubleshooting
          <a href="#troubleshooting" className="anchor-link">
            #
          </a>
        </h2>
        <h3 id="products-not-found" className="anchor-heading">
          Products not found
          <a href="#products-not-found" className="anchor-link">
            #
          </a>
        </h3>
        <p>
          The App Store and Google Play do not treat this as an error. On iOS
          the product is missing from the list, so the screen may stay blank. On
          Google Play it comes back with an empty title and price, and{' '}
          <code>product_status_android</code> can say why. Amazon and Horizon
          are covered in{' '}
          <a href="/docs/apis/fetch-products">
            <code>fetchProducts</code>
          </a>
          . If the fetch itself fails, the list is empty too, and{' '}
          <code>products_fetched</code> arrives with <code>success</code> set to{' '}
          <code>false</code>. To fix it:
        </p>
        <ul>
          <li>
            Ensure all agreements are signed in App Store Connect / Google Play
            Console
          </li>
          <li>
            Verify banking, legal, and tax information is complete and approved
          </li>
          <li>Check that bundle ID / package name matches exactly</li>
          <li>
            Products must be in "Ready to Submit" status (Apple) or "Active"
            (Google)
          </li>
          <li>Wait 15-30 minutes after creating products before testing</li>
        </ul>

        <h3 id="singleton-not-found" className="anchor-heading">
          GodotIap singleton not found (Android)
          <a href="#singleton-not-found" className="anchor-link">
            #
          </a>
        </h3>
        <p>
          The GDScript loaded but the Android plugin did not. Check{' '}
          <code>addons/godot-iap/android/</code> for the <code>.gdap</code> file
          and both AARs, confirm the addon is enabled in Project Settings, and
          confirm the build used Gradle. Re-extract the release zip over{' '}
          <code>addons/godot-iap/</code> when a file is missing — see{' '}
          <a href="#folder-structure">Required Folder Structure</a>.
        </p>

        <h3 id="types-name-clash" className="anchor-heading">
          types.gd fails to parse
          <a href="#types-name-clash" className="anchor-link">
            #
          </a>
        </h3>
        <p>
          Godot stops loading <code>addons/godot-iap/types.gd</code> when an
          autoload or <code>class_name</code> in your project reuses one of its
          names:
        </p>
        <ul>
          <li>
            An enum name, such as <code>IapStore</code>, gives{' '}
            <code>
              Cannot assign a value of type types.gd.IapStore to variable
              &quot;store&quot;
            </code>{' '}
            in godot-iap 3.6.1 and earlier. Update godot-iap; later releases
            load beside it.
          </li>
          <li>
            A class name, such as <code>PurchaseAndroid</code>, gives{' '}
            <code>
              Class &quot;PurchaseAndroid&quot; hides an autoload singleton
            </code>{' '}
            or <code>hides a global script class</code> in every version. Rename
            your script, for example to <code>Shop</code>.
          </li>
        </ul>
        <p>
          Editing <code>types.gd</code> does not survive an update.
        </p>

        <h3 id="missing-export-checkbox" className="anchor-heading">
          No GodotIap checkbox in the export Plugins list
          <a href="#missing-export-checkbox" className="anchor-link">
            #
          </a>
        </h3>
        <p>
          That is expected; the addon needs no checkbox (see{' '}
          <a href="#godot-export">Godot Export Presets</a>). If Android still
          reports <code>GodotIap singleton not found</code>, see{' '}
          <a href="#singleton-not-found">GodotIap singleton not found</a>. A
          GodotIap checkbox that does appear comes from a copy placed under{' '}
          <code>res://android/plugins/</code>; remove it and keep only{' '}
          <code>addons/godot-iap/</code>.
        </p>

        <h3 id="iapkit-cfg-release-export" className="anchor-heading">
          IAPKit key missing from a release build
          <a href="#iapkit-cfg-release-export" className="anchor-link">
            #
          </a>
        </h3>
        <p>
          godot-iap 3.6.0 and 3.6.1 leave <code>res://iapkit.cfg</code> out of
          every release export and log{' '}
          <code>
            Release export: leaving res://iapkit.cfg out of the bundle
          </code>
          . If your game ships its publishable key in that file, update
          godot-iap; later releases export it again. On 3.6.0 or 3.6.1, move the
          key to another file, such as <code>res://iapkit_publishable.cfg</code>
          , add that file to the preset's non-resource filter (Export ›
          Resources › Filters to export non-resource files), and read it from
          there. The export bundles that file, so keep only a publishable{' '}
          <code>pk_</code> key in it.
        </p>

        <h3 id="android-gradle-failure" className="anchor-heading">
          Android Gradle build fails resolving dependencies
          <a href="#android-gradle-failure" className="anchor-link">
            #
          </a>
        </h3>
        <p>
          The <code>.gdap</code> file declares remote dependencies, so the
          Gradle build resolves them over the network. Read the coordinate the
          build failed on before assuming the plugin is at fault. The OpenIAP
          Android library pulls <code>androidx</code> artifacts, which are
          served by Google's Maven repository rather than Maven Central, so a
          generated Gradle configuration that lists only Maven Central cannot
          resolve them. For an AGP or compile SDK mismatch, follow the{' '}
          <a href="#prerequisites">prerequisites</a> and update your Android
          build template.
        </p>

        <h3 id="ios-launch-crash" className="anchor-heading">
          App crashes on launch (iOS)
          <a href="#ios-launch-crash" className="anchor-link">
            #
          </a>
        </h3>
        <p>
          A crash with{' '}
          <code>Library not loaded: @rpath/GodotIap.framework/GodotIap</code>{' '}
          means the frameworks were not embedded — see{' '}
          <a href="#ios-xcode">iOS: Xcode Framework Embedding</a> and run{' '}
          <code>fix_ios_embed.sh</code>.
        </p>

        <h3 id="other-swiftgodot-plugin" className="anchor-heading">
          iOS build or launch fails beside another SwiftGodot plugin
          <a href="#other-swiftgodot-plugin" className="anchor-link">
            #
          </a>
        </h3>
        <p>
          godot-iap and other SwiftGodot-based plugins, such as
          GodotApplePlugins, each embed a runtime that installs as{' '}
          <code>SwiftGodotRuntime.framework</code>, and an app loads only one.
        </p>
        <ul>
          <li>
            Xcode stops with{' '}
            <code>
              Multiple commands produce ... SwiftGodotRuntime.framework
            </code>
            : run <code>fix_ios_embed.sh</code> from godot-iap 3.5.2 or later on
            the exported project. It keeps the other plugin&apos;s runtime and
            drops its own.
          </li>
          <li>
            The app aborts at launch with <code>Symbol not found</code>: the
            runtime that stayed was built against a different SwiftGodot than
            one of the plugins needs. godot-iap builds against SwiftGodot
            v0.79.0; use a build of the other plugin made against the same
            release.
          </li>
        </ul>
        <p>
          From 3.5.2, each run prints one <code>Runtime embed check</code> line:
        </p>
        <ul>
          <li>
            <code>no conflict among the embeds we could read</code> - one
            runtime; the line lists what it saw.
          </li>
          <li>
            <code>
              Another addon already embeds ...; using ... instead of our copy
            </code>{' '}
            - two runtimes, and godot-iap&apos;s copy was dropped.
          </li>
          <li>
            <code>could not read ...</code> - an <code>.xcframework</code> it
            could not inspect; if Xcode lists the same framework twice under
            Embed Frameworks, delete one copy.
          </li>
        </ul>
        <p>
          No line means the script stopped earlier; read the error it printed.
          An export outside your Godot project needs <code>IOS_EXPORT_DIR</code>
          , as in <a href="#ios-xcode">iOS: Xcode Framework Embedding</a>.
        </p>

        <h3 id="gdextension-non-apple-editor" className="anchor-heading">
          GDExtension errors in the desktop editor
          <a href="#gdextension-non-apple-editor" className="anchor-link">
            #
          </a>
        </h3>
        <p>
          The current release zip ships an iOS-only GDExtension, so on Godot
          4.8-dev3 and older the editor on every desktop — Windows, Linux, and
          macOS alike — logs{' '}
          <code>
            No GDExtension library found for current OS and architecture
          </code>{' '}
          each time the project is scanned. The messages stop nothing: Android
          loads the AAR plugin from <code>addons/godot-iap/android/</code>, and
          iOS exports still embed and load the frameworks.
        </p>
        <p>
          The zip's <code>.gdextension</code> declares{' '}
          <code>include_tags = [&quot;ios&quot;]</code> so Godot can skip it
          silently. Engine support for that filter (
          <a
            href="https://github.com/godotengine/godot/pull/121575"
            target="_blank"
            rel="noopener noreferrer"
          >
            godotengine/godot#121575
          </a>
          ) first shipped in 4.8-dev4; on 4.8-dev3 and older — including 4.3
          through 4.7 — the messages cannot be suppressed (
          <a
            href="https://github.com/godotengine/godot/issues/105615"
            target="_blank"
            rel="noopener noreferrer"
          >
            godotengine/godot#105615
          </a>
          ). To silence them while you are not exporting for iOS, rename the
          file:
        </p>
        <CodeBlock language="bash">
          {`mv addons/godot-iap/bin/godot_iap.gdextension \\
   addons/godot-iap/bin/godot_iap.gdextension.disabled`}
        </CodeBlock>
        <p>
          Restore the name before an iOS export, on any machine: Godot discovers
          and loads the native extension through that file. Skip the rename if
          your copy carries <code>bin/macos</code> — a source build, or the
          3.3.2 and 3.3.3 zips — since a macOS editor loads that library.
        </p>
      </section>

      <section>
        <h2 id="next-steps" className="anchor-heading">
          Next Steps
          <a href="#next-steps" className="anchor-link">
            #
          </a>
        </h2>
        <ul>
          <li>
            <a href="/docs/features/purchase">Purchase Guide</a> — Complete
            purchase flow with validation and receipt verification
          </li>
          <li>
            <a href="/docs/features/subscription">Subscription Guide</a> —
            Subscription offers, renewal, and management
          </li>
          <li>
            <a href="/docs/errors">Error Codes</a> — Full error reference and
            handling strategies
          </li>
          <li>
            <a href="/docs/apis">API Reference</a> — All available APIs with
            multi-language examples
          </li>
          <li>
            <a href="/docs/setup/store">Store Setup</a> — ship to{' '}
            <a href="/docs/setup/store/horizon">Horizon OS</a> (Meta Quest) or{' '}
            <a href="/docs/setup/store/amazon">Fire OS</a> (Amazon) with the{' '}
            <code>openiap/android_store</code> export option;{' '}
            <code>get_store()</code> reports the store an export linked
          </li>
          <li>
            <a
              href="https://github.com/hyodotdev/openiap/tree/main/libraries/godot-iap"
              target="_blank"
              rel="noopener noreferrer"
            >
              GitHub Source
            </a>
          </li>
        </ul>
      </section>
    </div>
  );
}

export default GodotSetup;
