extends RefCounted
## Calls every store API that needs no purchase, sign-in, or store screen.

const Types = preload("res://addons/godot-iap/types.gd")

const CERTIFIED := IapManager.PRODUCT_CERTIFIED
const IN_APP_IDS: Array[String] = [IapManager.PRODUCT_10_BULBS, IapManager.PRODUCT_30_BULBS, CERTIFIED]
const SUBSCRIPTION_IDS: Array[String] = [IapManager.PRODUCT_PREMIUM, IapManager.PRODUCT_PREMIUM_YEAR]

## The native calls a check makes when it is not just the one it is named after.
const CALLS := {
	"getAvailablePurchases": ["getAvailablePurchases", "getAvailablePurchases"],
	"getActiveSubscriptions": ["getActiveSubscriptions", "getActiveSubscriptions"],
	"hasActiveSubscriptions": ["getActiveSubscriptions", "hasActiveSubscriptions", "hasActiveSubscriptions"],
	"currentEntitlementIOS": ["currentEntitlementIOS", "getAvailablePurchases"],
	"latestTransactionIOS": ["latestTransactionIOS", "getAllTransactionsIOS"],
	"isTransactionVerifiedIOS": ["latestTransactionIOS", "isTransactionVerifiedIOS"],
	"getTransactionJwsIOS": ["latestTransactionIOS", "getTransactionJwsIOS"],
	"isEligibleForIntroOfferIOS": ["fetchProducts", "isEligibleForIntroOfferIOS"],
}

var _error := ""
var _answered: Array[String] = []


## Returns one line per check, and the "API check: N passed, M failed" summary first.
func run() -> String:
	var android: bool = GodotIapPlugin.get_platform() == "Android"
	var checks := _shared_checks()
	checks.merge(_android_checks() if android else _ios_checks())
	# Wrappers report a failure through these signals and then return an empty value.
	GodotIapPlugin.purchase_error.connect(_on_purchase_error)
	GodotIapPlugin.products_fetched.connect(_on_result)
	var lines: Array[String] = []
	var failed := 0
	for check_name: String in checks:
		_error = ""
		_answered.clear()
		var ok: bool = await checks[check_name].call()
		# A wrapper resumes its caller before it emits the signal.
		await Engine.get_main_loop().process_frame
		# A call that timed out returns an empty value and emits nothing.
		var method := check_name.get_slice(" ", 0)
		var asynchronous := not android or method == "isExternalPurchaseLinkAvailable"
		if asynchronous and _error.is_empty():
			for call_name: String in CALLS.get(method, [method]):
				if not _answered.has(call_name):
					_error = "the store did not answer %s" % call_name
				_answered.erase(call_name)
		if ok and _error.is_empty():
			lines.append("✅ %s" % check_name)
		else:
			failed += 1
			lines.append("❌ %s: %s" % [check_name, _error if _error else "unexpected result"])
	GodotIapPlugin.purchase_error.disconnect(_on_purchase_error)
	GodotIapPlugin.products_fetched.disconnect(_on_result)
	lines.push_front("API check: %d passed, %d failed" % [checks.size() - failed, failed])
	return "\n".join(lines)


func _on_purchase_error(error: Dictionary) -> void:
	_error = str(error.get("message", error.get("code", "failed")))


## Every asynchronous native call ends here, not only product queries.
func _on_result(result: Dictionary) -> void:
	_answered.append(str(result.get("method", "")))
	if not result.get("success", true):
		_error = str(result.get("error", result.get("code", "failed")))


func _fetch(skus: Array[String], type: Types.ProductQueryType) -> Array:
	var request := Types.ProductRequest.new()
	request.skus = skus
	request.type = type
	return await GodotIapPlugin.fetch_products(request)


## Whether the priced items have exactly these types. Google Play answers an
## unknown SKU with a placeholder that has no price.
func _loads(skus: Array[String], type: Types.ProductQueryType, expected: Array) -> bool:
	var types := {}
	for product in await _fetch(skus, type):
		if not product.display_price.is_empty():
			types[product.type] = true
	return types.size() == expected.size() and types.has_all(expected)


## Whether the purchase is the certified product exactly when the purchases list it.
func _matches_certified(purchase: Variant, purchases: Array) -> bool:
	if purchases.any(func(item): return item.product_id == CERTIFIED):
		return purchase != null and purchase.product_id == CERTIFIED
	return purchase == null


func _all_named(purchases: Array) -> bool:
	return purchases.all(func(purchase): return not purchase.product_id.is_empty())


## Each check returns whether the store's answer makes sense, not only that it answered.
func _shared_checks() -> Dictionary:
	return {
		"fetchProducts all": func() -> bool:
			return await _loads(IN_APP_IDS + SUBSCRIPTION_IDS, Types.ProductQueryType.ALL, [Types.ProductType.IN_APP, Types.ProductType.SUBS]),
		"fetchProducts in-app": func() -> bool:
			return await _loads(IN_APP_IDS, Types.ProductQueryType.IN_APP, [Types.ProductType.IN_APP]),
		"fetchProducts subs": func() -> bool:
			return await _loads(SUBSCRIPTION_IDS, Types.ProductQueryType.SUBS, [Types.ProductType.SUBS]),
		"getStorefront": func() -> bool:
			return not (await GodotIapPlugin.get_storefront()).is_empty(),
		"getAvailablePurchases": func() -> bool:
			var result: Dictionary = await GodotIapPlugin.get_available_purchases_result()
			var purchases: Array = await GodotIapPlugin.get_available_purchases()
			return result.get("success", false) and purchases.size() == result["purchases"].size() and _all_named(purchases),
		"getActiveSubscriptions": func() -> bool:
			var result: Dictionary = await GodotIapPlugin.get_active_subscriptions_result()
			var active: Array = await GodotIapPlugin.get_active_subscriptions()
			return result.get("success", false) and active.size() == result["subscriptions"].size() and _all_named(active),
		"hasActiveSubscriptions": func() -> bool:
			var active: Dictionary = await GodotIapPlugin.get_active_subscriptions_result()
			var result: Dictionary = await GodotIapPlugin.has_active_subscriptions_result()
			var has_active: bool = await GodotIapPlugin.has_active_subscriptions()
			return active.get("success", false) and result.get("success", false) and has_active == not active["subscriptions"].is_empty(),
		"isExternalPurchaseLinkAvailable": func() -> bool:
			await GodotIapPlugin.is_external_purchase_link_available()
			return true,
	}


func _android_checks() -> Dictionary:
	return {
		"isBillingProgramAvailableAndroid": func() -> bool:
			var program := Types.BillingProgramAndroid.EXTERNAL_OFFER
			var result: Types.BillingProgramAvailabilityResultAndroid = GodotIapPlugin.is_billing_program_available_android(program)
			return result.billing_program == program,
	}


func _ios_checks() -> Dictionary:
	return {
		"canMakePaymentsIOS": func() -> bool:
			return await GodotIapPlugin.can_make_payments_ios(),
		"currentEntitlementIOS": func() -> bool:
			return _matches_certified(await GodotIapPlugin.current_entitlement_ios(CERTIFIED), await GodotIapPlugin.get_available_purchases()),
		"latestTransactionIOS": func() -> bool:
			return _matches_certified(await GodotIapPlugin.latest_transaction_ios(CERTIFIED), await GodotIapPlugin.get_all_transactions_ios()),
		"isTransactionVerifiedIOS": func() -> bool:
			var latest = await GodotIapPlugin.latest_transaction_ios(CERTIFIED)
			return await GodotIapPlugin.is_transaction_verified_ios(CERTIFIED) == (latest != null),
		"getTransactionJwsIOS": func() -> bool:
			var latest = await GodotIapPlugin.latest_transaction_ios(CERTIFIED)
			return (await GodotIapPlugin.get_transaction_jws_ios(CERTIFIED)).is_empty() == (latest == null),
		"getAllTransactionsIOS": func() -> bool:
			return _all_named(await GodotIapPlugin.get_all_transactions_ios()),
		"getPendingTransactionsIOS": func() -> bool:
			return _all_named(await GodotIapPlugin.get_pending_transactions_ios()),
		"subscriptionStatusIOS": func() -> bool:
			var statuses: Array = await GodotIapPlugin.subscription_status_ios(IapManager.PRODUCT_PREMIUM)
			return statuses.all(func(status): return not status.state.is_empty()),
		"isEligibleForIntroOfferIOS": func() -> bool:
			for product in await _fetch(SUBSCRIPTION_IDS, Types.ProductQueryType.SUBS):
				if product.subscription_group_id_ios:
					await GodotIapPlugin.is_eligible_for_intro_offer_ios(product.subscription_group_id_ios)
					return true
			return false,
		"getReceiptDataIOS": func() -> bool:
			await GodotIapPlugin.get_receipt_data_ios()
			return true,
		# Null unless the app was opened from a promoted product.
		"getPromotedProductIOS": func() -> bool:
			var product = await GodotIapPlugin.get_promoted_product_ios()
			return product == null or not product.id.is_empty(),
		"canPresentExternalPurchaseNoticeIOS": func() -> bool:
			await GodotIapPlugin.can_present_external_purchase_notice_ios()
			return true,
		"isEligibleForExternalPurchaseCustomLinkIOS": func() -> bool:
			await GodotIapPlugin.is_eligible_for_external_purchase_custom_link_ios()
			return true,
	}
