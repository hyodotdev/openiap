//! Microsoft Store adapter: same product / purchase / error shapes as the Stripe and Paddle (hosted checkout) adapter in `packages/web`.

pub mod mapping;

#[cfg(windows)]
pub mod store;

pub use mapping::{
    map_hresult, map_purchase, missing_store_ids, parse_store_ids, AppListing, BillingPeriod,
    ConsumableManager, ErrorCode, PeriodUnit, Product, ProductKind, PurchaseError, PurchaseResult,
    PurchaseStatus, StoreOwnership, UnfulfilledConsumable, E_STORE_NOT_ASSOCIATED, STORE_ID,
};
