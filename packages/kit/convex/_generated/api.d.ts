/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as ResendOTP from "../ResendOTP.js";
import type * as analytics_action from "../analytics/action.js";
import type * as apiKeys_helpers from "../apiKeys/helpers.js";
import type * as apiKeys_internal from "../apiKeys/internal.js";
import type * as apiKeys_mutation from "../apiKeys/mutation.js";
import type * as apiKeys_query from "../apiKeys/query.js";
import type * as auth from "../auth.js";
import type * as authWindow from "../authWindow.js";
import type * as certificates_apple_root_certificates from "../certificates/apple_root_certificates.js";
import type * as cli_internal from "../cli/internal.js";
import type * as cli_mutation from "../cli/mutation.js";
import type * as cli_query from "../cli/query.js";
import type * as cli_scope from "../cli/scope.js";
import type * as cli_source from "../cli/source.js";
import type * as commerce_capabilities from "../commerce/capabilities.js";
import type * as commerce_contract from "../commerce/contract.js";
import type * as commerce_delivery from "../commerce/delivery.js";
import type * as commerce_deliveryState from "../commerce/deliveryState.js";
import type * as commerce_destinations from "../commerce/destinations.js";
import type * as commerce_internal from "../commerce/internal.js";
import type * as commerce_signing from "../commerce/signing.js";
import type * as crons from "../crons.js";
import type * as entitlements_logic from "../entitlements/logic.js";
import type * as entitlements_mutation from "../entitlements/mutation.js";
import type * as entitlements_query from "../entitlements/query.js";
import type * as entitlements_shared from "../entitlements/shared.js";
import type * as externalCheckouts_action from "../externalCheckouts/action.js";
import type * as externalCheckouts_config from "../externalCheckouts/config.js";
import type * as externalCheckouts_model from "../externalCheckouts/model.js";
import type * as externalCheckouts_reporters from "../externalCheckouts/reporters.js";
import type * as externalCheckouts_state from "../externalCheckouts/state.js";
import type * as externalCheckouts_stripe from "../externalCheckouts/stripe.js";
import type * as files_action from "../files/action.js";
import type * as files_internal from "../files/internal.js";
import type * as files_mutation from "../files/mutation.js";
import type * as files_query from "../files/query.js";
import type * as files_storage from "../files/storage.js";
import type * as files_validation from "../files/validation.js";
import type * as fx_rates from "../fx/rates.js";
import type * as http from "../http.js";
import type * as migrations from "../migrations.js";
import type * as oauth_clients from "../oauth/clients.js";
import type * as oauth_grants from "../oauth/grants.js";
import type * as oauth_internal from "../oauth/internal.js";
import type * as oauth_mutation from "../oauth/mutation.js";
import type * as oauth_query from "../oauth/query.js";
import type * as oauth_request from "../oauth/request.js";
import type * as offerings_mutation from "../offerings/mutation.js";
import type * as offerings_query from "../offerings/query.js";
import type * as offerings_shared from "../offerings/shared.js";
import type * as orders_action from "../orders/action.js";
import type * as orders_shared from "../orders/shared.js";
import type * as organizations_internal from "../organizations/internal.js";
import type * as organizations_mutation from "../organizations/mutation.js";
import type * as organizations_query from "../organizations/query.js";
import type * as organizations_reservedSlugs from "../organizations/reservedSlugs.js";
import type * as organizations_roles from "../organizations/roles.js";
import type * as plans from "../plans.js";
import type * as products_asc from "../products/asc.js";
import type * as products_ascReview from "../products/ascReview.js";
import type * as products_catalog from "../products/catalog.js";
import type * as products_clientPayloadHttp from "../products/clientPayloadHttp.js";
import type * as products_clientPayloads from "../products/clientPayloads.js";
import type * as products_jobs from "../products/jobs.js";
import type * as products_jwt from "../products/jwt.js";
import type * as products_localizations from "../products/localizations.js";
import type * as products_mutation from "../products/mutation.js";
import type * as products_play from "../products/play.js";
import type * as products_query from "../products/query.js";
import type * as products_regions from "../products/regions.js";
import type * as products_sync from "../products/sync.js";
import type * as products_syncResult from "../products/syncResult.js";
import type * as projects_helpers from "../projects/helpers.js";
import type * as projects_internal from "../projects/internal.js";
import type * as projects_mutation from "../projects/mutation.js";
import type * as projects_query from "../projects/query.js";
import type * as projects_setupStatus from "../projects/setupStatus.js";
import type * as projects_writable from "../projects/writable.js";
import type * as purchaseIssues_evidence from "../purchaseIssues/evidence.js";
import type * as purchaseIssues_internal from "../purchaseIssues/internal.js";
import type * as purchaseIssues_query from "../purchaseIssues/query.js";
import type * as purchaseIssues_shared from "../purchaseIssues/shared.js";
import type * as purchases_action from "../purchases/action.js";
import type * as purchases_amazon from "../purchases/amazon.js";
import type * as purchases_amazonReceipt from "../purchases/amazonReceipt.js";
import type * as purchases_android from "../purchases/android.js";
import type * as purchases_binding from "../purchases/binding.js";
import type * as purchases_cleanup from "../purchases/cleanup.js";
import type * as purchases_directStoreVerdict from "../purchases/directStoreVerdict.js";
import type * as purchases_directStores from "../purchases/directStores.js";
import type * as purchases_errors from "../purchases/errors.js";
import type * as purchases_horizon from "../purchases/horizon.js";
import type * as purchases_identity from "../purchases/identity.js";
import type * as purchases_internal from "../purchases/internal.js";
import type * as purchases_ios from "../purchases/ios.js";
import type * as purchases_microsoft from "../purchases/microsoft.js";
import type * as purchases_mutation from "../purchases/mutation.js";
import type * as purchases_paddle from "../purchases/paddle.js";
import type * as purchases_purchaseState from "../purchases/purchaseState.js";
import type * as purchases_query from "../purchases/query.js";
import type * as purchases_retry from "../purchases/retry.js";
import type * as purchases_shared from "../purchases/shared.js";
import type * as purchases_stats from "../purchases/stats.js";
import type * as purchases_stripe from "../purchases/stripe.js";
import type * as purchases_verificationAdmission from "../purchases/verificationAdmission.js";
import type * as purchases_verificationInput from "../purchases/verificationInput.js";
import type * as purchases_verificationJobCrypto from "../purchases/verificationJobCrypto.js";
import type * as purchases_verificationJobModel from "../purchases/verificationJobModel.js";
import type * as purchases_verificationJobQueue from "../purchases/verificationJobQueue.js";
import type * as purchases_verificationJobState from "../purchases/verificationJobState.js";
import type * as purchases_verificationJobs from "../purchases/verificationJobs.js";
import type * as purchases_verificationSource from "../purchases/verificationSource.js";
import type * as purchases_verificationVerdict from "../purchases/verificationVerdict.js";
import type * as sponsorship_action from "../sponsorship/action.js";
import type * as sponsorship_email from "../sponsorship/email.js";
import type * as sponsorship_internal from "../sponsorship/internal.js";
import type * as sponsorship_links from "../sponsorship/links.js";
import type * as sponsorship_logic from "../sponsorship/logic.js";
import type * as sponsorship_query from "../sponsorship/query.js";
import type * as subscriptions_accessHistory from "../subscriptions/accessHistory.js";
import type * as subscriptions_action from "../subscriptions/action.js";
import type * as subscriptions_amazon from "../subscriptions/amazon.js";
import type * as subscriptions_analyticsFacts from "../subscriptions/analyticsFacts.js";
import type * as subscriptions_erasure from "../subscriptions/erasure.js";
import type * as subscriptions_internal from "../subscriptions/internal.js";
import type * as subscriptions_limits from "../subscriptions/limits.js";
import type * as subscriptions_monthlyMicros from "../subscriptions/monthlyMicros.js";
import type * as subscriptions_mutation from "../subscriptions/mutation.js";
import type * as subscriptions_query from "../subscriptions/query.js";
import type * as subscriptions_resync from "../subscriptions/resync.js";
import type * as subscriptions_revenueCohorts from "../subscriptions/revenueCohorts.js";
import type * as subscriptions_revenueCounters from "../subscriptions/revenueCounters.js";
import type * as subscriptions_revenueDiscovery from "../subscriptions/revenueDiscovery.js";
import type * as subscriptions_revenueMetrics from "../subscriptions/revenueMetrics.js";
import type * as subscriptions_selectLatest from "../subscriptions/selectLatest.js";
import type * as subscriptions_stateMachine from "../subscriptions/stateMachine.js";
import type * as subscriptions_stats from "../subscriptions/stats.js";
import type * as userProfiles_action from "../userProfiles/action.js";
import type * as userProfiles_internal from "../userProfiles/internal.js";
import type * as userProfiles_mutation from "../userProfiles/mutation.js";
import type * as userProfiles_query from "../userProfiles/query.js";
import type * as users_internal from "../users/internal.js";
import type * as users_query from "../users/query.js";
import type * as utils_concurrency from "../utils/concurrency.js";
import type * as utils_correlationId from "../utils/correlationId.js";
import type * as utils_currency from "../utils/currency.js";
import type * as utils_errors from "../utils/errors.js";
import type * as utils_helpers from "../utils/helpers.js";
import type * as utils_httpResponse from "../utils/httpResponse.js";
import type * as utils_sha256 from "../utils/sha256.js";
import type * as utils_validation from "../utils/validation.js";
import type * as webhooks_amazon from "../webhooks/amazon.js";
import type * as webhooks_amazonShared from "../webhooks/amazonShared.js";
import type * as webhooks_amazonSns from "../webhooks/amazonSns.js";
import type * as webhooks_apple from "../webhooks/apple.js";
import type * as webhooks_google from "../webhooks/google.js";
import type * as webhooks_inbound from "../webhooks/inbound.js";
import type * as webhooks_internal from "../webhooks/internal.js";
import type * as webhooks_shared from "../webhooks/shared.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  ResendOTP: typeof ResendOTP;
  "analytics/action": typeof analytics_action;
  "apiKeys/helpers": typeof apiKeys_helpers;
  "apiKeys/internal": typeof apiKeys_internal;
  "apiKeys/mutation": typeof apiKeys_mutation;
  "apiKeys/query": typeof apiKeys_query;
  auth: typeof auth;
  authWindow: typeof authWindow;
  "certificates/apple_root_certificates": typeof certificates_apple_root_certificates;
  "cli/internal": typeof cli_internal;
  "cli/mutation": typeof cli_mutation;
  "cli/query": typeof cli_query;
  "cli/scope": typeof cli_scope;
  "cli/source": typeof cli_source;
  "commerce/capabilities": typeof commerce_capabilities;
  "commerce/contract": typeof commerce_contract;
  "commerce/delivery": typeof commerce_delivery;
  "commerce/deliveryState": typeof commerce_deliveryState;
  "commerce/destinations": typeof commerce_destinations;
  "commerce/internal": typeof commerce_internal;
  "commerce/signing": typeof commerce_signing;
  crons: typeof crons;
  "entitlements/logic": typeof entitlements_logic;
  "entitlements/mutation": typeof entitlements_mutation;
  "entitlements/query": typeof entitlements_query;
  "entitlements/shared": typeof entitlements_shared;
  "externalCheckouts/action": typeof externalCheckouts_action;
  "externalCheckouts/config": typeof externalCheckouts_config;
  "externalCheckouts/model": typeof externalCheckouts_model;
  "externalCheckouts/reporters": typeof externalCheckouts_reporters;
  "externalCheckouts/state": typeof externalCheckouts_state;
  "externalCheckouts/stripe": typeof externalCheckouts_stripe;
  "files/action": typeof files_action;
  "files/internal": typeof files_internal;
  "files/mutation": typeof files_mutation;
  "files/query": typeof files_query;
  "files/storage": typeof files_storage;
  "files/validation": typeof files_validation;
  "fx/rates": typeof fx_rates;
  http: typeof http;
  migrations: typeof migrations;
  "oauth/clients": typeof oauth_clients;
  "oauth/grants": typeof oauth_grants;
  "oauth/internal": typeof oauth_internal;
  "oauth/mutation": typeof oauth_mutation;
  "oauth/query": typeof oauth_query;
  "oauth/request": typeof oauth_request;
  "offerings/mutation": typeof offerings_mutation;
  "offerings/query": typeof offerings_query;
  "offerings/shared": typeof offerings_shared;
  "orders/action": typeof orders_action;
  "orders/shared": typeof orders_shared;
  "organizations/internal": typeof organizations_internal;
  "organizations/mutation": typeof organizations_mutation;
  "organizations/query": typeof organizations_query;
  "organizations/reservedSlugs": typeof organizations_reservedSlugs;
  "organizations/roles": typeof organizations_roles;
  plans: typeof plans;
  "products/asc": typeof products_asc;
  "products/ascReview": typeof products_ascReview;
  "products/catalog": typeof products_catalog;
  "products/clientPayloadHttp": typeof products_clientPayloadHttp;
  "products/clientPayloads": typeof products_clientPayloads;
  "products/jobs": typeof products_jobs;
  "products/jwt": typeof products_jwt;
  "products/localizations": typeof products_localizations;
  "products/mutation": typeof products_mutation;
  "products/play": typeof products_play;
  "products/query": typeof products_query;
  "products/regions": typeof products_regions;
  "products/sync": typeof products_sync;
  "products/syncResult": typeof products_syncResult;
  "projects/helpers": typeof projects_helpers;
  "projects/internal": typeof projects_internal;
  "projects/mutation": typeof projects_mutation;
  "projects/query": typeof projects_query;
  "projects/setupStatus": typeof projects_setupStatus;
  "projects/writable": typeof projects_writable;
  "purchaseIssues/evidence": typeof purchaseIssues_evidence;
  "purchaseIssues/internal": typeof purchaseIssues_internal;
  "purchaseIssues/query": typeof purchaseIssues_query;
  "purchaseIssues/shared": typeof purchaseIssues_shared;
  "purchases/action": typeof purchases_action;
  "purchases/amazon": typeof purchases_amazon;
  "purchases/amazonReceipt": typeof purchases_amazonReceipt;
  "purchases/android": typeof purchases_android;
  "purchases/binding": typeof purchases_binding;
  "purchases/cleanup": typeof purchases_cleanup;
  "purchases/directStoreVerdict": typeof purchases_directStoreVerdict;
  "purchases/directStores": typeof purchases_directStores;
  "purchases/errors": typeof purchases_errors;
  "purchases/horizon": typeof purchases_horizon;
  "purchases/identity": typeof purchases_identity;
  "purchases/internal": typeof purchases_internal;
  "purchases/ios": typeof purchases_ios;
  "purchases/microsoft": typeof purchases_microsoft;
  "purchases/mutation": typeof purchases_mutation;
  "purchases/paddle": typeof purchases_paddle;
  "purchases/purchaseState": typeof purchases_purchaseState;
  "purchases/query": typeof purchases_query;
  "purchases/retry": typeof purchases_retry;
  "purchases/shared": typeof purchases_shared;
  "purchases/stats": typeof purchases_stats;
  "purchases/stripe": typeof purchases_stripe;
  "purchases/verificationAdmission": typeof purchases_verificationAdmission;
  "purchases/verificationInput": typeof purchases_verificationInput;
  "purchases/verificationJobCrypto": typeof purchases_verificationJobCrypto;
  "purchases/verificationJobModel": typeof purchases_verificationJobModel;
  "purchases/verificationJobQueue": typeof purchases_verificationJobQueue;
  "purchases/verificationJobState": typeof purchases_verificationJobState;
  "purchases/verificationJobs": typeof purchases_verificationJobs;
  "purchases/verificationSource": typeof purchases_verificationSource;
  "purchases/verificationVerdict": typeof purchases_verificationVerdict;
  "sponsorship/action": typeof sponsorship_action;
  "sponsorship/email": typeof sponsorship_email;
  "sponsorship/internal": typeof sponsorship_internal;
  "sponsorship/links": typeof sponsorship_links;
  "sponsorship/logic": typeof sponsorship_logic;
  "sponsorship/query": typeof sponsorship_query;
  "subscriptions/accessHistory": typeof subscriptions_accessHistory;
  "subscriptions/action": typeof subscriptions_action;
  "subscriptions/amazon": typeof subscriptions_amazon;
  "subscriptions/analyticsFacts": typeof subscriptions_analyticsFacts;
  "subscriptions/erasure": typeof subscriptions_erasure;
  "subscriptions/internal": typeof subscriptions_internal;
  "subscriptions/limits": typeof subscriptions_limits;
  "subscriptions/monthlyMicros": typeof subscriptions_monthlyMicros;
  "subscriptions/mutation": typeof subscriptions_mutation;
  "subscriptions/query": typeof subscriptions_query;
  "subscriptions/resync": typeof subscriptions_resync;
  "subscriptions/revenueCohorts": typeof subscriptions_revenueCohorts;
  "subscriptions/revenueCounters": typeof subscriptions_revenueCounters;
  "subscriptions/revenueDiscovery": typeof subscriptions_revenueDiscovery;
  "subscriptions/revenueMetrics": typeof subscriptions_revenueMetrics;
  "subscriptions/selectLatest": typeof subscriptions_selectLatest;
  "subscriptions/stateMachine": typeof subscriptions_stateMachine;
  "subscriptions/stats": typeof subscriptions_stats;
  "userProfiles/action": typeof userProfiles_action;
  "userProfiles/internal": typeof userProfiles_internal;
  "userProfiles/mutation": typeof userProfiles_mutation;
  "userProfiles/query": typeof userProfiles_query;
  "users/internal": typeof users_internal;
  "users/query": typeof users_query;
  "utils/concurrency": typeof utils_concurrency;
  "utils/correlationId": typeof utils_correlationId;
  "utils/currency": typeof utils_currency;
  "utils/errors": typeof utils_errors;
  "utils/helpers": typeof utils_helpers;
  "utils/httpResponse": typeof utils_httpResponse;
  "utils/sha256": typeof utils_sha256;
  "utils/validation": typeof utils_validation;
  "webhooks/amazon": typeof webhooks_amazon;
  "webhooks/amazonShared": typeof webhooks_amazonShared;
  "webhooks/amazonSns": typeof webhooks_amazonSns;
  "webhooks/apple": typeof webhooks_apple;
  "webhooks/google": typeof webhooks_google;
  "webhooks/inbound": typeof webhooks_inbound;
  "webhooks/internal": typeof webhooks_internal;
  "webhooks/shared": typeof webhooks_shared;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  migrations: import("@convex-dev/migrations/_generated/component.js").ComponentApi<"migrations">;
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
};
