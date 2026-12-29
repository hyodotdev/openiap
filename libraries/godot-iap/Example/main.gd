extends Node2D

const Types = preload("res://addons/godot-iap/types.gd")
const StoreApiCheck = preload("res://store_api_check.gd")

@export var obstacle_scene: PackedScene

var score: int = 0
var bulb_count: int = 0
var is_premium: bool = false
var is_premium_year: bool = false
var game_over: bool = false
var spawn_timer: float = 0.0
var spawn_interval: float = 1.0
var difficulty_timer: float = 0.0

@onready var player: Area2D = $Player
@onready var background: ColorRect = $ColorRect
@onready var bulb_label: Label = $UI/ShieldLabel
@onready var premium_label: Label = $UI/PremiumLabel
@onready var score_label: Label = $UI/ScoreLabel
@onready var game_over_label: Label = $UI/GameOverLabel
@onready var restart_button: Button = $UI/RestartButton
@onready var store_button: Button = $UI/StoreButton
@onready var ownership_button: Button = $UI/OwnershipButton
@onready var billing_button: Button = $UI/AlternativeBillingButton
@onready var overlay: ColorRect = $UI/Overlay
@onready var store_panel: Panel = $UI/StorePanel
@onready var store_contents: VBoxContainer = $UI/StorePanel/ScrollContainer/VBoxContainer
@onready var ownership_panel: Panel = $UI/OwnershipPanel
@onready var ownership_contents: VBoxContainer = $UI/OwnershipPanel/ScrollContainer/VBoxContainer
@onready var billing_panel: Panel = $UI/AlternativeBillingPanel
@onready var billing_contents: VBoxContainer = $UI/AlternativeBillingPanel/ScrollContainer/VBoxContainer
@onready var loading_label: Label = $UI/LoadingLabel
@onready var status_label: Label = $UI/StatusLabel

var verification_picker: OptionButton
var store_status_label: Label
var ownership_project_number: LineEdit
var ownership_request_hash: LineEdit
var ownership_result_label: Label
var ownership_check_button: Button
var ownership_checking: bool = false
var billing_program_picker: OptionButton
var billing_url: LineEdit
var billing_buy_button: Button
var billing_result_label: Label
# The program the connection runs with; the picker may be mid-change.
var billing_program := Types.BillingProgramAndroid.UNSPECIFIED

const BILLING_PROGRAMS := {
	Types.BillingProgramAndroid.UNSPECIFIED: "Standard Google Play billing",
	Types.BillingProgramAndroid.EXTERNAL_OFFER: "External Offer",
	Types.BillingProgramAndroid.EXTERNAL_CONTENT_LINK: "External Content Link",
	Types.BillingProgramAndroid.USER_CHOICE_BILLING: "User Choice Billing",
	Types.BillingProgramAndroid.EXTERNAL_PAYMENTS: "External Payments (Japan)",
}

const VIEWPORT_WIDTH := 720
const VIEWPORT_HEIGHT := 1280


func _ready() -> void:
	obstacle_scene = preload("res://obstacle.tscn")

	# Ensure background covers full viewport
	background.size = Vector2(VIEWPORT_WIDTH, VIEWPORT_HEIGHT)

	player.hit.connect(_on_player_hit)
	restart_button.pressed.connect(_on_restart_pressed)
	store_button.pressed.connect(_on_store_button_pressed)
	ownership_button.pressed.connect(_set_panel_visible.bind(ownership_panel, true))
	billing_button.pressed.connect(_set_panel_visible.bind(billing_panel, true))

	_setup_store_panel()
	_setup_ownership_check()
	_setup_alternative_billing()

	# Connect IAP signals (IapManager is autoload singleton)
	IapManager.purchase_completed.connect(_on_purchase_completed)
	IapManager.purchase_failed.connect(_on_purchase_failed)
	IapManager.products_loaded.connect(_on_products_loaded)
	IapManager.connection_changed.connect(_on_connection_changed)
	IapManager.loading_changed.connect(_on_loading_changed)

	IapManager.subscription_entitlements_changed.connect(_on_subscription_entitlements_changed)
	game_over_label.visible = false
	restart_button.visible = false
	overlay.visible = false
	store_panel.visible = false
	ownership_panel.visible = false
	billing_panel.visible = false
	# Billing programs exist only on Google Play.
	billing_button.visible = GodotIapPlugin.get_store() == Types.IapStore.GOOGLE
	loading_label.visible = IapManager.is_loading
	status_label.text = "Connecting..." if IapManager.is_loading else "Not connected"
	if IapManager.store_connected:
		_on_connection_changed(true)

	update_ui()


func _setup_store_panel() -> void:
	# Connect store panel buttons
	var close_btn = store_panel.get_node_or_null("CloseButton")
	if close_btn:
		close_btn.pressed.connect(_set_panel_visible.bind(store_panel, false))

	var buy_10_btn = store_contents.get_node_or_null("Buy10BulbsButton")
	if buy_10_btn:
		buy_10_btn.pressed.connect(_on_buy_10_bulbs_pressed)

	var buy_30_btn = store_contents.get_node_or_null("Buy30BulbsButton")
	if buy_30_btn:
		buy_30_btn.pressed.connect(_on_buy_30_bulbs_pressed)

	var buy_certified_btn = store_contents.get_node_or_null("BuyCertifiedButton")
	if buy_certified_btn:
		buy_certified_btn.pressed.connect(_on_buy_certified_pressed)

	var buy_premium_btn = store_contents.get_node_or_null("BuyPremiumButton")
	if buy_premium_btn:
		buy_premium_btn.pressed.connect(_on_buy_premium_pressed)

	var buy_premium_year_btn = store_contents.get_node_or_null("BuyPremiumYearButton")
	if buy_premium_year_btn:
		buy_premium_year_btn.pressed.connect(_on_buy_premium_year_pressed)

	var restore_btn = store_contents.get_node_or_null("RestoreButton")
	if restore_btn:
		restore_btn.pressed.connect(_on_restore_pressed)
		var manage_btn := Button.new()
		manage_btn.text = "Manage Subscriptions"
		manage_btn.custom_minimum_size.y = 70
		manage_btn.pressed.connect(_on_manage_subscriptions_pressed)
		store_contents.add_child(manage_btn)
		var api_check_btn := Button.new()
		api_check_btn.text = "Check Store APIs"
		api_check_btn.custom_minimum_size.y = 70
		api_check_btn.pressed.connect(_on_check_store_apis_pressed.bind(api_check_btn))
		store_contents.add_child(api_check_btn)
		var fetch_failure_btn := Button.new()
		fetch_failure_btn.text = "Debug: fetch with no SKUs"
		fetch_failure_btn.custom_minimum_size.y = 70
		fetch_failure_btn.pressed.connect(_on_fetch_without_skus_pressed)
		store_contents.add_child(fetch_failure_btn)
		# The store panel covers the HUD status, so store results report here too.
		store_status_label = Label.new()
		store_status_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		store_status_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		store_contents.add_child(store_status_label)
		GodotIapPlugin.products_fetched.connect(_on_products_fetched)

	_setup_verification_picker()
	_update_store_panel_buttons()


func _setup_verification_picker() -> void:
	var container = store_contents
	if container == null:
		return

	verification_picker = OptionButton.new()
	verification_picker.name = "VerificationPicker"
	verification_picker.allow_reselect = true
	for method in IapManager.IapkitConfig.Method.values():
		verification_picker.add_item(IapManager.IapkitConfig.method_label(method), method)
	verification_picker.select(verification_picker.get_item_index(IapManager.verification_method))
	verification_picker.item_selected.connect(_on_verification_selected)
	container.add_child(verification_picker)
	container.move_child(verification_picker, 0)

	IapManager.verification_changed.connect(_on_verification_changed)
	IapManager.verification_result.connect(_on_verification_result)


func _setup_ownership_check() -> void:
	ownership_panel.get_node("CloseButton").pressed.connect(_set_panel_visible.bind(ownership_panel, false))
	var description := Label.new()
	description.text = "Google Play requires a linked Cloud project number and a request hash from your backend. Unknown is inconclusive; send evidence to your backend for verification."
	description.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	ownership_contents.add_child(description)
	var project_label := Label.new()
	project_label.text = "Google Cloud project number"
	ownership_contents.add_child(project_label)
	ownership_project_number = LineEdit.new()
	ownership_project_number.custom_minimum_size.y = 40
	ownership_contents.add_child(ownership_project_number)
	var hash_label := Label.new()
	hash_label.text = "Request hash"
	ownership_contents.add_child(hash_label)
	ownership_request_hash = LineEdit.new()
	ownership_request_hash.custom_minimum_size.y = 40
	ownership_contents.add_child(ownership_request_hash)
	ownership_check_button = Button.new()
	ownership_check_button.text = "Check app ownership"
	ownership_check_button.custom_minimum_size.y = 70
	ownership_check_button.pressed.connect(_on_check_ownership_pressed)
	ownership_contents.add_child(ownership_check_button)
	ownership_result_label = Label.new()
	ownership_result_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	ownership_contents.add_child(ownership_result_label)
	GodotIapPlugin.purchase_error.connect(_on_ownership_error)


func _on_check_ownership_pressed() -> void:
	var project_number := ownership_project_number.text.strip_edges()
	var request_hash := ownership_request_hash.text.strip_edges()
	if project_number.is_empty() != request_hash.is_empty():
		ownership_result_label.text = "%s: Provide both Google inputs or leave both empty." % Types.ERROR_CODE_VALUES[Types.ErrorCode.DEVELOPER_ERROR]
		return
	var options := Types.VerifyAppOwnershipProps.new()
	if not project_number.is_empty():
		options.google = Types.PlayIntegrityParamsAndroid.new()
		options.google.cloud_project_number = project_number
		options.google.request_hash = request_hash
	ownership_checking = true
	ownership_check_button.disabled = true
	ownership_project_number.editable = false
	ownership_request_hash.editable = false
	ownership_result_label.text = "Checking…"
	var result: Types.AppOwnershipVerificationResult = await GodotIapPlugin.verify_app_ownership(options)
	ownership_checking = false
	ownership_check_button.disabled = false
	ownership_project_number.editable = true
	ownership_request_hash.editable = true
	if result == null:
		if ownership_result_label.text == "Checking…":
			ownership_result_label.text = "App ownership verification failed"
		return
	var reason := "none" if result.reason == null else String(Types.APP_OWNERSHIP_VERIFICATION_REASON_VALUES.get(result.reason, "unknown"))
	var signed_length := 0 if result.signed_app_transaction_ios == null else String(result.signed_app_transaction_ios).length()
	var integrity_length := 0 if result.integrity_token_android == null else String(result.integrity_token_android).length()
	ownership_result_label.text = "Status: %s\nStore ID: %s\nReason: %s\nSigned AppTransaction length: %d\nIntegrity token length: %d" % [
		Types.APP_OWNERSHIP_STATUS_VALUES[result.status], result.store_id, reason, signed_length, integrity_length
	]


func _on_ownership_error(error: Dictionary) -> void:
	if ownership_checking and error.get("method") == "verifyAppOwnership":
		ownership_result_label.text = "%s: %s" % [error.get("code", "service-error"), error.get("message", "App ownership verification failed")]


func _setup_alternative_billing() -> void:
	billing_panel.get_node("CloseButton").pressed.connect(_on_billing_close_pressed)
	var description := Label.new()
	description.text = "Pick a Google Play billing program; the store reconnects with it. Closing this panel returns to standard billing. Report every external transaction token to Google Play within 24 hours."
	description.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	billing_contents.add_child(description)
	billing_program_picker = OptionButton.new()
	for program in BILLING_PROGRAMS:
		billing_program_picker.add_item(BILLING_PROGRAMS[program], program)
	billing_program_picker.item_selected.connect(_on_billing_program_selected)
	billing_contents.add_child(billing_program_picker)
	var url_label := Label.new()
	url_label.text = "External URL"
	billing_contents.add_child(url_label)
	billing_url = LineEdit.new()
	billing_url.text = "https://openiap.dev"
	billing_url.custom_minimum_size.y = 40
	billing_contents.add_child(billing_url)
	billing_buy_button = Button.new()
	billing_buy_button.text = "Buy 10 Bulbs"
	billing_buy_button.custom_minimum_size.y = 70
	billing_buy_button.pressed.connect(_on_billing_buy_pressed)
	billing_buy_button.disabled = not IapManager.store_connected
	billing_contents.add_child(billing_buy_button)
	billing_result_label = Label.new()
	billing_result_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	billing_contents.add_child(billing_result_label)
	GodotIapPlugin.user_choice_billing_android.connect(_on_developer_billing_chosen)
	GodotIapPlugin.developer_provided_billing_android.connect(_on_developer_billing_chosen)


func _on_billing_program_selected(index: int) -> void:
	await _switch_billing_program(billing_program_picker.get_item_id(index))


func _switch_billing_program(program: Types.BillingProgramAndroid) -> void:
	billing_buy_button.disabled = true
	billing_result_label.text = "Reconnecting..."
	if await IapManager.set_billing_program(program):
		billing_program = program
		billing_result_label.text = "Connected with %s" % BILLING_PROGRAMS[program]
	elif not IapManager.store_connected:
		billing_result_label.text = "Reconnecting failed; the store is disconnected."
	else:
		billing_result_label.text = "Reconnecting failed; %s stays." % BILLING_PROGRAMS[billing_program]
	billing_program_picker.select(billing_program_picker.get_item_index(billing_program))
	billing_buy_button.disabled = not IapManager.store_connected
	# Closing the panel while the switch ran still returns to standard billing.
	if program != Types.BillingProgramAndroid.UNSPECIFIED:
		await _restore_standard_billing_if_closed()


# Play refuses to reconnect while a purchase runs, so each purchase outcome retries the restore.
func _restore_standard_billing_if_closed() -> void:
	if billing_panel and not billing_panel.visible and billing_program != Types.BillingProgramAndroid.UNSPECIFIED:
		await _switch_billing_program(Types.BillingProgramAndroid.UNSPECIFIED)


func _on_billing_close_pressed() -> void:
	_set_panel_visible(billing_panel, false)
	await _restore_standard_billing_if_closed()


func _on_billing_buy_pressed() -> void:
	match billing_program:
		Types.BillingProgramAndroid.EXTERNAL_OFFER, Types.BillingProgramAndroid.EXTERNAL_CONTENT_LINK:
			_launch_external_link()
		Types.BillingProgramAndroid.EXTERNAL_PAYMENTS:
			if _billing_program_available():
				billing_result_label.text = "Play shows its checkout beside yours."
				IapManager.purchase_with_external_payments(IapManager.PRODUCT_10_BULBS, billing_url.text)
		_:
			# With User Choice Billing, Play asks the user which billing to use.
			IapManager.purchase_10_bulbs()


func _launch_external_link() -> void:
	if not _billing_program_available():
		return
	# Fresh reporting details right before every launch; your backend reports the token after payment.
	var reporting: Types.BillingProgramReportingDetailsAndroid = GodotIapPlugin.create_billing_program_reporting_details_android(billing_program)
	if reporting == null or reporting.external_transaction_token.is_empty():
		billing_result_label.text = "Could not create reporting details"
		return
	var params := Types.LaunchExternalLinkParamsAndroid.new()
	params.billing_program = billing_program
	params.launch_mode = Types.ExternalLinkLaunchModeAndroid.LAUNCH_IN_EXTERNAL_BROWSER_OR_APP
	params.link_type = Types.ExternalLinkTypeAndroid.LINK_TO_DIGITAL_CONTENT_OFFER
	params.link_uri = billing_url.text
	if GodotIapPlugin.launch_external_link_android(params):
		billing_result_label.text = "External link launched. Report its token after payment."
	else:
		billing_result_label.text = "External link was not launched"


func _billing_program_available() -> bool:
	var availability: Types.BillingProgramAvailabilityResultAndroid = GodotIapPlugin.is_billing_program_available_android(billing_program)
	if not availability.is_available:
		billing_result_label.text = "%s is not available for this user" % BILLING_PROGRAMS[billing_program]
	return availability.is_available


func _on_developer_billing_chosen(details: Dictionary) -> void:
	billing_result_label.text = "The user chose your billing.\nToken: %s. Charge them, then report the token to Google Play." % ("present" if details.get("externalTransactionToken") else "missing")
	_restore_standard_billing_if_closed()


func _on_verification_selected(index: int) -> void:
	await IapManager.set_verification_method(verification_picker.get_item_id(index))


func _on_verification_changed(_label: String) -> void:
	if verification_picker:
		verification_picker.select(verification_picker.get_item_index(IapManager.verification_method))


func _on_verification_result(message: String, ok: bool) -> void:
	status_label.text = ("✅ " if ok else "❌ ") + message
	if billing_result_label:
		billing_result_label.text = status_label.text
	_restore_standard_billing_if_closed()
	print("[Main] %s" % message)


func _process(delta: float) -> void:
	if game_over:
		return

	# Spawn obstacles
	spawn_timer += delta
	if spawn_timer >= spawn_interval:
		spawn_timer = 0.0
		spawn_obstacle()

	# Increase difficulty over time
	difficulty_timer += delta
	if difficulty_timer >= 10.0:
		difficulty_timer = 0.0
		spawn_interval = max(0.3, spawn_interval - 0.1)

	# Increase score
	score += 1
	update_ui()


func spawn_obstacle() -> void:
	var obstacle = obstacle_scene.instantiate()
	obstacle.position = Vector2(randf_range(50, VIEWPORT_WIDTH - 50), -50)
	obstacle.fall_speed = randf_range(200, 400)
	add_child(obstacle)


func _on_player_hit() -> void:
	if is_premium or is_premium_year:
		# Premium users always have bulbs (shield)
		show_bulb_effect()
		return

	if bulb_count > 0:
		bulb_count -= 1
		show_bulb_effect()
		update_ui()
		return

	# Game Over
	game_over = true
	player.can_move = false
	game_over_label.visible = true
	restart_button.visible = true

	# Stop all obstacles
	get_tree().call_group("obstacles", "queue_free")


func show_bulb_effect() -> void:
	# Flash player to indicate bulb (shield) used
	var tween = create_tween()
	tween.tween_property(player, "modulate", Color(1, 1, 0, 1), 0.1)  # Yellow flash
	tween.tween_property(player, "modulate", Color(1, 1, 1, 1), 0.1)


func _on_restart_pressed() -> void:
	score = 0
	spawn_interval = 1.0
	difficulty_timer = 0.0
	game_over = false
	player.can_move = true
	game_over_label.visible = false
	restart_button.visible = false

	# Reset player position (centered horizontally, near bottom)
	player.position = Vector2(360, 1100)

	update_ui()


func _on_store_button_pressed() -> void:
	_set_panel_visible(store_panel, true)
	_update_store_panel_buttons()


func _set_panel_visible(panel: Panel, shown: bool) -> void:
	panel.visible = shown
	var any_open := store_panel.visible or ownership_panel.visible or billing_panel.visible
	overlay.visible = any_open
	player.ui_blocking = any_open
	player.touch_target_x = -1.0  # Reset touch target


func _on_buy_10_bulbs_pressed() -> void:
	IapManager.purchase_10_bulbs()


func _on_buy_30_bulbs_pressed() -> void:
	IapManager.purchase_30_bulbs()


func _on_buy_certified_pressed() -> void:
	IapManager.purchase_certified()


func _on_buy_premium_pressed() -> void:
	if not is_premium:
		IapManager.purchase_premium()


func _on_buy_premium_year_pressed() -> void:
	if not is_premium_year:
		IapManager.purchase_premium_year()


func _on_restore_pressed() -> void:
	_show_store_status("Restoring purchases...")
	var failure: String = await IapManager.restore_purchases()
	_show_store_status("Purchases restored." if failure.is_empty() else "Restore failed: " + failure)


func _on_manage_subscriptions_pressed() -> void:
	var result: Types.VoidResult = await GodotIapPlugin.deep_link_to_subscriptions()
	if not result.success:
		_show_store_status("Manage subscriptions failed")


## An empty SKU list is a request every store rejects, so the fetch fails.
func _on_fetch_without_skus_pressed() -> void:
	await GodotIapPlugin.fetch_products(Types.ProductRequest.new())


func _on_check_store_apis_pressed(button: Button) -> void:
	_show_store_status("Checking...")
	button.disabled = true
	var result: String = await StoreApiCheck.new().run()
	button.disabled = false
	print(result)
	_show_store_status(result)


func _on_products_fetched(result: Dictionary) -> void:
	if result.get("method", "fetchProducts") == "fetchProducts" and not result.get("success", true):
		_show_store_status("Product fetch failed\nCode: %s\nMessage: %s" % [result.get("code", ""), result.get("error", "")])


func _show_store_status(text: String) -> void:
	status_label.text = text
	if store_status_label:
		store_status_label.text = text
	if billing_result_label:
		billing_result_label.text = text


func _on_purchase_completed(product_id: String) -> void:
	print("[Main] Purchase completed callback: %s" % product_id)
	match product_id:
		"dev.hyo.martie.10bulbs":
			bulb_count += 10
			print("[Main] Bulb count: %d" % bulb_count)
		"dev.hyo.martie.30bulbs":
			bulb_count += 30
			print("[Main] Bulb count: %d" % bulb_count)
		"dev.hyo.martie.certified":
			print("[Main] Certified purchased!")
	update_ui()
	_update_store_panel_buttons()


func _on_purchase_failed(_product_id: String, error: String) -> void:
	_show_store_status("Purchase failed\n%s" % error)
	_restore_standard_billing_if_closed()


func _on_products_loaded() -> void:
	print("[Main] Products loaded, updating button texts")
	_update_store_panel_buttons()
	update_ui()


func _on_connection_changed(connected: bool) -> void:
	if connected:
		status_label.text = "Connected"
		IapManager.refresh_subscriptions()
	else:
		status_label.text = "Not connected"
	_update_store_panel_buttons()


func _on_loading_changed(loading: bool) -> void:
	loading_label.visible = loading


func _on_subscription_entitlements_changed() -> void:
	is_premium = IapManager.active_subscriptions.has(IapManager.PRODUCT_PREMIUM)
	is_premium_year = IapManager.active_subscriptions.has(IapManager.PRODUCT_PREMIUM_YEAR)
	update_ui()
	_update_store_panel_buttons()


func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_RESUMED and IapManager.store_connected:
		IapManager.refresh_subscriptions()


func update_ui() -> void:
	score_label.text = "Score: %d" % score
	bulb_label.text = "Bulbs: %d" % bulb_count

	if is_premium or is_premium_year:
		var premium_type = "Yearly" if is_premium_year else "Monthly"
		premium_label.text = "Premium: %s" % premium_type
		premium_label.modulate = Color(1, 0.8, 0, 1)
	else:
		premium_label.text = "Premium: OFF"
		premium_label.modulate = Color(1, 1, 1, 1)


func _update_store_panel_buttons() -> void:
	_update_button_text("Buy10BulbsButton", IapManager.PRODUCT_10_BULBS, "10 Bulbs")
	_update_button_text("Buy30BulbsButton", IapManager.PRODUCT_30_BULBS, "30 Bulbs")
	_update_button_text("BuyCertifiedButton", IapManager.PRODUCT_CERTIFIED, "Certified")
	_update_button_text("BuyPremiumButton", IapManager.PRODUCT_PREMIUM, "Premium")
	_update_button_text("BuyPremiumYearButton", IapManager.PRODUCT_PREMIUM_YEAR, "Premium Year")
	store_contents.get_node("RestoreButton").disabled = not IapManager.store_connected
	verification_picker.disabled = not IapManager.store_connected
	if billing_buy_button:
		billing_buy_button.disabled = not IapManager.store_connected


func _update_button_text(button_path: String, product_id: String, fallback: String) -> void:
	var button = store_contents.get_node_or_null(button_path)
	if button == null:
		return
	button.disabled = not IapManager.store_connected
	if IapManager.products.has(product_id):
		var product = IapManager.products[product_id]
		var title = product.get("title", fallback) if product is Dictionary else product.title
		var price: String = IapManager.sold_price(product_id)
		if price != "":
			button.text = "%s - %s" % [title, price]
		else:
			button.text = title
	else:
		button.text = fallback
	if IapManager.plan_to_replace(product_id) != null:
		button.text = "Change plan: " + button.text
