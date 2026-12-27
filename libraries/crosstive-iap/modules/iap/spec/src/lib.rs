//! Spec of the Iap module: declarations only.

use crosstive::Json;

/// The private transport of `crosstive-iap`. Every `Json` is the JSON form of a
/// type in the OpenIAP schema, so this spec does not repeat those types. Apps
/// import `crosstive-iap`, which types each operation.
#[crosstive::module(name = "Iap", kind = "platform", platforms(android, ios))]
pub trait Iap {
    /// Connects to the store. `config` is an `InitConnectionConfig` or null.
    async fn init_connection(&self, config: Json) -> Result<bool, IapError>;
    /// Disconnects from the store.
    async fn end_connection(&self) -> Result<bool, IapError>;
    /// Loads products. `request` is a `ProductRequest`.
    async fn fetch_products(&self, request: Json) -> Result<Json, IapError>;
    /// Opens the purchase sheet. `request` is OpenIAP's native request form.
    async fn request_purchase(&self, request: Json) -> Result<Json, IapError>;
    /// Finishes a purchase the app has delivered.
    async fn finish_transaction(&self, purchase: Json, is_consumable: bool)
    -> Result<(), IapError>;
    /// Asks the store to restore purchases.
    async fn restore_purchases(&self) -> Result<(), IapError>;
    /// Returns the purchases the store holds. `options` is a `PurchaseOptions`.
    async fn get_available_purchases(&self, options: Json) -> Result<Json, IapError>;
    /// Returns the active subscriptions, of every product or of the listed ones.
    async fn get_active_subscriptions(
        &self,
        subscription_ids: Option<Vec<String>>,
    ) -> Result<Json, IapError>;
    /// Whether a subscription is active.
    async fn has_active_subscriptions(
        &self,
        subscription_ids: Option<Vec<String>>,
    ) -> Result<bool, IapError>;
    /// Returns the country code of the user's store.
    async fn get_storefront(&self) -> Result<String, IapError>;
    /// Opens the store's subscription settings. `options` is a `DeepLinkOptions` or null.
    async fn deep_link_to_subscriptions(&self, options: Json) -> Result<(), IapError>;
    /// Opens the store's code redemption.
    async fn open_redeem_offer_code(&self) -> Result<Json, IapError>;
    /// Whether the store allows an external purchase link.
    async fn is_external_purchase_link_available(&self) -> Result<bool, IapError>;
    /// Opens an external purchase link. `request` is an `ExternalPurchaseLinkRequest`.
    async fn open_external_purchase_link(&self, request: Json) -> Result<Json, IapError>;
    /// Verifies a purchase. `options` is a `VerifyPurchaseProps`.
    async fn verify_purchase(&self, options: Json) -> Result<Json, IapError>;
    /// Verifies a purchase with a provider. `options` is a `VerifyPurchaseWithProviderProps`.
    async fn verify_purchase_with_provider(&self, options: Json) -> Result<Json, IapError>;
    /// Checks how the app was acquired. `options` is a `VerifyAppOwnershipProps`.
    async fn verify_app_ownership(&self, options: Json) -> Result<Json, IapError>;
    /// Whether the first-purchase notice may print; true once per install.
    async fn claim_first_purchase_notice(&self) -> Result<bool, IapError>;
    /// Syncs with the App Store.
    #[crosstive::platforms(ios)]
    async fn sync_ios(&self) -> Result<bool, IapError>;
    /// Whether the user may buy.
    #[crosstive::platforms(ios)]
    async fn can_make_payments_ios(&self) -> Result<bool, IapError>;
    /// Finishes every unfinished transaction.
    #[crosstive::platforms(ios)]
    async fn clear_transaction_ios(&self) -> Result<bool, IapError>;
    /// Returns the promoted product the user tapped.
    #[crosstive::platforms(ios)]
    async fn get_promoted_product_ios(&self) -> Result<Json, IapError>;
    /// Returns the unfinished transactions.
    #[crosstive::platforms(ios)]
    async fn get_pending_transactions_ios(&self) -> Result<Json, IapError>;
    /// Returns every transaction.
    #[crosstive::platforms(ios)]
    async fn get_all_transactions_ios(&self) -> Result<Json, IapError>;
    /// Returns the current entitlement of a product.
    #[crosstive::platforms(ios)]
    async fn current_entitlement_ios(&self, sku: String) -> Result<Json, IapError>;
    /// Returns the latest transaction of a product.
    #[crosstive::platforms(ios)]
    async fn latest_transaction_ios(&self, sku: String) -> Result<Json, IapError>;
    /// Returns the subscription status of a product.
    #[crosstive::platforms(ios)]
    async fn subscription_status_ios(&self, sku: String) -> Result<Json, IapError>;
    /// Whether the user may take an introductory offer in a group.
    #[crosstive::platforms(ios)]
    async fn is_eligible_for_intro_offer_ios(&self, group_id: String) -> Result<bool, IapError>;
    /// Whether StoreKit verified the latest transaction of a product.
    #[crosstive::platforms(ios)]
    async fn is_transaction_verified_ios(&self, sku: String) -> Result<bool, IapError>;
    /// Returns the signed latest transaction of a product.
    #[crosstive::platforms(ios)]
    async fn get_transaction_jws_ios(&self, sku: String) -> Result<Option<String>, IapError>;
    /// Returns the app receipt.
    #[crosstive::platforms(ios)]
    async fn get_receipt_data_ios(&self) -> Result<Option<String>, IapError>;
    /// Returns the app transaction.
    #[crosstive::platforms(ios)]
    async fn get_app_transaction_ios(&self) -> Result<Json, IapError>;
    /// Opens a refund request.
    #[crosstive::platforms(ios)]
    async fn begin_refund_request_ios(&self, sku: String) -> Result<Option<String>, IapError>;
    /// Shows the subscription sheet and returns what changed.
    #[crosstive::platforms(ios)]
    async fn show_manage_subscriptions_ios(&self) -> Result<Json, IapError>;
    /// Whether the external purchase notice can show.
    #[crosstive::platforms(ios)]
    async fn can_present_external_purchase_notice_ios(&self) -> Result<bool, IapError>;
    /// Shows the external purchase notice.
    #[crosstive::platforms(ios)]
    async fn present_external_purchase_notice_sheet_ios(&self) -> Result<Json, IapError>;
    /// Opens an external purchase link.
    #[crosstive::platforms(ios)]
    async fn present_external_purchase_link_ios(&self, url: String) -> Result<Json, IapError>;
    /// Whether the app may use custom external purchase links.
    #[crosstive::platforms(ios)]
    async fn is_eligible_for_external_purchase_custom_link_ios(&self) -> Result<bool, IapError>;
    /// Returns a token for a custom external purchase link.
    #[crosstive::platforms(ios)]
    async fn get_external_purchase_custom_link_token_ios(
        &self,
        token_type: String,
    ) -> Result<Json, IapError>;
    /// Shows the notice for a custom external purchase link.
    #[crosstive::platforms(ios)]
    async fn show_external_purchase_custom_link_notice_ios(
        &self,
        notice_type: String,
    ) -> Result<Json, IapError>;
    /// Acknowledges a purchase.
    #[crosstive::platforms(android)]
    async fn acknowledge_purchase_android(&self, purchase_token: String) -> Result<(), IapError>;
    /// Consumes a purchase.
    #[crosstive::platforms(android)]
    async fn consume_purchase_android(&self, purchase_token: String) -> Result<(), IapError>;
    /// Whether a billing program is available.
    #[crosstive::platforms(android)]
    async fn is_billing_program_available_android(&self, program: String)
    -> Result<Json, IapError>;
    /// Creates the details a billing program reports.
    #[crosstive::platforms(android)]
    async fn create_billing_program_reporting_details_android(
        &self,
        program: String,
        developer_billing_type: Option<String>,
    ) -> Result<Json, IapError>;
    /// Returns what a billing choice screen shows. `params` is a `GetBillingChoiceInfoParamsAndroid`.
    #[crosstive::platforms(android)]
    async fn get_billing_choice_info_android(&self, params: Json) -> Result<Json, IapError>;
    /// Opens a billing program's link. `params` is a `LaunchExternalLinkParamsAndroid`.
    #[crosstive::platforms(android)]
    async fn launch_external_link_android(&self, params: Json) -> Result<bool, IapError>;
    /// Shows the alternative billing dialog.
    #[crosstive::platforms(android)]
    async fn show_alternative_billing_only_information_dialog_android(
        &self,
    ) -> Result<Json, IapError>;
    /// Shows a billing program's dialog. `params` is a `BillingProgramInformationDialogParamsAndroid`.
    #[crosstive::platforms(android)]
    async fn show_billing_program_information_dialog_android(
        &self,
        params: Json,
    ) -> Result<Json, IapError>;
    /// Shows the store's in-app messages. `params` is an `InAppMessageParamsAndroid`.
    #[crosstive::platforms(android)]
    async fn show_in_app_messages_android(&self, params: Json) -> Result<Json, IapError>;
    /// A purchase changed. Replayed transactions are included.
    #[crosstive::event]
    fn purchase_updated(&self) -> Json;
    /// A purchase failed.
    #[crosstive::event]
    fn purchase_error(&self) -> Json;
    /// A subscription has a billing problem.
    #[crosstive::event]
    fn subscription_billing_issue(&self) -> Json;
    /// The user tapped a promoted product in the App Store.
    #[crosstive::platforms(ios)]
    #[crosstive::event]
    fn promoted_product_ios(&self) -> Json;
    /// The user chose the app's own billing.
    #[crosstive::platforms(android)]
    #[crosstive::event]
    fn user_choice_billing_android(&self) -> Json;
    /// The user chose the developer's billing.
    #[crosstive::platforms(android)]
    #[crosstive::event]
    fn developer_provided_billing_android(&self) -> Json;
}

/// Why an operation failed.
#[crosstive::error]
pub enum IapError {
    /// The store or OpenIAP reported a failure.
    Failed {
        /// The JSON form of OpenIAP's `PurchaseError`.
        details: Json,
    },
}
