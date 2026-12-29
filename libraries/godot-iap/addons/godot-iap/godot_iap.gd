extends Node
class_name GodotIapWrapper

## GodotIap - Cross-platform in-app purchase plugin for Godot
##
## Provides unified API for:
## - Google Play Billing (Android)
## - App Store / StoreKit 2 (iOS and macOS)
##
## @see https://openiap.dev/docs/apis

# Types from OpenIAP spec
const Types = preload("types.gd")
const AndroidStore = preload("android_store.gd")
const PurchaseFlow = preload("purchase_flow.gd")
const _PurchaseConfirmers = preload("purchase_confirmers.gd")

const APPLE_PLATFORMS := ["iOS", "macOS"]
# PURCHASE_REQUEST_CLOCK_SKEW_MS in specs/client/src/purchase-flow.ts: a game may run the device clock ahead.
const PURCHASE_REQUEST_CLOCK_SKEW_MS := 600000
const APPLE_ASYNC_RESULT_CACHE_LIMIT := 64
const APPLE_ASYNC_TERMINAL_CACHE_LIMIT := 128


class RestoreResult extends Types.VoidResult:
	var code: String = ""
	var error: String = ""

	func to_dict() -> Dictionary:
		var result := super.to_dict()
		if not success:
			result["code"] = code
			result["error"] = error
		return result


class AppleAsyncWaiter:
	extends RefCounted
	signal completed(payload: Dictionary)
	var is_completed := false
	var _timeout_timer = null
	var _timeout_callback := Callable()

	func arm_timeout(timer, callback: Callable) -> void:
		_timeout_timer = timer
		_timeout_callback = callback
		timer.timeout.connect(callback, CONNECT_ONE_SHOT)

	func complete(payload: Dictionary) -> void:
		if is_completed:
			return
		is_completed = true
		if _timeout_timer != null \
			and _timeout_timer.timeout.is_connected(_timeout_callback):
			_timeout_timer.timeout.disconnect(_timeout_callback)
		_timeout_timer = null
		_timeout_callback = Callable()
		completed.emit(payload)


# Whatever listens, the next account's flow must not inherit requests.
class _SdkPurchaseFlow:
	extends PurchaseFlow
	var _on_dispose: Callable

	func _init(options: Dictionary, on_dispose: Callable) -> void:
		super(options)
		_on_dispose = on_dispose

	func dispose() -> void:
		# A second dispose must not clear the next account's requests.
		if _disposed:
			return
		super()
		_on_dispose.call()

# ==========================================
# Signals (OpenIAP Events)
# ==========================================
signal purchase_updated(purchase: Dictionary)
## [signal purchase_updated] as a typed purchase: [Types.PurchaseAndroid] on
## Android, [Types.PurchaseIOS] on Apple platforms.
signal purchase_received(purchase: Variant)
signal purchase_error(error: Dictionary)
signal products_fetched(result: Dictionary)
signal connected()
signal disconnected()
signal promoted_product_ios(product_id: String)
signal user_choice_billing_android(details: Dictionary)
signal developer_provided_billing_android(details: Dictionary)

## Subscription billing-issue event (cross-platform).
##
## Emitted when an active subscription needs user attention for a payment
## problem. Unifies StoreKit 2 [code]Message.Reason.billingIssue[/code] (iOS / Mac Catalyst 16.4+, visionOS 1.0+)
## and Google Play Billing [code]Purchase.isSuspended[/code] (Play Billing 8.1+).
## Not emitted on the Meta Horizon flavor.
signal subscription_billing_issue(purchase: Dictionary)

## Prints the wrapper's call trace. Errors print either way.
var debug_logging := false

# Native plugin reference
var _native_plugin: Object = null
## Every wrapper shares one native plugin: the Apple GDExtension object owns the StoreKit listeners.
static var _shared_native_plugin: Object = null
var _is_connected: bool = false
## True once _ready() set this wrapper up; tests set it early to keep injected fakes.
var _is_initialized: bool = false
## Shared like the native listener it configures, so another wrapper's init cannot reset it.
static var _purchase_updated_listener_options: Dictionary = {}
## Purchase flows listening on any wrapper; while any do, StoreKit replays stay on.
static var _listening_flow_count := 0
var _apple_async_results: Dictionary = {}
var _apple_async_result_order: Array[String] = []
var _apple_async_waiters: Dictionary = {}
var _apple_async_terminal_keys: Dictionary = {}
var _apple_async_terminal_order: Array[String] = []
var _apple_async_cancellation_generation := 0
var _apple_async_timeout_seconds := 30.0
var _apple_async_ui_timeout_seconds := 300.0

# Platform detection
var _platform: String = ""
## OS.has_feature, swappable in tests: an editor run carries no export tags.
var _has_feature: Callable = Callable(OS, "has_feature")
var _shell_open: Callable = Callable(OS, "shell_open")
# When each live request_purchase got each SKU, oldest first, so the flow can tell the user's
# purchase from a redelivery.
var _requested_skus := {}
# Purchases that answered a request. A store can deliver one again, and the repeat must not
# answer a newer request for the same SKU.
var _answered_purchases := {}
# Undos of the Android requests still marked, oldest first: Android refuses a double tap after the
# call returned pending.
var _request_unmarks: Array[Callable] = []
var _in_request_call := false
var _listening_flows: Array = []


func _log(message: String) -> void:
	if debug_logging:
		print("[GodotIap] ", message)


func _is_apple() -> bool:
	return _platform in APPLE_PLATFORMS


# Whatever listener a flow uses, a purchase error forgets the requests.
func _init() -> void:
	purchase_error.connect(_forget_requests_on_error)


func _ready() -> void:
	if _is_initialized:
		return
	_is_initialized = true
	_platform = OS.get_name()
	_init_native_plugin()


func _exit_tree() -> void:
	_cancel_pending_apple_async(
		"service-disconnected",
		"The IAP wrapper left the scene tree before the operation completed"
	)

func _init_native_plugin() -> void:
	_log("Initializing native plugin on %s" % _platform)
	if _shared_native_plugin == null:
		_shared_native_plugin = _load_native_plugin()
	_native_plugin = _shared_native_plugin
	if _native_plugin == null:
		_log("Native plugin not available - expected in the editor or on desktop")
	elif _is_apple():
		_connect_signals_apple()
	elif _platform == "Android":
		_connect_signals_android()


func _load_native_plugin() -> Object:
	# iOS/macOS: SwiftGodot GDExtension
	if _is_apple() and ClassDB.class_exists("GodotIap") and ClassDB.can_instantiate("GodotIap"):
		_log("Native plugin loaded via ClassDB (%s)" % _platform)
		return ClassDB.instantiate("GodotIap")
	# Android: plugin singleton
	if _platform == "Android":
		if Engine.has_singleton("GodotIap"):
			_log("Native plugin loaded via Engine singleton (Android)")
			return Engine.get_singleton("GodotIap")
		print("[GodotIap] ERROR: GodotIap singleton not found!")
	return null

func _connect_signals_apple() -> void:
	if not _native_plugin:
		return

	# Apple native plugin signals
	if _native_plugin.has_signal("purchase_updated"):
		_native_plugin.connect("purchase_updated", _on_native_purchase_updated)
	if _native_plugin.has_signal("purchase_error"):
		_native_plugin.connect("purchase_error", _on_native_purchase_error)
	if _native_plugin.has_signal("products_fetched"):
		_native_plugin.connect("products_fetched", _on_products_fetched)
	if _native_plugin.has_signal("connected"):
		_native_plugin.connect("connected", _on_connected)
	if _native_plugin.has_signal("disconnected"):
		_native_plugin.connect("disconnected", _on_disconnected)
	if _native_plugin.has_signal("promoted_product"):
		_native_plugin.connect("promoted_product", _on_native_promoted_product_ios)

	if _native_plugin.has_signal("subscription_billing_issue"):
		_native_plugin.connect("subscription_billing_issue", _on_native_subscription_billing_issue_apple)

func _connect_signals_android() -> void:
	if not _native_plugin:
		return

	if _native_plugin.has_signal("purchase_updated"):
		_native_plugin.connect("purchase_updated", _on_android_purchase_updated)

	if _native_plugin.has_signal("purchase_error"):
		_native_plugin.connect("purchase_error", _on_android_purchase_error)

	if _native_plugin.has_signal("products_fetched"):
		_native_plugin.connect("products_fetched", _on_android_products_fetched)

	if _native_plugin.has_signal("connected"):
		_native_plugin.connect("connected", _on_connected)

	if _native_plugin.has_signal("disconnected"):
		_native_plugin.connect("disconnected", _on_disconnected)

	if _native_plugin.has_signal("user_choice_billing"):
		_native_plugin.connect("user_choice_billing", _on_android_user_choice_billing)

	if _native_plugin.has_signal("developer_provided_billing"):
		_native_plugin.connect("developer_provided_billing", _on_android_developer_provided_billing)

	if _native_plugin.has_signal("subscription_billing_issue"):
		_native_plugin.connect("subscription_billing_issue", _on_android_subscription_billing_issue)

# ==========================================
# Signal Handlers - Apple (SwiftGodot)
# ==========================================
func _on_native_purchase_updated(purchase: Dictionary) -> void:
	_emit_purchase_updated(_canonical_purchase(purchase))


func _emit_purchase_updated(purchase: Dictionary) -> void:
	purchase_updated.emit(purchase)
	var typed = Types.PurchaseAndroid.from_dict(purchase) if _platform == "Android" \
		else Types.PurchaseIOS.from_dict(purchase)
	if typed == null:
		push_error(
			"[GodotIap] purchase_received skipped a purchase with an invalid store identity (productId=%s, transactionId=%s); purchase_updated still delivered it."
			% [purchase.get("productId", "?"), purchase.get("transactionId", purchase.get("id", "?"))]
		)
	else:
		purchase_received.emit(typed)


func _canonical_purchase(purchase: Dictionary) -> Dictionary:
	var purchase_json = purchase.get("purchaseJson")
	if purchase_json is String and not purchase_json.is_empty():
		var canonical = JSON.parse_string(purchase_json)
		if canonical is Dictionary:
			return canonical
	return purchase

func _on_native_purchase_error(error: Dictionary) -> void:
	purchase_error.emit(error)

func _on_products_fetched(result: Dictionary) -> void:
	var method = String(result.get("method", ""))
	var request_id = String(result.get("requestId", ""))
	if not method.is_empty() and not request_id.is_empty():
		var cache_key := _apple_async_result_key(method, request_id)
		if _apple_async_terminal_keys.has(cache_key):
			return
		if _apple_async_waiters.has(cache_key):
			var waiter = _apple_async_waiters[cache_key]
			if waiter is AppleAsyncWaiter:
				waiter.complete(result)
		elif not _apple_async_terminal_keys.has(cache_key):
			_cache_apple_async_result(cache_key, result)
	products_fetched.emit(result)

func _on_connected(_status_code: int = 0) -> void:
	if _is_apple() and _status_code != 1:
		_is_connected = false
		return
	_is_connected = true
	connected.emit()

func _on_disconnected(_status_code: int = 0) -> void:
	_is_connected = false
	_cancel_pending_apple_async(
		"service-disconnected",
		"The store disconnected before the operation completed",
		"endConnection"
	)
	disconnected.emit()

func _on_native_promoted_product_ios(product_id: String) -> void:
	promoted_product_ios.emit(product_id)

func _on_native_subscription_billing_issue_apple(purchase: Dictionary) -> void:
	subscription_billing_issue.emit(_canonical_purchase(purchase))

# ==========================================
# Signal Handlers - Android (JSON strings)
# ==========================================
func _on_android_purchase_updated(purchase_json: String) -> void:
	var purchase = JSON.parse_string(purchase_json)
	if purchase is Dictionary:
		_emit_purchase_updated(_normalize_android_purchase_dict(purchase))

func _on_android_purchase_error(error_json: String) -> void:
	var error = JSON.parse_string(error_json)
	if error is Dictionary:
		purchase_error.emit(error)

func _on_android_products_fetched(result_json: String) -> void:
	var result = JSON.parse_string(result_json)
	if result is Dictionary:
		_on_products_fetched(result)

func _on_android_user_choice_billing(details_json: String) -> void:
	var details = JSON.parse_string(details_json)
	if details is Dictionary:
		user_choice_billing_android.emit(details)

func _on_android_developer_provided_billing(details_json: String) -> void:
	var details = JSON.parse_string(details_json)
	if details is Dictionary:
		developer_provided_billing_android.emit(details)

func _on_android_subscription_billing_issue(purchase_json: String) -> void:
	var purchase = JSON.parse_string(purchase_json)
	if purchase is Dictionary:
		subscription_billing_issue.emit(purchase)

# ==========================================
# Connection (OpenIAP Mutation)
# ==========================================

## Initialize the store connection. Must be called before any other IAP API.
##
## [param config]: optional [InitConnectionConfig]. On Android, set
## [code]enable_billing_program_android[/code] to Billing Choice and use
## [code]billing_choice_screen_type_android[/code] to match Play Console.
## Calling it again with a different config reconfigures the live connection,
## with no [method end_connection]: an empty config returns to Standard, and
## null keeps the connection as it is.
##
## Returns [code]true[/code] once the platform billing client is connected.
##
## [codeblock]
## var ok = await iap.init_connection()
## [/codeblock]
##
## See: https://openiap.dev/docs/apis/init-connection
func init_connection(config = null) -> bool:
	_log("init_connection called")
	if _native_plugin:
		if _platform == "Android":
			_log("Calling Android initConnection...")
			var connected: bool
			if config != null:
				var config_dict = config.to_dict() if typeof(config) == TYPE_OBJECT and config.has_method("to_dict") else config
				connected = _native_plugin.call("initConnectionWithConfig", JSON.stringify(config_dict))
			else:
				connected = _native_plugin.call("initConnection")
			_is_connected = connected
			if not connected:
				var reported := _last_android_init_error()
				# Native refuses a rebuild while a purchase is in progress and keeps the live connection.
				_is_connected = reported.get("connected") == true
				var reported_message = reported.get("message", "")
				if reported.get("code", "") == "developer-error" and reported_message is String and not reported_message.is_empty():
					print("[GodotIap] ERROR: initConnection failed. %s" % reported_message)
				else:
					print("[GodotIap] ERROR: initConnection failed. Check Google Play Services and billing setup.")
			else:
				_log("initConnection result: %s" % _is_connected)
			return connected
		elif _is_apple():
			_log("Calling Apple initConnection...")
			_apply_purchase_updated_listener_options_apple()
			var payload = await _call_native_async("initConnection")
			_is_connected = payload.get("success", false)
			if not _is_connected:
				print("[GodotIap] ERROR: initConnection failed. Check StoreKit configuration.")
			else:
				_log("initConnection result: %s" % _is_connected)
		else:
			_log("No init method found, assuming connected")
			_is_connected = true
		return _is_connected
	# No native plugin available
	print("[GodotIap] ERROR: Cannot init connection — native plugin not available.")
	return false


# The error signal queues on the render thread, so read the stored cause back.
func _last_android_init_error() -> Dictionary:
	# has_method() doesn't work reliably with JNISingleton, so call directly.
	var raw = _native_plugin.call("getLastInitError")
	var reported = JSON.parse_string(raw) if raw is String and not raw.is_empty() else null
	return reported if reported is Dictionary else {}


## End the IAP connection.
## @return bool - true if disconnection was successful
##
## See: https://openiap.dev/docs/apis/end-connection
func end_connection() -> bool:
	_log("end_connection called")
	if _native_plugin:
		if _is_apple():
			_cancel_pending_apple_async(
				"service-disconnected",
				"The store connection ended before the operation completed"
			)
			var payload = await _call_native_async("endConnection")
			if not payload.get("success", false):
				return false
		else:
			var result = _native_plugin.call("endConnection")
			if not result:
				return false
		_is_connected = false
		return true
	_is_connected = false
	disconnected.emit()
	return true

## Check if connected to the store.
## @return bool - true if currently connected
func is_store_connected() -> bool:
	return _is_connected

## Configure purchase update listener options.
##
## On Apple platforms, set [code]dedupe_transaction_ios[/code] to false to also receive
## StoreKit replay events for transaction IDs already delivered during the
## current connection session. Every wrapper shares one native listener, so
## the latest call applies to all of them, and a listening purchase flow keeps
## replays on. Android ignores this flag.
func set_purchase_updated_listener_options(options = null) -> void:
	if typeof(options) == TYPE_OBJECT and options.has_method("to_dict"):
		_purchase_updated_listener_options = options.to_dict()
	elif options is Dictionary:
		_purchase_updated_listener_options = options
	else:
		_purchase_updated_listener_options = {}
	_apply_purchase_updated_listener_options_apple()

func _apply_purchase_updated_listener_options_apple() -> void:
	if not _is_apple() or not _native_plugin:
		return
	if not _native_plugin.has_method("setPurchaseUpdatedListenerOptions"):
		return
	var options := _purchase_updated_listener_options
	# A purchase flow deduplicates itself, and a replay is how a failed confirmation retries.
	if _listening_flow_count > 0:
		options = options.merged({"dedupeTransactionIOS": false}, true)
	_native_plugin.call("setPurchaseUpdatedListenerOptions", JSON.stringify(options))

# ==========================================
# Products (OpenIAP Query)
# ==========================================

## Retrieve products or subscriptions from the store by SKU.
##
## [param request]: [ProductRequest] with [code]skus[/code] (Array[String]) and optional
## [code]type[/code] ([code]ProductQueryType.IN_APP[/code], [code]SUBS[/code], or [code]ALL[/code]).
##
## Returns an Array — typed as [Array] because GDScript can't express heterogeneous element
## types. The wrapper maps one-time products to [Types.ProductAndroid] / [Types.ProductIOS]
## and subscriptions to [Types.ProductSubscriptionAndroid] / [Types.ProductSubscriptionIOS].
## A failed fetch returns an empty Array and emits [signal products_fetched] with
## [code]success = false[/code], [code]code[/code], and [code]error[/code].
##
## [codeblock]
## var request = ProductRequest.new()
## request.skus = ["com.app.coins_100", "com.app.premium"]
## request.type = ProductQueryType.IN_APP
## var products = await iap.fetch_products(request)
## [/codeblock]
##
## [b]Note:[/b] This is a regular awaitable call. Don't confuse with [code]request_*[/code]
## APIs (e.g. [method request_purchase]), which are event-based.
##
## See: https://openiap.dev/docs/apis/fetch-products
func fetch_products(request) -> Array:
	_log("fetch_products called")
	var result = await _fetch_products_raw(request.to_dict())
	var products: Array = []

	if result.has("products"):
		for product_dict in result["products"]:
			if product_dict is Dictionary:
				var product = _product_from_dict(product_dict)
				if product != null:
					products.append(product)

	return products


func _normalize_product_query_type(raw_type, default_type: String, allow_all: bool = true) -> String:
	if raw_type == null or str(raw_type).strip_edges().is_empty():
		return default_type
	var normalized := str(raw_type).strip_edges().to_lower()
	match normalized:
		"in-app":
			return "in-app"
		"subs":
			return "subs"
		"all":
			if allow_all:
				return "all"
	push_error(
		"[GodotIap] Unknown product query type `%s`. Expected `in-app`, `subs`, or `all`."
		% str(raw_type)
	)
	return ""


func _product_from_dict(product_dict: Dictionary) -> Variant:
	var raw_type = product_dict.get("type", "")
	var is_subscription = false
	if raw_type is String:
		is_subscription = raw_type.to_lower() == "subs"
	elif raw_type is int:
		is_subscription = raw_type == Types.ProductType.SUBS

	if _platform == "Android":
		if is_subscription:
			return Types.ProductSubscriptionAndroid.from_dict(product_dict)
		return Types.ProductAndroid.from_dict(product_dict)
	if _is_apple():
		if is_subscription:
			return Types.ProductSubscriptionIOS.from_dict(product_dict)
		return Types.ProductIOS.from_dict(product_dict)
	return null

## Internal: Fetch products with a native Dictionary payload.
func _fetch_products_raw(request: Dictionary) -> Dictionary:
	_log("_fetch_products_raw called with: %s" % request)
	if _native_plugin:
		var normalized_request := request.duplicate(true)
		var query_type := _normalize_product_query_type(
			normalized_request.get("type", "all"),
			"all"
		)
		if query_type.is_empty():
			return { "products": [], "error": "Invalid product query type" }
		normalized_request["type"] = query_type
		var request_json = JSON.stringify(normalized_request)
		if _platform == "Android":
			_log("Calling fetchProducts with: %s" % request_json)
			var result_json = _native_plugin.call("fetchProducts", request_json)
			var result = JSON.parse_string(result_json)
			if not result is Dictionary:
				result = { "success": false, "products": [], "error": "Parse error" }
			# Native signals only a fetch that worked; a failed one reports here, as on Apple.
			if not result.get("success", true):
				products_fetched.emit({
					"method": "fetchProducts",
					"success": false,
					"code": String(result.get("code", "service-error")),
					"error": String(result.get("error", "Failed to fetch products")),
				})
			return result
		elif _is_apple():
			_log("Calling fetchProducts with: %s" % request_json)
			var signal_result = await _call_native_async("fetchProducts", [request_json])
			var products_array: Array = []
			if signal_result.get("success", false):
				var products_json = signal_result.get("productsJson", "[]")
				var parsed = JSON.parse_string(products_json)
				if parsed is Array:
					products_array = parsed
			var result: Dictionary = signal_result.duplicate()
			result["products"] = products_array
			return result
	# No native plugin
	return { "products": [], "subscriptions": [] }

# ==========================================
# Purchases (OpenIAP Mutation)
# ==========================================

## Initiate a purchase or subscription flow. The result is delivered via the
## [signal purchase_updated] / [signal purchase_error] signals — NOT the return value.
##
## [param props]: [RequestPurchaseProps]. For one-time products, set
## [code]props.request.apple.sku[/code] and/or [code]props.request.google.skus[/code].
## For subscriptions, use [code]props.request_subscription[/code] with
## [code]RequestSubscriptionPropsByPlatforms[/code]; Android subscriptions normally also need
## [code]subscription_offers[/code].
##
## Returns the dispatched purchase payload — [b]do not rely on it[/b] for the outcome.
##
## [codeblock]
## var props = RequestPurchaseProps.new()
## props.request = RequestPurchasePropsByPlatforms.new()
## props.request.apple = RequestPurchaseIosProps.new()
## props.request.apple.sku = "com.app.premium"
## props.type = ProductQueryType.IN_APP
## await iap.request_purchase(props)
## [/codeblock]
##
## [b]Warning:[/b] Event-based. Connect to [signal purchase_updated] /
## [signal purchase_error] before calling this.
##
## See: https://openiap.dev/docs/apis/request-purchase
func request_purchase(props) -> Variant:
	var result = _request_purchase_raw(_as_dictionary(props))
	if result.get("status", "") == "pending" or result.get("pending", false):
		return null
	if result.get("success", false):
		if _platform == "Android":
			var purchase_android = Types.PurchaseAndroid.from_dict(_normalize_android_purchase_dict(result))
			if purchase_android == null:
				_log_dropped_purchase(result)
			return purchase_android
		elif _is_apple():
			var purchase_apple = Types.PurchaseIOS.from_dict(_normalize_purchase_dict(result))
			if purchase_apple == null:
				_log_dropped_purchase(result)
			return purchase_apple
		# A success envelope on an unrecognized platform cannot be mapped to a
		# typed purchase. Report it instead of returning a bare null, which is
		# the silent-failure shape this contract forbids.
		_purchase_failure(
			"feature-not-supported",
			"Purchase succeeded on an unsupported platform: %s" % _platform
		)
	return null


func _is_nonempty_string_array(value) -> bool:
	if not value is Array:
		return false
	if value.is_empty():
		return false
	for item in value:
		if not item is String or item.is_empty():
			return false
	return true


func _is_valid_subscription_offer_array(value, requested_skus: Array) -> bool:
	if not value is Array:
		return false
	if value.is_empty():
		return true
	var requested := {}
	for sku in requested_skus:
		requested[sku] = true
	var offered := {}
	for item in value:
		if typeof(item) == TYPE_OBJECT and item.has_method("to_dict"):
			item = item.to_dict()
		if not item is Dictionary:
			return false
		if not item.get("sku") is String or item.get("sku").is_empty():
			return false
		if not item.get("offerToken") is String or item.get("offerToken").is_empty():
			return false
		var sku = item["sku"]
		if not requested.has(sku):
			return false
		offered[sku] = true
	for sku in requested:
		if not offered.has(sku):
			return false
	return true


func _purchase_failure(code: String, message: String, details: Dictionary = {}) -> Dictionary:
	var error_payload := {
		"code": code,
		"message": message,
	}
	for key in details:
		if key not in ["success", "error", "code", "message"]:
			error_payload[key] = details[key]
	purchase_error.emit(error_payload)
	var result := error_payload.duplicate()
	result["success"] = false
	result["error"] = message
	return result

## Internal: Request a purchase with raw Dictionary
func _request_purchase_raw(args: Dictionary) -> Dictionary:
	# The call undoes its own marks, so its failures leave other requests' marks alone.
	_in_request_call = true
	var result := _dispatch_purchase_request(args)
	_in_request_call = false
	return result


func _dispatch_purchase_request(args: Dictionary) -> Dictionary:
	_log("_request_purchase_raw called")
	if not _native_plugin:
		print("[GodotIap] ERROR: Native plugin not available. Cannot make purchases.")
		return _purchase_failure("not-prepared", "Native plugin not available")

	if args.has("requestPurchase") and args.has("requestSubscription"):
		return _purchase_failure(
			"developer-error",
			"Invalid request: choose either requestPurchase or requestSubscription"
		)
	if not args.has("requestPurchase") and not args.has("requestSubscription"):
		return _purchase_failure(
			"developer-error",
			"Invalid request: requestPurchase or requestSubscription is required"
		)
	var request = args.get("requestPurchase", args.get("requestSubscription"))
	if not request is Dictionary:
		return _purchase_failure(
			"developer-error",
			"Invalid request: platform payload must be a Dictionary"
		)
	var default_purchase_type := "subs" if args.has("requestSubscription") else "in-app"
	var purchase_type := _normalize_product_query_type(
		args.get("type", default_purchase_type),
		default_purchase_type,
		false
	)
	if purchase_type.is_empty():
		return _purchase_failure("developer-error", "Invalid purchase type")
	if args.has("requestPurchase") and purchase_type != "in-app":
		return _purchase_failure("developer-error", "requestPurchase requires type `in-app`")
	if args.has("requestSubscription") and purchase_type != "subs":
		return _purchase_failure("developer-error", "requestSubscription requires type `subs`")

	var result_raw = null
	var unmark := Callable()
	if _platform == "Android":
		# Android requestPurchase is async — returns a pending response, then
		# delivers the final state via purchase_updated / purchase_error.
		var google_props = request.get("google", {})
		if not google_props is Dictionary:
			return _purchase_failure(
				"developer-error",
				"Invalid request: google payload must be a Dictionary"
			)
		if not google_props.has("skus") or not _is_nonempty_string_array(google_props["skus"]):
			return _purchase_failure(
				"developer-error",
				"Invalid request: skus must contain only non-empty strings"
			)
		var offer_token = google_props.get("offerToken", "")
		if offer_token == null:
			offer_token = ""
		elif not offer_token is String:
			return _purchase_failure(
				"developer-error",
				"Invalid request: offerToken must be a string"
			)
		if google_props.has("offerToken") and google_props["offerToken"] != null and purchase_type != "in-app":
			return _purchase_failure(
				"developer-error",
				"Invalid request: offerToken requires type `in-app`"
			)
		var subscription_offers = google_props.get("subscriptionOffers", [])
		if subscription_offers == null:
			subscription_offers = []
		if not _is_valid_subscription_offer_array(subscription_offers, google_props["skus"]):
			return _purchase_failure(
				"developer-error",
				"Invalid request: subscriptionOffers must contain sku and offerToken strings"
			)
		# Typed props always carry a list; an empty one means no offer was chosen.
		var has_subscription_offers = not subscription_offers.is_empty()
		if has_subscription_offers and purchase_type != "subs":
			return _purchase_failure(
				"developer-error",
				"Invalid request: subscriptionOffers requires type `subs`"
			)
		var has_replacement_params = (
			google_props.has("subscriptionProductReplacementParams")
			and google_props["subscriptionProductReplacementParams"] != null
		)
		var replacement_params = google_props.get("subscriptionProductReplacementParams", null)
		if has_replacement_params and purchase_type != "subs":
			return _purchase_failure(
				"developer-error",
				"Invalid request: subscriptionProductReplacementParams requires type `subs`"
			)
		if typeof(replacement_params) == TYPE_OBJECT and replacement_params.has_method("to_dict"):
			replacement_params = replacement_params.to_dict()
		var has_developer_billing_option = (
			google_props.has("developerBillingOption") and google_props["developerBillingOption"] != null
		)
		var developer_billing_option = google_props.get("developerBillingOption", null)
		if typeof(developer_billing_option) == TYPE_OBJECT and developer_billing_option.has_method("to_dict"):
			developer_billing_option = developer_billing_option.to_dict()
		for field in ["purchaseToken", "originalExternalTransactionId"]:
			var value = google_props.get(field, null)
			if value != null and not value is String:
				return _purchase_failure(
					"developer-error",
					"Invalid request: %s must be a string" % field
				)
			if google_props.has(field) and value != null and purchase_type != "subs":
				return _purchase_failure(
					"developer-error",
					"Invalid request: %s requires type `subs`" % field
				)
		var params = {
			"type": purchase_type,
			"skus": google_props.get("skus", []),
			"obfuscatedAccountId": google_props.get("obfuscatedAccountId", ""),
			"obfuscatedProfileId": google_props.get("obfuscatedProfileId", ""),
			"isOfferPersonalized": google_props.get("isOfferPersonalized", false),
		}
		if has_subscription_offers:
			params["subscriptionOffers"] = subscription_offers
		if has_replacement_params:
			params["subscriptionProductReplacementParams"] = replacement_params
		if has_developer_billing_option:
			params["developerBillingOption"] = developer_billing_option
		for field in ["purchaseToken", "originalExternalTransactionId"]:
			if google_props.has(field) and google_props[field] != null:
				params[field] = google_props[field]
		if purchase_type == "in-app" and not offer_token.is_empty():
			params["offerToken"] = offer_token
		var params_json = JSON.stringify(params)
		if _requested_skus.is_empty():
			_request_unmarks.clear()
		unmark = _mark_requested(params["skus"])
		_request_unmarks.append(unmark)
		_log("Calling Android requestPurchase: type=%s, skus=%d, subscriptionOffers=%d, hasPurchaseToken=%s" % [purchase_type, params["skus"].size(), subscription_offers.size(), params.has("purchaseToken")])
		result_raw = _native_plugin.call("requestPurchase", params_json)
	elif _is_apple():
		var apple_props = request.get("apple", {})
		if not apple_props is Dictionary:
			return _purchase_failure(
				"developer-error",
				"Invalid request: apple payload must be a Dictionary"
			)
		var sku = apple_props.get("sku", "")
		if sku.is_empty():
			return _purchase_failure("developer-error", "Invalid request: SKU is required")
		var apple_payload = { "type": purchase_type }
		if purchase_type == "subs":
			apple_payload["requestSubscription"] = { "apple": apple_props }
		else:
			apple_payload["requestPurchase"] = { "apple": apple_props }
		unmark = _mark_requested([sku])
		result_raw = _native_plugin.call("requestPurchaseWithPayload", JSON.stringify(apple_payload))
	else:
		return _purchase_failure("feature-not-supported", "Unsupported platform")

	var outcome := _read_purchase_result(result_raw)
	var pending: bool = outcome.get("status", "") == "pending" or outcome.get("pending", false)
	if unmark.is_valid() and not outcome.get("success", false) and not pending:
		unmark.call()
		_request_unmarks.erase(unmark)
	return outcome


func _read_purchase_result(result_raw) -> Dictionary:
	if result_raw == null or str(result_raw) == "":
		var err_msg = "requestPurchase returned empty. Billing may not be connected."
		print("[GodotIap] ERROR: ", err_msg)
		return _purchase_failure("service-error", err_msg)

	var result_json = str(result_raw)
	_log("requestPurchase result received")
	var result = JSON.parse_string(result_json)
	if result is Dictionary:
		if result.get("success", false):
			return result
		if result.get("status", "") == "pending":
			return result
		var error_message := String(
			result.get("error", "requestPurchase returned an unsuccessful response")
		)
		print("[GodotIap] requestPurchase error: ", error_message)
		return _purchase_failure(
			String(result.get("code", "unknown")),
			error_message,
			result
		)
	print("[GodotIap] requestPurchase parse error")
	return _purchase_failure("service-error", "Failed to parse response")

## Complete a purchase transaction. Call after server-side verification.
##
## [param purchase]: the [Purchase] to finalize.
## [param is_consumable]: [code]true[/code] for consumables (re-buyable like coins),
## [code]false[/code] (default) for non-consumables and subscriptions.
##
## [codeblock]
## await iap.finish_transaction(purchase, false)
## [/codeblock]
##
## [b]Critical:[/b] Android purchases must be finalized within 3 days or Google auto-refunds.
## Unfinished StoreKit transactions replay on every app launch.
##
## See: https://openiap.dev/docs/apis/finish-transaction
func finish_transaction(purchase, is_consumable: bool = false) -> Variant:
	_log("finish_transaction called, consumable: %s" % is_consumable)
	return Types.VoidResult.from_dict(await _finish_and_notify(purchase.to_dict(), is_consumable))

## Finish transaction with raw Dictionary (convenience method).
## Use this when you have the purchase dictionary from purchase_updated signal.
## @param purchase: Dictionary - raw purchase dictionary with transactionId
## @param is_consumable: bool - whether to consume (true) or acknowledge (false)
## @return Types.VoidResult
func finish_transaction_dict(purchase: Dictionary, is_consumable: bool = false) -> Variant:
	_log("finish_transaction_dict called, consumable: %s" % is_consumable)
	return Types.VoidResult.from_dict(await _finish_and_notify(purchase, is_consumable))


func _finish_and_notify(purchase: Dictionary, is_consumable: bool) -> Dictionary:
	var result = await _finish_transaction_raw(purchase, is_consumable)
	_print_first_purchase_notice.call_deferred(purchase, result)
	return result

## Internal: Finish transaction with raw Dictionary
func _finish_transaction_raw(purchase: Dictionary, is_consumable: bool) -> Dictionary:
	_log("_finish_transaction_raw called for productId=%s, consumable: %s" % [purchase.get("productId", ""), is_consumable])

	if not _native_plugin:
		return { "success": true }

	if _platform == "Android":
		# Use the Kotlin finishTransaction method which handles both consume and acknowledge
		# It internally calls store.finishTransaction(purchase, isConsumable) from OpenIAP
		var product_id = purchase.get("productId", "")
		if product_id.is_empty():
			return { "success": false, "error": "Product ID is required", "code": Types.ErrorCode.DEVELOPER_ERROR }

		var purchase_json = JSON.stringify(purchase)
		_log("Calling Android finishTransaction for productId=%s, isConsumable: %s" % [product_id, is_consumable])

		# Note: has_method() doesn't work reliably with JNISingleton, so we call directly
		var result_json = _native_plugin.call("finishTransaction", purchase_json, is_consumable)
		_log("finishTransaction result received")
		var result = JSON.parse_string(result_json)
		if result is Dictionary:
			return result
		return { "success": false, "error": "Parse error" }

	elif _is_apple():
		var args = { "purchase": purchase, "isConsumable": is_consumable }
		var args_json = JSON.stringify(args)
		_log("Calling finishTransaction for productId=%s, isConsumable: %s" % [purchase.get("productId", ""), is_consumable])
		return await _call_native_async("finishTransaction", [args_json])

	return { "success": true }

# ==========================================
# First-Purchase Notice (internal)
# ==========================================

# Byte-identical to consoleNotice in packages/docs/community-touchpoints.json.
const _FIRST_PURCHASE_NOTICE: PackedStringArray = [
	"[OpenIAP] First purchase finished in this app 🎉",
	"If OpenIAP saved you time, a star helps: https://github.com/hyodotdev/openiap",
	"When your app ships, list it for free: https://openiap.dev/showcase",
	"(Shown once, debug builds only.)",
]

## OS.is_debug_build and DisplayServer.get_name, swappable in tests.
var _is_debug_build: Callable = Callable(OS, "is_debug_build")
var _display_server_name: Callable = Callable(DisplayServer, "get_name")
var _first_purchase_notice_tried := false


## Prints the notice once per install after a purchase finishes in a debug
## build. Callers defer it, so it never delays or changes the finish.
func _print_first_purchase_notice(purchase: Dictionary, result: Dictionary) -> void:
	if _first_purchase_notice_tried or _native_plugin == null:
		return
	# A headless display server is a test runner or CI, not a developer's console.
	if not _is_debug_build.call() or _display_server_name.call() == "headless":
		return
	if not result.get("success", false) or purchase.get("purchaseState") != "purchased":
		return
	_first_purchase_notice_tried = true
	# A prebuilt Apple binary from before this script lacks the method.
	if _is_apple() and not _native_plugin.has_method("claimFirstPurchaseNotice"):
		return
	# Android's JNI bridge returns a Kotlin Boolean as int (1/0), and null on a failed call.
	var claimed: Variant = _native_plugin.call("claimFirstPurchaseNotice")
	if claimed != null and bool(claimed):
		print("\n".join(_FIRST_PURCHASE_NOTICE))

## Restore completed transactions.
## Uses the selected provider's restore operation.
## Returns RestoreResult (a Types.VoidResult); failures also emit purchase_error once.
##
## See: https://openiap.dev/docs/apis/restore-purchases
func restore_purchases() -> Variant:
	_log("restore_purchases called")

	var payload: Dictionary
	if not _native_plugin:
		payload = {"success": false, "code": "not-prepared", "error": "Native plugin not available"}
	elif _is_apple():
		# AppStore.sync() can show a sign-in sheet, so restore gets the system-sheet timeout.
		payload = await _call_native_async(
			"restorePurchases",
			[],
			_apple_async_ui_timeout_seconds
		)
	elif _platform == "Android":
		var response = JSON.parse_string(_native_plugin.call("restorePurchases"))
		if response is Dictionary:
			payload = response
		else:
			payload = {
				"success": false,
				"code": "billing-response-json-parse-error",
				"error": "Failed to parse the Android restore response",
			}
	else:
		payload = {"success": false, "code": "feature-not-supported", "error": "Unsupported platform"}
	var result := RestoreResult.new()
	result.success = payload.get("success", false)
	if not result.success:
		var failure := _purchase_failure(
			String(payload.get("code", "service-error")),
			String(payload.get("error", "Failed to restore purchases")),
			payload.merged({"method": "restorePurchases"})
		)
		result.code = failure.code
		result.error = failure.error
	return result

## List the user's unfinished purchases — non-consumables, active subscriptions, and any
## pending transactions not finished previously.
##
## [param options] (optional): [PurchaseOptions]. Apple-platform flags
## ([code]also_publish_to_event_listener_ios[/code], [code]only_include_active_items_ios[/code]).
##
## Returns [Array][[Purchase]] currently held by the store. This compatibility
## method maps native/bridge failures to an empty array. Entitlement and restore
## flows must use [method get_available_purchases_result] so a failure cannot be
## mistaken for an authoritative empty store result.
##
## [codeblock]
## var purchases = await iap.get_available_purchases()
## for purchase in purchases:
##     if await verify_on_server(purchase):
##         await iap.finish_transaction(purchase, false)
## [/codeblock]
##
## See: https://openiap.dev/docs/apis/get-available-purchases
func get_available_purchases(options = null) -> Array:
	_log("get_available_purchases called")
	var result := await get_available_purchases_result(options)
	return result.get("purchases", []) if result.get("success", false) else []


## List available purchases while preserving the distinction between an
## authoritative empty store result and a store/bridge failure.
##
## Returns a Dictionary with `success`, `purchases`, and, on failure, `code`
## plus `error`. Neither this method nor [method get_available_purchases] emits
## [signal purchase_error] — entitlement reads are queries, not purchase
## attempts, so callers own the failure policy. The difference is the return
## shape: [method get_available_purchases] collapses a failure into an empty
## array, while this method preserves it.
func get_available_purchases_result(options = null) -> Dictionary:
	_log("get_available_purchases_result called")
	var raw_result := await _get_available_purchases_result_raw(options)
	if not raw_result.get("success", false):
		return raw_result

	var raw_purchases = raw_result.get("purchases", [])
	var purchases: Array = []

	for purchase_dict in raw_purchases:
		var purchase
		if _platform == "Android":
			purchase = Types.PurchaseAndroid.from_dict(_normalize_android_purchase_dict(purchase_dict))
		elif _is_apple():
			purchase = Types.PurchaseIOS.from_dict(_normalize_purchase_dict(purchase_dict))
		if purchase == null:
			return {"success": false, "code": "billing-response-json-parse-error", "error": "Invalid purchase data"}
		purchases.append(purchase)

	return {
		"success": true,
		"purchases": purchases,
	}


func _normalize_purchase_dict(purchase_dict: Dictionary) -> Dictionary:
	var normalized := purchase_dict.duplicate()
	if normalized.has("ids") and normalized["ids"] is Array:
		var typed_ids: Array[String] = []
		for id in normalized["ids"]:
			if id != null:
				typed_ids.append(str(id))
		normalized["ids"] = typed_ids
	return normalized


func _normalize_android_purchase_dict(purchase_dict: Dictionary) -> Dictionary:
	var normalized := _normalize_purchase_dict(purchase_dict)
	if not normalized.has("isAcknowledgedAndroid") and normalized.has("isAcknowledged"):
		normalized["isAcknowledgedAndroid"] = normalized["isAcknowledged"]
	return normalized


# from_dict returns null when the store identity is rejected. Name the payload
# so a skipped transaction can be traced back to the store.
func _log_dropped_purchase(purchase_dict: Dictionary) -> void:
	push_error(
		"[GodotIap] Dropping purchase with invalid store identity (productId=%s, transactionId=%s)."
		% [purchase_dict.get("productId", "?"), purchase_dict.get("transactionId", purchase_dict.get("id", "?"))]
	)


func _as_dictionary(value) -> Dictionary:
	if is_instance_valid(value) and value.has_method("to_dict"):
		return value.to_dict()
	if value is Dictionary:
		return value
	return {}


## Internal compatibility helper. Prefer `_get_available_purchases_result_raw`
## so failures cannot be mistaken for an authoritative empty result.
func _get_available_purchases_raw(options = null) -> Array:
	var result := await _get_available_purchases_result_raw(options)
	if result.get("success", false):
		return result.get("purchases", [])
	return []


func _get_available_purchases_result_raw(options = null) -> Dictionary:
	if not _native_plugin:
		return {
			"success": false,
			"code": "not-prepared",
			"error": "Native plugin not available",
		}

	var options_dict := _as_dictionary(options)
	if _platform == "Android":
		var result_json
		if options == null:
			result_json = _native_plugin.call("getAvailablePurchasesResult")
		else:
			result_json = _native_plugin.call(
				"getAvailablePurchasesResultWithOptions",
				JSON.stringify(options_dict)
			)
		var result = JSON.parse_string(result_json)
		if not result is Dictionary:
			return {
				"success": false,
				"code": "billing-response-json-parse-error",
				"error": "Failed to parse the Android available-purchases response",
			}
		if not result.get("success", false):
			return {
				"success": false,
				"code": String(result.get("code", "service-error")),
				"error": String(result.get("error", "Failed to get available purchases")),
			}
		return _validated_purchase_batch(result.get("purchases", null), "Android")

	if _is_apple():
		var payload = await _call_native_async(
			"getAvailablePurchases",
			[JSON.stringify(options_dict)]
		)
		if not payload.get("success", false):
			return {
				"success": false,
				"code": String(payload.get("code", "service-error")),
				"error": String(payload.get("error", "Failed to get available purchases")),
			}
		var purchases = JSON.parse_string(payload.get("purchasesJson", ""))
		return _validated_purchase_batch(purchases, _platform)

	return {
		"success": false,
		"code": "feature-not-supported",
		"error": "Unsupported platform",
	}


func _validated_purchase_batch(value, platform_name: String) -> Dictionary:
	if not value is Array:
		return {
			"success": false,
			"code": "billing-response-json-parse-error",
			"error": "%s returned a malformed available-purchases payload" % platform_name,
		}
	for item in value:
		if not _is_valid_purchase_dictionary(item):
			return {
				"success": false,
				"code": "billing-response-json-parse-error",
				"error": "%s returned a malformed purchase item" % platform_name,
			}
	return {
		"success": true,
		"purchases": value,
	}


func _is_valid_purchase_dictionary(value) -> bool:
	if not value is Dictionary:
		return false
	for required_string in ["id", "productId", "store", "purchaseState"]:
		if not value.get(required_string) is String \
			or String(value.get(required_string)).is_empty():
			return false
	var store := String(value.get("store"))
	if _is_apple() and store not in ["apple", "unknown"]:
		return false
	if _platform == "Android" and store not in ["google", "amazon", "horizon"] and store != "unknown":
		return false
	if not Types.IAP_STORE_FROM_STRING.has(store) or Types.resolve_store_id(Types.IAP_STORE_FROM_STRING[store], value.get("storeId")) == null:
		return false
	var transaction_date = value.get("transactionDate")
	if not transaction_date is float and not transaction_date is int:
		return false
	if transaction_date is float and not is_finite(transaction_date):
		return false
	var quantity = value.get("quantity")
	if not quantity is int and not (
		quantity is float \
		and is_finite(quantity) \
		and quantity == floor(quantity)
	):
		return false
	if not value.get("isAutoRenewing") is bool:
		return false
	if value.has("ids"):
		if not value.get("ids") is Array:
			return false
		for id in value.get("ids"):
			if not id is String:
				return false
	for optional_object in [
		"pendingPurchaseUpdateAndroid",
		"offerIOS",
		"renewalInfoIOS",
		"commitmentInfoIOS",
		"advancedCommerceInfoIOS",
	]:
		if value.has(optional_object) \
			and value.get(optional_object) != null \
			and not value.get(optional_object) is Dictionary:
			return false
	if _is_apple() and (
		not value.get("transactionId") is String \
		or String(value.get("transactionId")).is_empty()
	):
		return false
	return true

# ==========================================
# Subscriptions (OpenIAP Query)
# ==========================================

## Get active subscriptions.
## @param subscription_ids: Array[String] - optional array of subscription IDs to filter
## @return Array[Types.ActiveSubscription]
##
## See: https://openiap.dev/docs/apis/get-active-subscriptions
func get_active_subscriptions(subscription_ids: Array[String] = []) -> Array:
	_log("get_active_subscriptions called")
	var result := await get_active_subscriptions_result(subscription_ids)
	return result.get("subscriptions", []) if result.get("success", false) else []


## Get active subscriptions while preserving store and bridge failures.
## Returns `success`, `subscriptions`, and, on failure, `code` plus `error`.
func get_active_subscriptions_result(
	subscription_ids: Array[String] = []
) -> Dictionary:
	_log("get_active_subscriptions_result called")
	var raw_result := await _get_active_subscriptions_result_raw(subscription_ids)
	if not raw_result.get("success", false):
		return raw_result

	var subscriptions: Array = []
	for sub_dict in raw_result.get("subscriptions", []):
		subscriptions.append(Types.ActiveSubscription.from_dict(sub_dict))
	return {
		"success": true,
		"subscriptions": subscriptions,
	}

## Internal: Get active subscriptions raw
func _get_active_subscriptions_raw(subscription_ids: Array = []) -> Array:
	var result := await _get_active_subscriptions_result_raw(subscription_ids)
	if result.get("success", false):
		return result.get("subscriptions", [])
	return []


func _get_active_subscriptions_result_raw(subscription_ids: Array = []) -> Dictionary:
	if not _native_plugin:
		return {
			"success": false,
			"code": "not-prepared",
			"error": "Native plugin not available",
		}
	var ids_json := _subscription_ids_json(subscription_ids)
	if _platform == "Android":
		var result = JSON.parse_string(
			_native_plugin.call("getActiveSubscriptionsResult", ids_json)
		)
		if not result is Dictionary:
			return _active_subscription_failure(
				"billing-response-json-parse-error",
				"Failed to parse the Android active-subscriptions response"
			)
		if not result.get("success", false):
			return _active_subscription_failure(
				String(result.get("code", "service-error")),
				String(result.get("error", "Failed to get active subscriptions"))
			)
		return _validated_active_subscription_batch(result.get("subscriptions", null), "Android")
	if _is_apple():
		var payload = await _call_native_async("getActiveSubscriptions", [ids_json])
		if not payload.get("success", false):
			return _active_subscription_failure(
				String(payload.get("code", "service-error")),
				String(payload.get("error", "Failed to get active subscriptions"))
			)
		var subscriptions = JSON.parse_string(payload.get("subscriptionsJson", ""))
		return _validated_active_subscription_batch(subscriptions, _platform)
	return _active_subscription_failure("feature-not-supported", "Unsupported platform")


## Apple reads "" as no filter; Android's JNI String parameter cannot take null.
func _subscription_ids_json(subscription_ids: Array) -> String:
	if subscription_ids.is_empty() and _is_apple():
		return ""
	return JSON.stringify(subscription_ids)


func _validated_active_subscription_batch(value, platform_name: String) -> Dictionary:
	if not value is Array:
		return _active_subscription_failure(
			"billing-response-json-parse-error",
			"%s returned a malformed active-subscriptions payload" % platform_name
		)
	for item in value:
		if not _is_valid_active_subscription_dictionary(item):
			return _active_subscription_failure(
				"billing-response-json-parse-error",
				"%s returned a malformed active subscription" % platform_name
			)
	return {
		"success": true,
		"subscriptions": value,
	}


func _is_valid_active_subscription_dictionary(value) -> bool:
	if not value is Dictionary:
		return false
	for required_string in ["productId", "transactionId"]:
		if not value.get(required_string) is String \
			or String(value.get(required_string)).is_empty():
			return false
	if not value.get("isActive") is bool:
		return false
	var transaction_date = value.get("transactionDate")
	if not transaction_date is float and not transaction_date is int:
		return false
	if transaction_date is float and not is_finite(transaction_date):
		return false
	if value.has("renewalInfoIOS") \
		and value.get("renewalInfoIOS") != null \
		and not value.get("renewalInfoIOS") is Dictionary:
		return false
	return true


func _active_subscription_failure(code: String, message: String) -> Dictionary:
	return {
		"success": false,
		"code": code,
		"error": message,
	}

## Check if user has any active subscriptions.
## @param subscription_ids: Array[String] - optional array of subscription IDs to check
## @return bool - true if any subscription is active
##
## See: https://openiap.dev/docs/apis/has-active-subscriptions
func has_active_subscriptions(subscription_ids: Array[String] = []) -> bool:
	_log("has_active_subscriptions called")
	var result := await has_active_subscriptions_result(subscription_ids)
	return result.get("hasActive", false) if result.get("success", false) else false


## Check active-subscription status without turning a query failure into false.
func has_active_subscriptions_result(
	subscription_ids: Array[String] = []
) -> Dictionary:
	_log("has_active_subscriptions_result called")
	if _native_plugin and (_platform == "Android" or _is_apple()):
		var ids_json := _subscription_ids_json(subscription_ids)
		var result = null
		if _is_apple():
			result = await _call_native_async("hasActiveSubscriptions", [ids_json])
		else:
			result = JSON.parse_string(_native_plugin.call("hasActiveSubscriptions", ids_json))
		if not result is Dictionary:
			return _active_subscription_failure(
				"billing-response-json-parse-error",
				"Failed to parse the active-subscription status response"
			)
		if not result.get("success", false):
			return _active_subscription_failure(
				String(result.get("code", "service-error")),
				String(result.get("error", "Failed to check active subscriptions"))
			)
		if not result.get("hasActive") is bool:
			return _active_subscription_failure(
				"billing-response-json-parse-error",
				"Native bridge returned an invalid active-subscription status"
			)
		return {
			"success": true,
			"hasActive": result.get("hasActive"),
		}
	return _active_subscription_failure(
		"not-prepared" if _platform == "Android" or _is_apple() else "feature-not-supported",
		"Active-subscription status requires a native store plugin"
	)

# ==========================================
# Storefront (OpenIAP Query)
# ==========================================

## Get the current storefront country code.
## @return String - country code (e.g., "US" on Android, "USA" on Apple)
##
## See: https://openiap.dev/docs/apis/get-storefront
func get_storefront() -> String:
	_log("get_storefront called")
	if not _native_plugin:
		var unavailable_code = "not-prepared" if _platform == "Android" or _is_apple() else "feature-not-supported"
		purchase_error.emit({
			"code": unavailable_code,
			"message": "Storefront lookup requires a native store plugin",
			"method": "getStorefront",
		})
		return ""
	if _is_apple():
		var payload = await _call_native_async("getStorefront")
		if payload.get("success", false):
			return String(payload.get("countryCode", "")).strip_edges()
		purchase_error.emit({
			"code": String(payload.get("code", "service-error")),
			"message": String(payload.get("error", "Storefront lookup failed")),
			"method": "getStorefront",
		})
		return ""
	if _platform != "Android":
		purchase_error.emit({
			"code": "feature-not-supported",
			"message": "Storefront lookup is not supported on %s" % _platform,
			"method": "getStorefront",
		})
		return ""

	var result_json = _native_plugin.call("getStorefrontAndroid")
	var result = JSON.parse_string(result_json)
	if result is Dictionary and result.get("success", false):
		var country_code = String(result.get("countryCode", "")).strip_edges()
		if not country_code.is_empty():
			return country_code

	var error_code = "service-error"
	var error_message = "Storefront lookup returned no country code"
	if result is Dictionary:
		error_code = String(result.get("code", error_code))
		if not result.get("success", false):
			error_message = String(result.get("error", "Storefront lookup failed"))
	elif result_json == null or String(result_json).is_empty():
		error_message = "Storefront native method returned no response"
	else:
		error_message = "Storefront native method returned an invalid response"
	purchase_error.emit({
		"code": error_code,
		"message": error_message,
		"method": "getStorefront",
	})
	return ""

# ==========================================
# Verification (OpenIAP Mutation)
# ==========================================

## Verify a purchase locally.
## @param props: Types.VerifyPurchaseProps - verification properties
## @return Types.VerifyPurchaseResultIOS, Types.VerifyPurchaseResultAndroid, or
## Types.VerifyPurchaseResultHorizon, or null on failure
##
## See: https://openiap.dev/docs/features/validation#verify-purchase
func verify_purchase(props) -> Variant:
	_log("verify_purchase called")
	var props_dict := _as_dictionary(props)
	if _native_plugin and _is_apple():
		var payload = await _call_native_async("verifyPurchase", [JSON.stringify(props_dict)])
		if payload is Dictionary and payload.get("success", false):
			var payload_json = payload.get("resultJson", "")
			var decoded = JSON.parse_string(payload_json)
			if decoded is Dictionary:
				return Types.VerifyPurchaseResultIOS.from_dict(decoded)
		_purchase_failure(payload.get("code", "purchase-verification-failed"), payload.get("error", "Verification failed"), payload.merged({"method": "verifyPurchase"}))
		return null

	var result = _verify_purchase_raw(props_dict)
	if result.get("success", false) or result.get("isValid", false):
		if _platform == "Android":
			# The provider names its result type; a Horizon result has its own fields.
			if result.get("__typename") == "VerifyPurchaseResultHorizon":
				return Types.VerifyPurchaseResultHorizon.from_dict(result)
			return Types.VerifyPurchaseResultAndroid.from_dict(result)
	if result.has("code") and not result.get("success", false):
		_purchase_failure(result.code, result.get("error", "Verification failed"), result.merged({"method": "verifyPurchase"}))
	return null
## Internal: Verify purchase with raw Dictionary
func _verify_purchase_raw(props: Dictionary) -> Dictionary:
	if _native_plugin and _platform == "Android":
		var props_json = JSON.stringify(props)
		var result_json = _native_plugin.call("verifyPurchase", props_json)
		var result = JSON.parse_string(result_json)
		if result is Dictionary:
			return result
	# No native plugin
	return { "isValid": false, "error": "Not available in no native plugin" }

## Verify a purchase using external provider (IAPKit).
## @param props: Types.VerifyPurchaseWithProviderProps - provider verification properties
## @return Types.VerifyPurchaseWithProviderResult
##
## See: https://openiap.dev/docs/features/validation#verify-purchase-with-provider
func verify_purchase_with_provider(props) -> Variant:
	_log("verify_purchase_with_provider called")
	var props_dict := _as_dictionary(props)
	var payload := {"code": "feature-not-supported", "error": "Not available in no native plugin"}
	# Android answers through products_fetched too, so the network call never blocks the frame.
	if _native_plugin and (_is_apple() or _platform == "Android"):
		payload = await _call_native_async("verifyPurchaseWithProvider", [JSON.stringify(props_dict)])
		if payload.get("success", false):
			var decoded = JSON.parse_string(payload.get("resultJson", ""))
			if decoded is Dictionary:
				return Types.VerifyPurchaseWithProviderResult.from_dict(decoded)
	return Types.VerifyPurchaseWithProviderResult.from_dict({
		"provider": props_dict.get("provider", "iapkit"),
		"errors": [{
			"code": payload.get("code", "purchase-verification-failed"),
			"message": payload.get("error", "Verification failed"),
		}],
	})


# ==========================================
# Purchase Flow
# ==========================================

## Creates the app's purchase flow. It confirms and finishes every purchase
## [signal purchase_updated] delivers, and recovers unfinished ones, through
## this wrapper. Pass [code]confirm_with_backend[/code] and
## [code]is_consumable[/code]; the wrapper supplies the store options left out
## (see [code]GodotIapWrapper.PurchaseFlow[/code]). Create one per signed-in
## account, and dispose it when the account changes. On Apple platforms a
## listening flow turns StoreKit replays on, so [signal purchase_updated] carries
## them too.
##
## [codeblock]
## var flow = GodotIapPlugin.create_purchase_flow({
##     "confirm_with_backend": GodotIapPlugin.confirm_with_iapkit({"api_key": key, "grant": grant}),
##     "is_consumable": func(product_id): return product_id in CONSUMABLES,
## })
## flow.purchase_processed.connect(_on_purchase_processed)
## await flow.recover_purchases()
## [/codeblock]
##
## See: https://kit.openiap.dev/docs/purchase-flow
func create_purchase_flow(options: Dictionary) -> PurchaseFlow:
	var store_options := {
		"finish_transaction": _finish_for_flow,
		"get_available_purchases": func() -> Variant: return _purchase_dicts(await get_available_purchases_result()),
		# Off iOS a pending list would hide unacknowledged Android purchases.
		"get_pending_transactions_ios": _pending_transaction_dicts_ios if _is_apple() else null,
		"listen_for_purchases": _listen_for_purchases,
		"was_requested": _take_requested,
	}
	return _SdkPurchaseFlow.new(store_options.merged(options, true), func() -> void: _requested_skus.clear())


## Confirms purchases with IAPKit from the app, for apps without a backend:
## pass it as [code]confirm_with_backend[/code].
## [param options]: [code]api_key[/code], a publishable key, safe to ship;
## [code]base_url[/code], a self-hosted or local IAPKit origin;
## [code]amazon: {sandbox, expected_environment, verified_product_id(product_id)}[/code]:
## [code]sandbox[/code] selects RVS Cloud Sandbox; [code]expected_environment[/code]
## is exactly [code]"Sandbox"[/code] or [code]"Production"[/code]. LAT uses false
## with "Sandbox"; null keeps the routing-based default. The product mapper
## returns the parent SKU RVS reports a subscription term under;
## [code]verify_as(purchase)[/code], the IAPKit store that verifies a community
## store's evidence; [code]grant(purchase, is_consumable)[/code], which gives the
## user what they bought before the flow finishes (and so consumes) it, then
## returns [code]true[/code]; any other answer, a script error included, fails
## the confirmation. Grant is required for consumables and must be idempotent
## per purchase id: after a crash the same purchase is confirmed again.
func confirm_with_iapkit(options: Dictionary) -> Callable:
	var verify := func(props: Dictionary) -> Dictionary:
		var result = await verify_purchase_with_provider(props)
		return result.to_dict() if result != null else {}
	return _PurchaseConfirmers.create_iapkit_confirmation(verify, options)


## Confirms App Store purchases on the device, for an app with neither a backend
## nor IAPKit: StoreKit verified a transaction it lists as unfinished, or for a
## restore in its verified history. Credit consumables in [code]grant[/code],
## which runs before the purchase is consumed.
func confirm_on_device_ios(options := {}) -> Callable:
	return _PurchaseConfirmers.create_device_confirmation_ios(_pending_transaction_dicts_ios, options, _transaction_history_dicts_ios)


func _pending_transaction_dicts_ios() -> Variant:
	return _purchase_dicts(await _get_pending_transactions_ios_result())


func _transaction_history_dicts_ios() -> Variant:
	return _purchase_dicts(await get_available_purchases_result({"onlyIncludeActiveItemsIOS": false}))


# Keeps the store's reason, which a VoidResult drops.
func _finish_for_flow(purchase: Dictionary, is_consumable: bool) -> Variant:
	var result := await _finish_and_notify(purchase, is_consumable)
	if result.get("success", false):
		return result
	return PurchaseFlow.Failure.new(String(result.get("error", "Failed to finish the transaction")))


func _purchase_dicts(result: Dictionary) -> Variant:
	if not result.get("success", false):
		return PurchaseFlow.Failure.new(String(result.get("error", "The store did not list purchases")))
	return result.purchases.map(func(purchase): return purchase.to_dict())


func _listen_for_purchases(on_purchase: Callable) -> Callable:
	# A signal connection does not keep the flow alive, so the wrapper holds it until dispose.
	_listening_flows.append(on_purchase.get_object())
	_listening_flow_count += 1
	# Only the first flow changes the native listener.
	if _listening_flow_count == 1:
		_apply_purchase_updated_listener_options_apple()
	purchase_updated.connect(on_purchase)
	return func() -> void:
		purchase_updated.disconnect(on_purchase)
		_listening_flows.erase(on_purchase.get_object())
		_listening_flow_count -= 1
		if _listening_flow_count == 0:
			_apply_purchase_updated_listener_options_apple()


# A failed or cancelled purchase ends what the user asked for; other operations tag a method.
# A refused double tap ends only a refused request, always the newest left: the purchase in flight
# is older than every request refused behind it.
func _forget_requests_on_error(error: Dictionary) -> void:
	if error.has("method") or _in_request_call:
		return
	if error.get("code") != Types.ERROR_CODE_VALUES[Types.ErrorCode.PURCHASE_IN_PROGRESS]:
		_requested_skus.clear()
		_request_unmarks.clear()
	elif not _request_unmarks.is_empty():
		_request_unmarks.pop_back().call()


# Returns the undo for a request that fails, which removes only this request's marks.
func _mark_requested(skus: Array) -> Callable:
	var marked := {}
	for sku in skus:
		marked[sku] = true
	# Distinct among the marks it joins, so the undo removes only its own.
	var now := Time.get_unix_time_from_system() * 1000.0
	while marked.keys().any(func(sku) -> bool: return _requested_skus.get(sku, []).has(now)):
		now += 1.0
	for sku in marked:
		var live: Array = _requested_skus.get(sku, [])
		live.append(now)
		_requested_skus[sku] = live
	return func() -> void:
		for sku in marked:
			var live: Array = _requested_skus.get(sku, [])
			live.erase(now)
			if live.is_empty():
				_requested_skus.erase(sku)


# A purchase made after the app asked for it, or a plan change to what it asked for; clears the mark.
func _take_requested(purchase: Dictionary) -> bool:
	var live: Array = _requested_skus.get(purchase.get("productId"), [])
	var asked_at = null if live.is_empty() else live[0]
	var bought_at = purchase.get("transactionDate")
	var delivery := "%s@%s" % [purchase.get("id"), bought_at]
	var bought: bool = asked_at != null and (bought_at is int or bought_at is float) \
		and not _answered_purchases.has(delivery) \
		and bought_at >= asked_at - PURCHASE_REQUEST_CLOCK_SKEW_MS and _take_mark(purchase.productId)
	if bought:
		_answered_purchases[delivery] = true
	var changed := false
	var change = purchase.get("pendingPurchaseUpdateAndroid")
	if change is Dictionary:
		# A plan change within the same product answers one request, not two.
		var targets := {}
		for product_id in change.get("products", []):
			if not (bought and product_id == purchase.productId):
				targets[product_id] = true
		for product_id in targets:
			changed = _take_mark(product_id) or changed
	return bought or changed


# Removes the oldest live mark for the SKU, which the matching purchase answers.
func _take_mark(sku: String) -> bool:
	if not _requested_skus.has(sku):
		return false
	var live: Array = _requested_skus[sku]
	live.pop_front()
	if live.is_empty():
		_requested_skus.erase(sku)
	return true


# ==========================================
# iOS-Specific (OpenIAP)
# ==========================================

## Sync with App Store (iOS only).
## @return bool - true if the sync request completed successfully
##
## See: https://openiap.dev/docs/apis/ios/sync-ios
func sync_ios() -> bool:
	if not (_native_plugin and _platform == "iOS"):
		return false
	# AppStore.sync() can show a sign-in sheet, as in restore_purchases().
	var payload = await _call_native_async("syncIOS", [], _apple_async_ui_timeout_seconds)
	return payload.get("success", false)

## Clear pending transactions from the StoreKit payment queue (iOS only).
## @return bool - true if pending transactions were cleared successfully
##
## See: https://openiap.dev/docs/apis/ios/clear-transaction-ios
func clear_transaction_ios() -> bool:
	if not (_native_plugin and _platform == "iOS"):
		return false
	var payload = await _call_native_async("clearTransactionIOS")
	return payload.get("success", false)

## Get verified unfinished transactions on iOS and macOS.
## @return Array[Types.PurchaseIOS]
##
## See: https://openiap.dev/docs/apis/ios/get-pending-transactions-ios
func get_pending_transactions_ios() -> Array:
	var result := await _get_pending_transactions_ios_result()
	return result.get("purchases", [])


# Keeps a failed read apart from an empty list, which purchase recovery needs.
func _get_pending_transactions_ios_result() -> Dictionary:
	if not (_native_plugin and _is_apple()):
		return {"success": false, "code": "feature-not-supported", "error": "Pending transactions need the Apple native plugin"}
	var payload = await _call_native_async("getPendingTransactionsIOS")
	var transactions = JSON.parse_string(payload.get("transactionsJson", "[]")) if payload.get("success", false) else null
	if not transactions is Array:
		return {
			"success": false,
			"code": String(payload.get("code", "billing-response-json-parse-error")),
			"error": String(payload.get("error", "Failed to get pending transactions")),
		}
	var purchases: Array = []
	for tx in transactions:
		if tx is Dictionary:
			var purchase = Types.PurchaseIOS.from_dict(tx)
			if purchase == null:
				_log_dropped_purchase(tx)
				continue
			purchases.append(purchase)
	return {"success": true, "purchases": purchases}

## Get all transactions including finished consumables (iOS only).
## Requires SKIncludeConsumableInAppPurchaseHistory Info.plist key for finished consumables (iOS 18+).
## @return Array of Types.PurchaseIOS
##
## See: https://openiap.dev/docs/apis/ios/get-all-transactions-ios
func get_all_transactions_ios() -> Array:
	var purchases: Array = []
	if _native_plugin and _platform == "iOS":
		var payload = await _call_native_async("getAllTransactionsIOS")
		if payload.get("success", false):
			var transactions_json = payload.get("transactionsJson", "[]")
			var transactions = JSON.parse_string(transactions_json)
			if transactions is Array:
				for tx in transactions:
					if tx is Dictionary:
						var purchase = Types.PurchaseIOS.from_dict(tx)
						if purchase == null:
							_log_dropped_purchase(tx)
							continue
						purchases.append(purchase)
	return purchases

## Show manage subscriptions UI (iOS only).
## @return Array[Types.PurchaseIOS] - changed purchases
##
## See: https://openiap.dev/docs/apis/ios/show-manage-subscriptions-ios
func show_manage_subscriptions_ios() -> Array:
	var purchases: Array = []
	if _native_plugin and _platform == "iOS":
		var payload = await _call_native_async(
			"showManageSubscriptionsIOS", [], _apple_async_ui_timeout_seconds
		)
		if payload.get("success", false):
			var purchases_json = payload.get("purchasesJson", "[]")
			var parsed = JSON.parse_string(purchases_json)
			if parsed is Array:
				for p in parsed:
					if p is Dictionary:
						var purchase = Types.PurchaseIOS.from_dict(p)
						if purchase == null:
							_log_dropped_purchase(p)
							continue
						purchases.append(purchase)
	return purchases

## Begin refund request (iOS only).
## @param product_id: String - the product ID to request refund for
## @return String - refund request status, or empty string on failure
##
## See: https://openiap.dev/docs/apis/ios/begin-refund-request-ios
func begin_refund_request_ios(product_id: String) -> String:
	if not (_native_plugin and _platform == "iOS"):
		return ""
	var payload = await _call_native_async(
		"beginRefundRequestIOS", [product_id], _apple_async_ui_timeout_seconds
	)
	if payload.get("success", false):
		return payload.get("status", "")
	return ""

## Get current entitlement for a product (iOS only).
## @param sku: String - product SKU
## @return Types.PurchaseIOS or null
##
## See: https://openiap.dev/docs/apis/ios/current-entitlement-ios
func current_entitlement_ios(sku: String) -> Variant:
	if _native_plugin and _platform == "iOS":
		var payload = await _call_native_async("currentEntitlementIOS", [sku])
		if payload.get("success", false):
			var purchase_json = payload.get("purchaseJson", "null")
			if purchase_json != "null":
				var parsed = JSON.parse_string(purchase_json)
				if parsed is Dictionary:
					var purchase = Types.PurchaseIOS.from_dict(parsed)
					if purchase == null:
						_log_dropped_purchase(parsed)
					return purchase
	return null

## Get the latest transaction for a product (iOS only).
## @param sku: String - product SKU
## @return Types.PurchaseIOS or null
##
## See: https://openiap.dev/docs/apis/ios/latest-transaction-ios
func latest_transaction_ios(sku: String) -> Variant:
	if _native_plugin and _platform == "iOS":
		var payload = await _call_native_async("latestTransactionIOS", [sku])
		if payload.get("success", false):
			var purchase_json = payload.get("purchaseJson", "null")
			if purchase_json != "null":
				var parsed = JSON.parse_string(purchase_json)
				if parsed is Dictionary:
					var purchase = Types.PurchaseIOS.from_dict(parsed)
					if purchase == null:
						_log_dropped_purchase(parsed)
					return purchase
	return null

## Get app transaction (iOS 16+).
## @return Types.AppTransaction or null
##
## See: https://openiap.dev/docs/apis/ios/get-app-transaction-ios
func get_app_transaction_ios() -> Variant:
	if _native_plugin and _platform == "iOS":
		var payload = await _call_native_async("getAppTransactionIOS")
		if payload.get("success", false):
			var app_transaction_json = payload.get("appTransactionJson", "{}")
			var app_transaction = JSON.parse_string(app_transaction_json)
			if app_transaction is Dictionary:
				return Types.AppTransaction.from_dict(app_transaction)
	return null

## Get subscription status (iOS only).
## @param sku: String - product SKU
## @return Array[Types.SubscriptionStatusIOS]
##
## See: https://openiap.dev/docs/apis/ios/subscription-status-ios
func subscription_status_ios(sku: String) -> Array:
	var statuses: Array = []
	if _native_plugin and _platform == "iOS":
		var payload = await _call_native_async("subscriptionStatusIOS", [sku])
		if payload.get("success", false):
			var statuses_json = payload.get("statusesJson", "[]")
			var parsed = JSON.parse_string(statuses_json)
			if parsed is Array:
				for s in parsed:
					if s is Dictionary:
						statuses.append(Types.SubscriptionStatusIOS.from_dict(s))
	return statuses

## Check if eligible for intro offer (iOS only).
## @param group_id: String - subscription group ID
## @return bool - true if eligible for introductory offer
##
## See: https://openiap.dev/docs/apis/ios/is-eligible-for-intro-offer-ios
func is_eligible_for_intro_offer_ios(group_id: String) -> bool:
	if _native_plugin and _platform == "iOS":
		var payload = await _call_native_async("isEligibleForIntroOfferIOS", [group_id])
		return payload.get("success", false) and payload.get("isEligible", false)
	return false

## Whether this device allows purchases; false while Screen Time or MDM blocks them.
## Needs no connection. Returns false off iOS and macOS without checking.
##
## See: https://openiap.dev/docs/apis/ios/can-make-payments-ios
func can_make_payments_ios() -> bool:
	if _native_plugin and _is_apple():
		var payload = await _call_native_async("canMakePaymentsIOS")
		return payload.get("success", false) and payload.get("canMakePayments", false)
	return false

## Get promoted product (iOS only).
## @return Types.ProductIOS or null
##
## See: https://openiap.dev/docs/apis/ios/get-promoted-product-ios
func get_promoted_product_ios() -> Variant:
	if _native_plugin and _platform == "iOS":
		var payload = await _call_native_async("getPromotedProductIOS")
		if payload.get("success", false):
			var product_json = payload.get("productJson", "null")
			if product_json != "null":
				var parsed = JSON.parse_string(product_json)
				if parsed is Dictionary:
					return Types.ProductIOS.from_dict(parsed)
	return null

## Check if can present external purchase notice (iOS 17.4+).
## @return bool - true if external purchase notice can be presented
##
## See: https://openiap.dev/docs/apis/ios/can-present-external-purchase-notice-ios
## @deprecated: Use is_external_purchase_link_available instead. Scheduled for removal in client protocol 2.0.0.
func can_present_external_purchase_notice_ios() -> bool:
	if _native_plugin and _platform == "iOS":
		var payload = await _call_native_async("canPresentExternalPurchaseNoticeIOS")
		return payload.get("success", false) and payload.get("canPresent", false)
	return false

## Present external purchase notice sheet (iOS 17.4+).
## @return Types.ExternalPurchaseNoticeResultIOS
##
## See: https://openiap.dev/docs/apis/ios/present-external-purchase-notice-sheet-ios
## @deprecated: Use open_external_purchase_link instead. Scheduled for removal in client protocol 2.0.0.
func present_external_purchase_notice_sheet_ios() -> Variant:
	# A failure must never read as CONTINUE, the enum's zero value.
	var failed = Types.ExternalPurchaseNoticeResultIOS.new()
	failed.result = Types.ExternalPurchaseNoticeAction.DISMISSED
	if not (_native_plugin and _platform == "iOS"):
		failed.error = "External purchase notice requires the iOS native plugin"
		_purchase_failure("not-prepared" if _platform == "iOS" else "feature-not-supported", failed.error, {"method": "presentExternalPurchaseNoticeSheetIOS"})
		return failed
	var payload = await _call_native_async(
		"presentExternalPurchaseNoticeSheetIOS", [], _apple_async_ui_timeout_seconds
	)
	if payload.get("success", false):
		var decoded = JSON.parse_string(payload.get("resultJson", "{}"))
		if decoded is Dictionary:
			var notice = Types.ExternalPurchaseNoticeResultIOS.from_dict(decoded)
			if notice != null:
				return notice
		payload = {"code": "billing-response-json-parse-error", "error": "Invalid external purchase notice result"}
	failed.error = String(payload.get("error", "External purchase notice failed"))
	_purchase_failure(String(payload.get("code", "service-error")), failed.error, {"method": "presentExternalPurchaseNoticeSheetIOS"})
	return failed

## Present external purchase link.
## @param url: String - external purchase URL
## @return Types.ExternalPurchaseLinkResultIOS
##
## See: https://openiap.dev/docs/apis/ios/present-external-purchase-link-ios
## @deprecated: Use open_external_purchase_link instead. Scheduled for removal in client protocol 2.0.0.
func present_external_purchase_link_ios(url: String) -> Variant:
	if _native_plugin and _platform == "iOS":
		var payload = await _call_native_async(
			"presentExternalPurchaseLinkIOS", [url], _apple_async_ui_timeout_seconds
		)
		if payload.get("success", false):
			var decoded = JSON.parse_string(payload.get("resultJson", "{}"))
			if decoded is Dictionary:
				return Types.ExternalPurchaseLinkResultIOS.from_dict(decoded)
	var default_result = Types.ExternalPurchaseLinkResultIOS.new()
	return default_result

## Get receipt data (iOS only).
## @return String - receipt data as base64
##
## See: https://openiap.dev/docs/apis/ios/get-receipt-data-ios
func get_receipt_data_ios() -> String:
	if _native_plugin and _platform == "iOS":
		var payload = await _call_native_async("getReceiptDataIOS")
		if payload.get("success", false):
			return payload.get("receiptData", "")
	return ""

## Check if transaction is verified (iOS only).
## @param sku: String - product SKU
## @return bool - true if transaction is verified
##
## See: https://openiap.dev/docs/apis/ios/is-transaction-verified-ios
func is_transaction_verified_ios(sku: String) -> bool:
	if _native_plugin and _platform == "iOS":
		var payload = await _call_native_async("isTransactionVerifiedIOS", [sku])
		return payload.get("success", false) and payload.get("isVerified", false)
	return false

## Get transaction JWS (iOS only).
## @param sku: String - product SKU
## @return String - JWS representation of the transaction
##
## See: https://openiap.dev/docs/apis/ios/get-transaction-jws-ios
func get_transaction_jws_ios(sku: String) -> String:
	if _native_plugin and _platform == "iOS":
		var payload = await _call_native_async("getTransactionJwsIOS", [sku])
		if payload.get("success", false):
			return payload.get("jws", "")
	return ""

## Await the completion matching the native method and request token.
func _await_products_fetched_for(
	method: String,
	request_id: String,
	timeout_seconds: float = -1.0
) -> Dictionary:
	var cache_key := _apple_async_result_key(method, request_id)
	if _apple_async_results.has(cache_key):
		var cached = _take_cached_apple_async_result(cache_key)
		_mark_apple_async_terminal(cache_key)
		return cached
	if _apple_async_terminal_keys.has(cache_key):
		return {
			"success": false,
			"code": "service-error",
			"error": "%s completion is no longer available" % method,
			"method": method,
			"requestId": request_id,
		}

	var waiter := AppleAsyncWaiter.new()
	_apple_async_waiters[cache_key] = waiter

	# `_on_products_fetched` can cache an immediate native completion before
	# the requestId-returning call finishes. Consume it after installing the
	# request-scoped waiter so neither ordering can lose the completion.
	if _apple_async_results.has(cache_key):
		var cached = _take_cached_apple_async_result(cache_key)
		_apple_async_waiters.erase(cache_key)
		_mark_apple_async_terminal(cache_key)
		return cached

	var effective_timeout := timeout_seconds
	if effective_timeout <= 0.0:
		effective_timeout = _apple_async_timeout_seconds
	# `create_timer` needs a live SceneTree. Outside it — during shutdown, or
	# before the autoload is attached — no timeout could ever fire, so waiting
	# here would reintroduce the unbounded wait this guard exists to prevent.
	var tree := get_tree()
	if tree == null:
		_apple_async_waiters.erase(cache_key)
		_mark_apple_async_terminal(cache_key)
		return {
			"success": false,
			"code": "not-prepared",
			"error": "%s cannot await a completion outside the scene tree" % method,
			"method": method,
			"requestId": request_id,
		}
	var timer := tree.create_timer(effective_timeout)
	var timeout_callback := func() -> void:
			_complete_apple_async_waiter(cache_key, {
				"success": false,
				"code": "service-timeout",
				"error": "%s timed out after %.1f seconds" % [method, effective_timeout],
				"method": method,
				"requestId": request_id,
			})
	waiter.arm_timeout(timer, timeout_callback)

	var payload = await waiter.completed
	_apple_async_waiters.erase(cache_key)
	_mark_apple_async_terminal(cache_key)
	if payload is Dictionary:
		return payload
	return {
		"success": false,
		"code": "service-error",
		"error": "%s returned an invalid completion" % method,
	}


func _complete_apple_async_waiter(cache_key: String, payload: Dictionary) -> void:
	if not _apple_async_waiters.has(cache_key):
		return
	var waiter = _apple_async_waiters[cache_key]
	if waiter is AppleAsyncWaiter:
		waiter.complete(payload)


func _cancel_pending_apple_async(
	code: String,
	message: String,
	excluded_method: String = ""
) -> void:
	_apple_async_cancellation_generation += 1
	for cache_key in _apple_async_waiters.keys():
		if not excluded_method.is_empty() \
			and String(cache_key).begins_with("%s:" % excluded_method):
			continue
		_complete_apple_async_waiter(String(cache_key), {
			"success": false,
			"code": code,
			"error": message,
		})


func _cache_apple_async_result(cache_key: String, payload: Dictionary) -> void:
	if not _apple_async_results.has(cache_key):
		_apple_async_result_order.append(cache_key)
	_apple_async_results[cache_key] = payload
	while _apple_async_result_order.size() > APPLE_ASYNC_RESULT_CACHE_LIMIT:
		var oldest := _apple_async_result_order.pop_front()
		_apple_async_results.erase(oldest)
		_mark_apple_async_terminal(oldest)


func _take_cached_apple_async_result(cache_key: String) -> Dictionary:
	var payload = _apple_async_results.get(cache_key, {})
	_apple_async_results.erase(cache_key)
	_apple_async_result_order.erase(cache_key)
	if payload is Dictionary:
		return payload
	return {}


func _mark_apple_async_terminal(cache_key: String) -> void:
	if not _apple_async_terminal_keys.has(cache_key):
		_apple_async_terminal_keys[cache_key] = true
		_apple_async_terminal_order.append(cache_key)
	while _apple_async_terminal_order.size() > APPLE_ASYNC_TERMINAL_CACHE_LIMIT:
		var oldest := _apple_async_terminal_order.pop_front()
		_apple_async_terminal_keys.erase(oldest)

## Dispatch a native method that returns a pending request token, then
## await its method/requestId-tagged completion. Native completions are cached
## by `_on_products_fetched` so a very fast Swift Task cannot emit before this
## coroutine installs its signal waiter and get lost.
func _call_native_async(
	method: String,
	args: Array = [],
	timeout_seconds: float = -1.0
) -> Dictionary:
	if not _native_plugin:
		return {
			"success": false,
			"code": "not-prepared",
			"error": "Native plugin is unavailable",
		}
	var cancellation_generation := _apple_async_cancellation_generation
	var pending = _native_plugin.callv(method, args)
	var request_id = _parse_request_id(pending)
	if request_id.is_empty():
		if pending is String:
			var immediate = JSON.parse_string(pending)
			if immediate is Dictionary:
				return immediate
		return {
			"success": false,
			"code": "service-error",
			"error": "%s did not return a requestId" % method,
		}
	if method != "endConnection" \
		and cancellation_generation != _apple_async_cancellation_generation:
		var cache_key := _apple_async_result_key(method, request_id)
		_take_cached_apple_async_result(cache_key)
		_mark_apple_async_terminal(cache_key)
		return {
			"success": false,
			"code": "service-disconnected",
			"error": "The store disconnected before %s could start waiting" % method,
		}
	return await _await_products_fetched_for(method, request_id, timeout_seconds)

func _apple_async_result_key(method: String, request_id: String) -> String:
	return "%s:%s" % [method, request_id]

## Extract the native `requestId` token from the synchronous "pending" JSON
## returned by a GDExtension @Callable, or empty string if missing.
func _parse_request_id(pending_json) -> String:
	if pending_json is String:
		var decoded = JSON.parse_string(pending_json)
		if decoded is Dictionary:
			return String(decoded.get("requestId", ""))
	return ""

## ExternalPurchaseCustomLink: check eligibility (iOS 18.1+).
## Kicks off the native async check and awaits the next `products_fetched`
## emit tagged with method == "isEligibleForExternalPurchaseCustomLinkIOS";
## returns false on any error.
## @return bool true if the current context can show external purchase custom link
##
## See: https://openiap.dev/docs/apis/ios/is-eligible-for-external-purchase-custom-link-ios
## @deprecated: Use is_external_purchase_link_available instead. Scheduled for removal in client protocol 2.0.0.
func is_eligible_for_external_purchase_custom_link_ios() -> bool:
	if not (_native_plugin and _platform == "iOS"):
		return false
	var payload = await _call_native_async("isEligibleForExternalPurchaseCustomLinkIOS")
	if payload.get("success", false):
		return bool(payload.get("eligible", false))
	return false

## ExternalPurchaseCustomLink: request a token for Apple reporting (iOS 18.1+).
## Kicks off the native async request and awaits the next `products_fetched`
## emit tagged with method == "getExternalPurchaseCustomLinkTokenIOS".
## Returns null on error or on unsupported platforms (i.e. iOS < 18.1).
## @param token_type: String "acquisition", "services", "in-app", or "link-out"
## @return Variant Types.ExternalPurchaseCustomLinkTokenResultIOS or null
##
## See: https://openiap.dev/docs/apis/ios/get-external-purchase-custom-link-token-ios
func get_external_purchase_custom_link_token_ios(token_type: String) -> Variant:
	if not (_native_plugin and _platform == "iOS"):
		return null
	var payload = await _call_native_async("getExternalPurchaseCustomLinkTokenIOS", [token_type])
	if payload.get("success", false):
		var payload_json = payload.get("resultJson", "")
		var decoded = JSON.parse_string(payload_json)
		if decoded is Dictionary:
			return Types.ExternalPurchaseCustomLinkTokenResultIOS.from_dict(decoded)
	return null

## ExternalPurchaseCustomLink: show the disclosure notice sheet (iOS 18.1+).
## Kicks off the native async UI and awaits the next `products_fetched` emit
## tagged with method == "showExternalPurchaseCustomLinkNoticeIOS". Returns
## null on error.
## @param notice_type: String "browser"
## @return Variant Types.ExternalPurchaseCustomLinkNoticeResultIOS or null
##
## See: https://openiap.dev/docs/apis/ios/show-external-purchase-custom-link-notice-ios
func show_external_purchase_custom_link_notice_ios(notice_type: String) -> Variant:
	if not (_native_plugin and _platform == "iOS"):
		return null
	var payload = await _call_native_async(
		"showExternalPurchaseCustomLinkNoticeIOS",
		[notice_type],
		_apple_async_ui_timeout_seconds
	)
	if payload.get("success", false):
		var payload_json = payload.get("resultJson", "")
		var decoded = JSON.parse_string(payload_json)
		if decoded is Dictionary:
			return Types.ExternalPurchaseCustomLinkNoticeResultIOS.from_dict(decoded)
	return null

# ==========================================
# Android-Specific (OpenIAP)
# ==========================================

## Acknowledge a purchase (Android only, for non-consumables).
## @param purchase_token: String - the purchase token to acknowledge
## @return bool - true if the purchase was acknowledged successfully
##
## See: https://openiap.dev/docs/apis/android/acknowledge-purchase-android
func acknowledge_purchase_android(purchase_token: String) -> bool:
	var result = _acknowledge_purchase_android_raw(purchase_token)
	return result.get("success", false)

## Internal: Acknowledge purchase raw
func _acknowledge_purchase_android_raw(purchase_token: String) -> Dictionary:
	_log("_acknowledge_purchase_android_raw tokenPresent=%s" % (not purchase_token.is_empty()))
	if _native_plugin and _platform == "Android":
		_log("Calling acknowledgePurchaseAndroid...")
		var result_json = _native_plugin.call("acknowledgePurchaseAndroid", purchase_token)
		var result = JSON.parse_string(result_json)
		if result is Dictionary:
			return result
	return { "success": false, "error": "Not available" }

## Consume a purchase (Android only, for consumables).
## @param purchase_token: String - the purchase token to consume
## @return bool - true if the purchase was consumed successfully
##
## See: https://openiap.dev/docs/apis/android/consume-purchase-android
func consume_purchase_android(purchase_token: String) -> bool:
	var result = _consume_purchase_android_raw(purchase_token)
	return result.get("success", false)

## Internal: Consume purchase raw
func _consume_purchase_android_raw(purchase_token: String) -> Dictionary:
	_log("_consume_purchase_android_raw tokenPresent=%s" % (not purchase_token.is_empty()))
	if _native_plugin and _platform == "Android":
		_log("Calling consumePurchaseAndroid...")
		var result_json = _native_plugin.call("consumePurchaseAndroid", purchase_token)
		var result = JSON.parse_string(result_json)
		if result is Dictionary:
			return result
	return { "success": false, "error": "Not available" }

## Check if a billing program is available (Android 8.2.0+).
## @param billing_program: Types.BillingProgramAndroid - billing program enum value
## @return Types.BillingProgramAvailabilityResultAndroid
##
## See: https://openiap.dev/docs/apis/android/is-billing-program-available-android
func is_billing_program_available_android(billing_program) -> Variant:
	if _native_plugin and _platform == "Android":
		var raw_program = _billing_program_to_raw(billing_program)
		var result_json = _native_plugin.call("isBillingProgramAvailableAndroid", raw_program)
		var result = JSON.parse_string(result_json)
		if result is Dictionary:
			if not _report_billing_program_error("isBillingProgramAvailableAndroid", result):
				return Types.BillingProgramAvailabilityResultAndroid.from_dict(result)
	var default_result = Types.BillingProgramAvailabilityResultAndroid.new()
	default_result.is_available = false
	default_result.billing_program = billing_program
	return default_result

func _billing_program_to_raw(billing_program) -> Variant:
	if typeof(billing_program) == TYPE_INT and Types.BILLING_PROGRAM_ANDROID_VALUES.has(billing_program):
		return Types.BILLING_PROGRAM_ANDROID_VALUES[billing_program]
	return billing_program

func _developer_billing_type_to_raw(developer_billing_type) -> Variant:
	if typeof(developer_billing_type) == TYPE_INT and Types.DEVELOPER_BILLING_TYPE_ANDROID_VALUES.has(developer_billing_type):
		return Types.DEVELOPER_BILLING_TYPE_ANDROID_VALUES[developer_billing_type]
	return developer_billing_type

## Fetch Play Billing assets and loyalty text for developer-rendered Billing Choice screens (Android 9.1.0+).
## @param params: Types.GetBillingChoiceInfoParamsAndroid - Billing Choice info parameters
## @return Types.BillingChoiceInfoAndroid
##
## See: https://openiap.dev/docs/apis/android/get-billing-choice-info-android
func get_billing_choice_info_android(params) -> Variant:
	if _native_plugin and _platform == "Android":
		var params_json = JSON.stringify(params.to_dict())
		var result_json = _native_plugin.call("getBillingChoiceInfoAndroid", params_json)
		var result = JSON.parse_string(result_json)
		if result is Dictionary and not _report_billing_program_error("getBillingChoiceInfoAndroid", result):
			return Types.BillingChoiceInfoAndroid.from_dict(result)
	return Types.BillingChoiceInfoAndroid.new()

## Launch external link (Android 8.2.0+).
## @param params: Types.LaunchExternalLinkParamsAndroid - external link parameters
## @return bool - true if the external link flow was accepted/launched
##
## See: https://openiap.dev/docs/apis/android/launch-external-link-android
func launch_external_link_android(params) -> bool:
	if _native_plugin and _platform == "Android":
		var params_json = JSON.stringify(params.to_dict())
		var result_json = _native_plugin.call("launchExternalLinkAndroid", params_json)
		var result = JSON.parse_string(result_json)
		if result is Dictionary and not _report_billing_program_error("launchExternalLinkAndroid", result):
			return bool(result.get("launched", result.get("success", false)))
	return false

## Create billing program reporting details (Android 8.2.0+).
## @param billing_program: Types.BillingProgramAndroid - billing program enum value
## @param developer_billing_type: Types.DeveloperBillingTypeAndroid or null
## @return Types.BillingProgramReportingDetailsAndroid
##
## See: https://openiap.dev/docs/apis/android/create-billing-program-reporting-details-android
func create_billing_program_reporting_details_android(billing_program, developer_billing_type = null) -> Variant:
	if _native_plugin and _platform == "Android":
		var raw_program = _billing_program_to_raw(billing_program)
		var result_json: String
		if developer_billing_type == null:
			result_json = _native_plugin.call("createBillingProgramReportingDetailsAndroid", raw_program)
		else:
			result_json = _native_plugin.call("createBillingProgramReportingDetailsAndroidWithType", JSON.stringify({
				"billingProgram": raw_program,
				"developerBillingType": _developer_billing_type_to_raw(developer_billing_type)
			}))
		var result = JSON.parse_string(result_json)
		if result is Dictionary:
			if not _report_billing_program_error("createBillingProgramReportingDetailsAndroid", result):
				return Types.BillingProgramReportingDetailsAndroid.from_dict(result)
	var default_result = Types.BillingProgramReportingDetailsAndroid.new()
	default_result.billing_program = billing_program
	return default_result

func _report_billing_program_error(method: String, result: Dictionary) -> bool:
	if result.get("success", true):
		return false
	_purchase_failure(String(result.get("code", "service-error")), String(result.get("error", "Billing program request failed")), {"method": method})
	return true

## Show Google's mandatory information dialog before a developer-rendered,
## in-app Billing Choice screen (Android 9.1.0+).
## @param params: Types.BillingProgramInformationDialogParamsAndroid
## @return Types.BillingResultAndroid
##
## See: https://openiap.dev/docs/apis/android/show-billing-program-information-dialog-android
func show_billing_program_information_dialog_android(params) -> Variant:
	return _show_billing_dialog_android("showBillingProgramInformationDialogAndroid", params)

## Show the Google Play Alternative Billing Only notice before checkout.
## @return Types.BillingResultAndroid
##
## See: https://openiap.dev/docs/apis/android/show-alternative-billing-only-information-dialog-android
func show_alternative_billing_only_information_dialog_android() -> Variant:
	return _show_billing_dialog_android("showAlternativeBillingOnlyInformationDialogAndroid")

func _show_billing_dialog_android(method: String, params = null) -> Variant:
	# A failure must never read as response code 0 (OK); 6 is Play's ERROR.
	var failed = Types.BillingResultAndroid.new()
	failed.response_code = 6
	if not (_native_plugin and _platform == "Android"):
		failed.debug_message = "The billing information dialog requires the Android native plugin"
		_purchase_failure("not-prepared" if _platform == "Android" else "feature-not-supported", failed.debug_message, {"method": method})
		return failed
	var result_json = _native_plugin.call(method) if params == null else _native_plugin.call(method, JSON.stringify(params.to_dict()))
	var result = JSON.parse_string(result_json)
	if not result is Dictionary:
		result = {"code": "billing-response-json-parse-error", "error": "Invalid billing information dialog result"}
	if result.get("success", false):
		return Types.BillingResultAndroid.from_dict(result)
	failed.debug_message = String(result.get("error", "The billing information dialog failed"))
	_purchase_failure(String(result.get("code", "service-error")), failed.debug_message, {"method": method})
	return failed

## Show Play Billing in-app messages (Android).
## @param params: Types.InAppMessageParamsAndroid or null
## @return Types.InAppMessageResultAndroid
##
## See: https://openiap.dev/docs/apis/android/show-in-app-messages-android
func show_in_app_messages_android(params = null) -> Variant:
	if _native_plugin and _platform == "Android":
		var params_dict = params.to_dict() if params != null and params is Object and params.has_method("to_dict") else {}
		var result_json = _native_plugin.call("showInAppMessagesAndroid", JSON.stringify(params_dict))
		var result = JSON.parse_string(result_json)
		if result is Dictionary and not _report_billing_program_error("showInAppMessagesAndroid", result):
			return Types.InAppMessageResultAndroid.from_dict(result)
	var default_result = Types.InAppMessageResultAndroid.new()
	default_result.response_code = Types.InAppMessageResponseCodeAndroid.NO_ACTION_NEEDED
	return default_result

## Get the package name (Android only).
## @return String - Android package name
func get_package_name_android() -> String:
	if _native_plugin and _platform == "Android":
		return _native_plugin.call("getPackageNameAndroid")
	return ""

# ==========================================
# Deep Link (OpenIAP Mutation)
# ==========================================

## Open subscription management deep link.
## @param options: Types.DeepLinkOptions or null - optional deep link configuration
## @return Types.VoidResult
##
## See: https://openiap.dev/docs/apis/deep-link-to-subscriptions
func deep_link_to_subscriptions(options = null) -> Variant:
	var opts = options if options != null else Types.DeepLinkOptions.new()
	if _native_plugin and _platform == "Android":
		var android_options_json = JSON.stringify(opts.to_dict())
		var android_result_json = _native_plugin.call("deepLinkToSubscriptions", android_options_json)
		var android_result = JSON.parse_string(android_result_json)
		if android_result is Dictionary:
			return Types.VoidResult.from_dict(android_result)
	elif _native_plugin and _is_apple():
		var apple_options_json = JSON.stringify(opts.to_dict())
		var apple_payload = await _call_native_async("deepLinkToSubscriptions", [apple_options_json])
		return Types.VoidResult.from_dict(apple_payload)
	elif _is_apple():
		# Apple: Open App Store subscription management URL
		var apple_fallback_result = Types.VoidResult.new()
		apple_fallback_result.success = OS.shell_open(
			"https://apps.apple.com/account/subscriptions"
		) == OK
		return apple_fallback_result
	elif _platform == "Android":
		# Android: Open Play Store subscription management URL
		var subscription_url := "https://play.google.com/store/account/subscriptions"
		var sku = opts.sku_android if opts.sku_android else ""
		var package_name = opts.package_name_android if opts.package_name_android else get_package_name_android()
		if not sku.is_empty() and not package_name.is_empty():
			var encoded_sku = sku.uri_encode()
			var encoded_package = package_name.uri_encode()
			subscription_url += "?sku=%s&package=%s" % [encoded_sku, encoded_package]
		var android_fallback_result = Types.VoidResult.new()
		android_fallback_result.success = OS.shell_open(subscription_url) == OK
		return android_fallback_result
	var unavailable_result = Types.VoidResult.new()
	unavailable_result.success = false
	return unavailable_result

## Verify app acquisition; send integrity_token_android to your backend.
func verify_app_ownership(options = null) -> Variant:
	if not _native_plugin or not (_is_apple() or _platform == "Android"):
		return Types.AppOwnershipVerificationResult.from_dict({"status": "unknown", "reason": "unsupported", "storeId": "unknown"})
	var method := "verifyAppOwnership"
	var arguments := _as_dictionary(options)
	var apple_options := _as_dictionary(arguments.get("apple"))
	var timeout := _apple_async_ui_timeout_seconds if _is_apple() and apple_options.get("refresh") == true else 65.0
	var payload = await _call_native_async(method, [JSON.stringify(arguments)], timeout)
	payload["method"] = method
	if not payload.get("success", false):
		_purchase_failure(String(payload.get("code", "service-error")), String(payload.get("error", "App ownership verification failed")), payload)
		return null
	var parsed = JSON.parse_string(String(payload.get("ownershipJson", "")))
	if not parsed is Dictionary:
		_purchase_failure("purchase-verification-failed", "Invalid app ownership verification result", payload)
		return null
	var ownership = Types.AppOwnershipVerificationResult.from_dict(parsed)
	if ownership == null:
		_purchase_failure("purchase-verification-failed", "Invalid app ownership verification result", payload)
	return ownership

# ==========================================
# Offer Code Redemption (OpenIAP Mutation)
# ==========================================

## Open the platform offer/promo code redemption flow (cross-platform).
## Returns a purchase only when the store reports it immediately; otherwise null.
## Refresh get_available_purchases() on resume. Failures emit purchase_error.
## @return Types.PurchaseAndroid, Types.PurchaseIOS, or null
##
## See: https://openiap.dev/docs/apis/open-redeem-offer-code
func open_redeem_offer_code() -> Variant:
	var payload: Dictionary = {}
	if _platform == "Android":
		if not _native_plugin:
			if _shell_open.call("https://play.google.com/redeem") != OK:
				_purchase_failure("service-error", "Failed to open the Play redeem page", {"method": "openRedeemOfferCode"})
			return null
		var parsed = JSON.parse_string(_native_plugin.call("openRedeemOfferCode"))
		if parsed is Dictionary:
			payload = parsed
	elif _platform == "iOS":
		payload = await _call_native_async("openRedeemOfferCode", [], _apple_async_ui_timeout_seconds)
	else:
		payload = {"success": false, "code": "feature-not-supported", "error": "Offer code redemption is unsupported on this platform"}
	if not payload.get("success", false):
		_purchase_failure(
			String(payload.get("code", "service-error")),
			String(payload.get("error", "Failed to redeem offer code")),
			payload.merged({"method": "openRedeemOfferCode"})
		)
		return null
	var purchase_json = payload.get("purchaseJson", "")
	if purchase_json is String and not purchase_json.is_empty():
		var parsed = JSON.parse_string(purchase_json)
		if parsed is Dictionary:
			var purchase = Types.PurchaseAndroid.from_dict(_normalize_android_purchase_dict(parsed)) if _platform == "Android" else Types.PurchaseIOS.from_dict(parsed)
			if purchase == null:
				_log_dropped_purchase(parsed)
			return purchase
	return null

# ==========================================
# External Purchase Link (OpenIAP)
# ==========================================

## Whether this device and storefront may link out with [method open_external_purchase_link].
## Returns false when the store program is unavailable or the check fails.
##
## See: https://openiap.dev/docs/apis/is-external-purchase-link-available
func is_external_purchase_link_available() -> bool:
	if not (_is_apple() or _platform == "Android"):
		return false
	var payload = await _call_native_async("isExternalPurchaseLinkAvailable")
	return payload.get("success", false) and bool(payload.get("available", false))

## Show the store disclosure, then open [code]request.url[/code] once the user continues.
## Report [code]report_token[/code] from your server when the status is OPENED.
## Failures emit purchase_error and return null.
## @param request: Types.ExternalPurchaseLinkRequest
## @return Types.ExternalPurchaseLinkResult or null
##
## See: https://openiap.dev/docs/apis/open-external-purchase-link
func open_external_purchase_link(request) -> Variant:
	var method := "openExternalPurchaseLink"
	var payload: Dictionary = {"success": false, "code": "feature-not-supported", "error": "External purchase links are unsupported on this platform"}
	if _is_apple() or _platform == "Android":
		payload = await _call_native_async(method, [JSON.stringify(_as_dictionary(request))], _apple_async_ui_timeout_seconds)
	if payload.get("success", false):
		var parsed = JSON.parse_string(String(payload.get("resultJson", "")))
		if parsed is Dictionary:
			var result = Types.ExternalPurchaseLinkResult.from_dict(parsed)
			if result != null:
				return result
		payload = {"code": "billing-response-json-parse-error", "error": "Invalid external purchase link result"}
	_purchase_failure(
		String(payload.get("code", "service-error")),
		String(payload.get("error", "Failed to open the external purchase link")),
		{"method": method}
	)
	return null

# ==========================================
# Utility Functions
# ==========================================

## Get current platform
## Returns "Android", "iOS", "macOS", etc.
func get_platform() -> String:
	return _platform

## Check if running in no native plugin (no native plugin)
func is_stub_mode() -> bool:
	return _native_plugin == null

## Get the current store type
## Returns Types.IapStore enum value
func get_store() -> Variant:
	if _platform == "Android":
		if _has_feature.call("openiap_store_provider"):
			return Types.IapStore.UNKNOWN
		# Every store is an Android build; the export tags the one it linked.
		if _has_feature.call(AndroidStore.store_feature("horizon")):
			return Types.IapStore.HORIZON
		if _has_feature.call(AndroidStore.store_feature("amazon")):
			return Types.IapStore.AMAZON
		return Types.IapStore.GOOGLE
	elif _is_apple():
		if _native_plugin and _native_plugin.has_method("getStoreId"):
			return Types.IapStore.APPLE if _native_plugin.call("getStoreId") == "apple" else Types.IapStore.UNKNOWN
		return Types.IapStore.APPLE
	return Types.IapStore.UNKNOWN

## Create a PurchaseError object
## @param code: Types.ErrorCode enum value
## @param message: Error message
## @param product_id: Optional product ID
## Returns Types.PurchaseError
func create_purchase_error(code, message: String, product_id: String = "") -> Variant:
	var error = Types.PurchaseError.new()
	error.code = code
	error.message = message
	error.product_id = product_id
	return error
