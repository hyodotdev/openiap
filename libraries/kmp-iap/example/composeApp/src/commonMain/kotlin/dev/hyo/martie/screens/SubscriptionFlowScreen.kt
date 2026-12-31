package dev.hyo.martie.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavController
import dev.hyo.martie.theme.AppColors
import dev.hyo.martie.utils.swipeToBack
import io.github.hyochan.kmpiap.PurchaseException
import io.github.hyochan.kmpiap.PurchaseFlowStatus
import io.github.hyochan.kmpiap.kmpIapInstance
import io.github.hyochan.kmpiap.openiap.FetchProductsResultSubscriptions
import io.github.hyochan.kmpiap.openiap.PricingPhaseAndroid
import io.github.hyochan.kmpiap.openiap.RequestPurchaseProps
import io.github.hyochan.kmpiap.openiap.RequestSubscriptionPropsByPlatforms
import io.github.hyochan.kmpiap.openiap.RequestSubscriptionIosProps
import io.github.hyochan.kmpiap.openiap.RequestSubscriptionAndroidProps
import io.github.hyochan.kmpiap.openiap.ProductQueryType
import io.github.hyochan.kmpiap.openiap.ProductRequest
import io.github.hyochan.kmpiap.openiap.ProductSubscription
import io.github.hyochan.kmpiap.openiap.QueryResolver
import io.github.hyochan.kmpiap.openiap.ActiveSubscription
import io.github.hyochan.kmpiap.openiap.SubscriptionOffer
import io.github.hyochan.kmpiap.openiap.ProductSubscriptionAndroid
import io.github.hyochan.kmpiap.openiap.ProductSubscriptionIOS
import io.github.hyochan.kmpiap.openiap.ProductSubscriptionWeb
import io.github.hyochan.kmpiap.openiap.ProductSubscriptionWindows
import io.github.hyochan.kmpiap.openiap.IapStore
import io.github.hyochan.kmpiap.openiap.Purchase
import io.github.hyochan.kmpiap.openiap.PurchaseState
import io.github.hyochan.kmpiap.openiap.SubscriptionProductReplacementParamsAndroid
import io.github.hyochan.kmpiap.openiap.SubscriptionReplacementModeAndroid
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.filter
import kotlin.time.Instant
import kotlinx.datetime.TimeZone
import kotlinx.datetime.toLocalDateTime

private val SUBSCRIPTION_IDS = SubscriptionProductIds

/**
 * Helper function to format epoch milliseconds to LocalDateTime string
 */
private fun Long.toFormattedDate(): String {
    return Instant.fromEpochMilliseconds(this)
        .toLocalDateTime(TimeZone.currentSystemDefault())
        .toString()
}

// Amazon reports a term under its base SKU; the screen lists it under the term.
private suspend fun loadActiveSubscriptions(): List<ActiveSubscription> =
    kmpIapInstance.getActiveSubscriptions(SubscriptionQueryIds).mapNotNull { subscription ->
        subscriptionProductId(subscription.productId, subscription.currentPlanId)?.let {
            subscription.copy(productId = it)
        }
    }

/** Without the current plan's token, Google Play sells a second subscription. */
private suspend fun currentPlayPlan(targetProductId: String): Purchase? =
    kmpIapInstance.getAvailablePurchases().firstOrNull {
        it.store == IapStore.Google &&
            it.purchaseState == PurchaseState.Purchased &&
            it.productId != targetProductId &&
            it.productId in SubscriptionQueryIds &&
            !it.purchaseToken.isNullOrEmpty()
    }

/** The plan Play sells by default: the last phase of the first offer. */
private fun soldPlan(target: ProductSubscription): PricingPhaseAndroid? =
    (target as? ProductSubscriptionAndroid)?.subscriptionOffers?.firstOrNull()
        ?.pricingPhasesAndroid?.pricingPhaseList?.lastOrNull()

/** Play only allows a full-price change into a prepaid plan. */
private fun replacementModeFor(target: ProductSubscription): SubscriptionReplacementModeAndroid {
    return if (soldPlan(target)?.recurrenceMode == 3) {
        SubscriptionReplacementModeAndroid.ChargeFullPrice
    } else {
        SubscriptionReplacementModeAndroid.WithoutProration
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SubscriptionFlowScreen(navController: NavController) {
    val scope = rememberCoroutineScope()

    var isConnecting by remember { mutableStateOf(true) }
    var isLoadingProducts by remember { mutableStateOf(false) }
    var isProcessing by remember { mutableStateOf(false) }
    var purchaseResult by remember { mutableStateOf<String?>(null) }
    var catalogResult by remember { mutableStateOf<String?>(null) }
    
    var connected by remember { mutableStateOf(false) }
    var subscriptions by remember { mutableStateOf<List<ProductSubscription>>(emptyList()) }
    var activeSubscriptions by remember { mutableStateOf<List<ActiveSubscription>>(emptyList()) }
    var hasActiveSubscription by remember { mutableStateOf(false) }

    val verificationMethod = ExamplePurchaseFlow.verificationMethod
    var showVerificationDialog by remember { mutableStateOf(false) }

    // The app's flow confirms and finishes every purchase; this screen shows the outcome.
    LaunchedEffect(Unit) {
        launch {
            ExamplePurchaseFlow.flow.outcomes
                .filter { subscriptionProductId(it.purchase) in SUBSCRIPTION_IDS }
                .collect { outcome ->
                    isProcessing = false
                    purchaseResult = outcome.resultText()
                    if (outcome.status !is PurchaseFlowStatus.Entitled) return@collect
                    try {
                        activeSubscriptions = loadActiveSubscriptions()
                        hasActiveSubscription = activeSubscriptions.any { it.isActive }
                    } catch (e: CancellationException) {
                        throw e
                    } catch (e: Exception) {
                        println("Subscription refresh failed: ${e.message}")
                    }
                }
        }
        
        launch {
            kmpIapInstance.purchaseErrorListener.collect { error ->
                isProcessing = false
                purchaseResult = error.resultText("Subscription")
                println("[KMP-IAP Example] $purchaseResult")
            }
        }
    }
    
    // Initialize connection and load subscriptions
    LaunchedEffect(Unit) {
        scope.launch {
            // Step 1: Initialize connection
            isConnecting = true
            try {
                val connectionResult = kmpIapInstance.initConnection()
                connected = connectionResult
                
                if (!connectionResult) {
                    catalogResult = "Failed to connect to store"
                    return@launch
                }

                // Step 2: Connection successful, load subscriptions immediately
                isConnecting = false
                isLoadingProducts = true
                
                // Load active subscriptions and subscription products in parallel.
                // The timeout's scope owns both, so a failure reaches the catch below.
                val results = withTimeoutOrNull(10000) {
                    val active = async {
                        try {
                            loadActiveSubscriptions()
                        } catch (e: CancellationException) {
                            throw e
                        } catch (e: Exception) {
                            println("Failed to get active subscriptions: ${e.message}")
                            emptyList()
                        }
                    }
                    val result = (kmpIapInstance as QueryResolver).fetchProducts(
                        ProductRequest(
                            skus = SUBSCRIPTION_IDS,
                            type = ProductQueryType.Subs
                        )
                    )
                    Pair(
                        active.await(),
                        (result as? FetchProductsResultSubscriptions)?.value.orEmpty()
                    )
                } ?: Pair(emptyList(), emptyList())
                
                // Process results
                activeSubscriptions = results.first
                hasActiveSubscription = activeSubscriptions.any { it.isActive }
                val subscriptionProducts = results.second
                
                // Process subscription products
                subscriptions = subscriptionProducts
                
                if (subscriptions.isEmpty()) {
                    catalogResult = "No subscriptions found for IDs: ${SUBSCRIPTION_IDS.joinToString()}"
                }
                
            } catch (e: Exception) {
                catalogResult = "Initialization error: ${e.message}"
                connected = false
            } finally {
                isConnecting = false
                isLoadingProducts = false
            }
        }
    }
    
    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Subscription Flow") },
                navigationIcon = {
                    IconButton(onClick = { navController.popBackStack() }) {
                        Icon(
                            Icons.AutoMirrored.Filled.ArrowBack,
                            contentDescription = "Back"
                        )
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = Color.White,
                    titleContentColor = AppColors.OnSurface
                )
            )
        }
    ) { paddingValues ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues)
                .background(AppColors.Background)
                .swipeToBack(navController)
                .verticalScroll(rememberScrollState())
                .padding(16.dp)
        ) {
            // Status Card
            Card(
                modifier = Modifier.fillMaxWidth(),
                colors = CardDefaults.cardColors(
                    containerColor = if (connected) AppColors.Success else AppColors.Surface
                ),
                shape = RoundedCornerShape(12.dp)
            ) {
                Row(
                    modifier = Modifier.padding(16.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    if (isConnecting) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(20.dp),
                            strokeWidth = 2.dp,
                            color = if (connected) Color.White else AppColors.Primary
                        )
                        Spacer(modifier = Modifier.width(12.dp))
                    }
                    Text(
                        text = when {
                            isConnecting -> "Connecting..."
                            connected -> "✓ Connected to Store"
                            else -> "Not connected"
                        },
                        fontWeight = FontWeight.Medium,
                        color = if (connected) Color.White else AppColors.OnSurface
                    )
                }
            }
            
            Spacer(modifier = Modifier.height(12.dp))

            // Verification Method Selector
            Card(
                modifier = Modifier.fillMaxWidth(),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                shape = RoundedCornerShape(12.dp)
            ) {
                Column(
                    modifier = Modifier.padding(16.dp)
                ) {
                    Text(
                        text = "Subscription Verification",
                        fontSize = 14.sp,
                        color = AppColors.Secondary
                    )

                    Spacer(modifier = Modifier.height(8.dp))

                    Card(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { showVerificationDialog = true },
                        colors = CardDefaults.cardColors(containerColor = AppColors.Background),
                        shape = RoundedCornerShape(8.dp)
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(12.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "${verificationMethod.icon} ${verificationMethod.label}",
                                fontSize = 16.sp,
                                fontWeight = FontWeight.Medium,
                                color = AppColors.OnSurface
                            )
                            Text(
                                text = "Tap to change",
                                fontSize = 12.sp,
                                color = AppColors.Secondary
                            )
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(20.dp))

            // Active Subscription Status
            if (hasActiveSubscription) {
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    colors = CardDefaults.cardColors(
                        containerColor = AppColors.Success.copy(alpha = 0.1f)
                    ),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp)
                    ) {
                        Text(
                            text = "Active Subscriptions (${activeSubscriptions.size})",
                            fontWeight = FontWeight.Bold,
                            fontSize = 16.sp,
                            color = AppColors.OnSurface
                        )
                        
                        activeSubscriptions.forEach { activeSub ->
                            Spacer(modifier = Modifier.height(8.dp))
                            Column {
                                Text(
                                    text = "• ${activeSub.productId}",
                                    fontSize = 14.sp,
                                    color = AppColors.OnSurface
                                )
                                
                                // Show iOS-specific info
                                activeSub.expirationDateIOS?.let { expDate ->
                                    val expiration = expDate.toLong().toFormattedDate()
                                    Text(
                                        text = "  Expires: $expiration",
                                        fontSize = 12.sp,
                                        color = AppColors.Secondary
                                    )
                                }
                                
                                activeSub.environmentIOS?.let { env ->
                                    Text(
                                        text = "  Environment: $env",
                                        fontSize = 12.sp,
                                        color = AppColors.Secondary
                                    )
                                }
                                
                                activeSub.daysUntilExpirationIOS?.let { days ->
                                    Text(
                                        text = "  Days until expiration: $days",
                                        fontSize = 12.sp,
                                        color = if (days <= 7) AppColors.Error else AppColors.Secondary
                                    )
                                }

                                // Show renewalInfoIOS details
                                activeSub.renewalInfoIOS?.let { renewalInfo ->
                                    Spacer(modifier = Modifier.height(8.dp))

                                    Card(
                                        modifier = Modifier.fillMaxWidth(),
                                        colors = CardDefaults.cardColors(
                                            containerColor = AppColors.Background
                                        ),
                                        shape = RoundedCornerShape(6.dp)
                                    ) {
                                        Column(
                                            modifier = Modifier.padding(8.dp)
                                        ) {
                                            Text(
                                                text = "Renewal Info (iOS)",
                                                fontSize = 11.sp,
                                                fontWeight = FontWeight.Bold,
                                                color = AppColors.InfoPurple
                                            )

                                            Spacer(modifier = Modifier.height(4.dp))

                                            // Auto-Renew Status
                                            Row(
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Text(
                                                    text = if (renewalInfo.willAutoRenew) "✅ Auto-Renew" else "⚠️ Won't Auto-Renew",
                                                    fontSize = 11.sp,
                                                    fontWeight = FontWeight.Medium,
                                                    color = if (renewalInfo.willAutoRenew) AppColors.Success else AppColors.Orange
                                                )
                                            }

                                            // Pending Upgrade Detection
                                            renewalInfo.pendingUpgradeProductId?.let { upgradeId ->
                                                Spacer(modifier = Modifier.height(4.dp))
                                                Text(
                                                    text = "🔵 Upgrade Pending → $upgradeId",
                                                    fontSize = 11.sp,
                                                    color = AppColors.InfoBlue,
                                                    fontWeight = FontWeight.Medium
                                                )
                                            }

                                            // Next Renewal Date
                                            renewalInfo.renewalDate?.let { renewalDate ->
                                                Spacer(modifier = Modifier.height(4.dp))
                                                val date = renewalDate.toLong().toFormattedDate()
                                                Text(
                                                    text = "Next Renewal: $date",
                                                    fontSize = 10.sp,
                                                    color = AppColors.Secondary
                                                )
                                            }

                                            // Expiration Reason (if cancelled)
                                            renewalInfo.expirationReason?.let { reason ->
                                                Spacer(modifier = Modifier.height(4.dp))
                                                Text(
                                                    text = "Expiration Reason: $reason",
                                                    fontSize = 10.sp,
                                                    color = AppColors.Error
                                                )
                                            }

                                            // Billing Retry Status
                                            if (renewalInfo.isInBillingRetry == true) {
                                                Spacer(modifier = Modifier.height(4.dp))
                                                Column {
                                                    Text(
                                                        text = "🟣 Billing Retry in Progress",
                                                        fontSize = 11.sp,
                                                        color = AppColors.Purple,
                                                        fontWeight = FontWeight.Medium
                                                    )
                                                    renewalInfo.gracePeriodExpirationDate?.let { graceDate ->
                                                        val grace = graceDate.toLong().toFormattedDate()
                                                        Text(
                                                            text = "Grace Period Ends: $grace",
                                                            fontSize = 10.sp,
                                                            color = AppColors.Secondary
                                                        )
                                                    }
                                                }
                                            }

                                            // Price Increase Status
                                            renewalInfo.priceIncreaseStatus?.let { status ->
                                                Spacer(modifier = Modifier.height(4.dp))
                                                Text(
                                                    text = "Price Increase: $status",
                                                    fontSize = 10.sp,
                                                    color = AppColors.Secondary
                                                )
                                            }

                                            // Auto-Renew Preference (if different from current product)
                                            renewalInfo.autoRenewPreference?.let { preference ->
                                                if (preference != activeSub.productId) {
                                                    Spacer(modifier = Modifier.height(4.dp))
                                                    Text(
                                                        text = "Will renew as: $preference",
                                                        fontSize = 10.sp,
                                                        color = AppColors.Secondary
                                                    )
                                                }
                                            }
                                        }
                                    }
                                }

                                // Show Android-specific info
                                activeSub.autoRenewingAndroid?.let { autoRenew ->
                                    Text(
                                        text = "  Auto-renewing: ${if (autoRenew) "Yes" else "No"}",
                                        fontSize = 12.sp,
                                        color = AppColors.Secondary
                                    )
                                }

                                if (
                                    activeSub.daysUntilExpirationIOS?.let {
                                        it in 0.0..7.0
                                    } == true
                                ) {
                                    Text(
                                        text = "  ⚠️ Expiring soon!",
                                        fontSize = 12.sp,
                                        color = AppColors.Warning,
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                            }
                        }
                    }
                }
                
                Spacer(modifier = Modifier.height(20.dp))
            }

            // Upgrade Detection Section
            activeSubscriptions.firstOrNull { it.renewalInfoIOS?.pendingUpgradeProductId != null }?.let { upgrading ->
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    colors = CardDefaults.cardColors(
                        containerColor = AppColors.UpgradeBackground
                    ),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp)
                    ) {
                        Text(
                            text = "🔵 Subscription Upgrade Detected",
                            fontWeight = FontWeight.Bold,
                            fontSize = 16.sp,
                            color = AppColors.InfoBlue
                        )

                        Spacer(modifier = Modifier.height(8.dp))

                        Text(
                            text = "Current Plan: ${upgrading.productId}",
                            fontSize = 14.sp,
                            color = AppColors.OnSurface
                        )

                        upgrading.renewalInfoIOS?.pendingUpgradeProductId?.let { upgradeId ->
                            Text(
                                text = "Upgrading To: $upgradeId",
                                fontSize = 14.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = AppColors.InfoBlue
                            )
                        }

                        upgrading.renewalInfoIOS?.renewalDate?.let { renewalDate ->
                            val date = renewalDate.toLong().toFormattedDate()
                            Text(
                                text = "Effective Date: $date",
                                fontSize = 12.sp,
                                color = AppColors.Secondary
                            )
                        }
                    }
                }

                Spacer(modifier = Modifier.height(20.dp))
            }

            // Cancellation Detection Section
            activeSubscriptions.firstOrNull {
                val info = it.renewalInfoIOS
                info?.willAutoRenew == false && info.pendingUpgradeProductId == null
            }?.let { cancelled ->
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    colors = CardDefaults.cardColors(
                        containerColor = AppColors.CancellationBackground
                    ),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp)
                    ) {
                        Text(
                            text = "🟠 Subscription Cancelled",
                            fontWeight = FontWeight.Bold,
                            fontSize = 16.sp,
                            color = AppColors.Orange
                        )

                        Spacer(modifier = Modifier.height(8.dp))

                        Text(
                            text = "Product: ${cancelled.productId}",
                            fontSize = 14.sp,
                            color = AppColors.OnSurface
                        )

                        Text(
                            text = "Status: Active but won't renew",
                            fontSize = 14.sp,
                            color = AppColors.Secondary
                        )

                        cancelled.expirationDateIOS?.let { expDate ->
                            val expiration = expDate.toLong().toFormattedDate()
                            Text(
                                text = "Expires: $expiration",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = AppColors.Orange
                            )
                        }
                    }
                }

                Spacer(modifier = Modifier.height(20.dp))
            }

            // Subscriptions Section
            Text(
                text = "Available Subscriptions",
                fontSize = 20.sp,
                fontWeight = FontWeight.Bold,
                color = AppColors.OnSurface
            )
            OutlinedButton(
                onClick = {
                    scope.launch {
                        try {
                            kmpIapInstance.deepLinkToSubscriptions()
                        } catch (e: PurchaseException) {
                            purchaseResult = e.error.resultText("Manage subscriptions")
                        }
                    }
                }
            ) {
                Text("Manage Subscriptions")
            }
            
            Spacer(modifier = Modifier.height(12.dp))
            
            catalogResult?.let {
                Text(it, color = AppColors.Secondary)
                Spacer(modifier = Modifier.height(12.dp))
            }

            if (isLoadingProducts) {
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(24.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        CircularProgressIndicator()
                    }
                }
            } else if (subscriptions.isEmpty()) {
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    colors = CardDefaults.cardColors(containerColor = AppColors.Surface),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Text(
                        text = if (connected) "No subscriptions available" else "Connect to load subscriptions",
                        modifier = Modifier.padding(16.dp),
                        color = AppColors.Secondary
                    )
                }
            } else {
                subscriptions.forEach { subscription ->
                    val isSubscribed = activeSubscriptions.any { it.productId == subscription.id }
                    val activeSubscription = activeSubscriptions.find { it.productId == subscription.id }
                    
                    SubscriptionCard(
                        subscription = subscription,
                        isSubscribed = isSubscribed,
                        activeSubscription = activeSubscription,
                        onSubscribe = {
                            if (!isSubscribed) {
                                scope.launch {
                                    isProcessing = true
                                    purchaseResult = null
                                    try {
                                        val playPlan = (subscription as? ProductSubscriptionAndroid)
                                            ?.let { currentPlayPlan(it.id) }
                                        kmpIapInstance.requestPurchase(
                                            RequestPurchaseProps(
                                                request = RequestPurchaseProps.Request.Subscription(
                                                    RequestSubscriptionPropsByPlatforms(
                                                        apple = RequestSubscriptionIosProps(sku = subscription.id, quantity = 1),
                                                        google = RequestSubscriptionAndroidProps(
                                                            skus = listOf(subscription.id),
                                                            purchaseToken = playPlan?.purchaseToken,
                                                            subscriptionProductReplacementParams = playPlan?.let {
                                                                SubscriptionProductReplacementParamsAndroid(
                                                                    oldProductId = it.productId,
                                                                    replacementMode = replacementModeFor(subscription),
                                                                )
                                                            },
                                                        ),
                                                    )
                                                ),
                                                type = ProductQueryType.Subs,
                                            )
                                        )
                                    } catch (e: PurchaseException) {
                                        purchaseResult = e.error.resultText("Subscription")
                                        isProcessing = false
                                    } catch (e: Exception) {
                                        purchaseResult = "Subscription failed: ${e.message}"
                                        isProcessing = false
                                    }
                                }
                            }
                        },
                        isProcessing = isProcessing
                    )
                    Spacer(modifier = Modifier.height(12.dp))
                }
            }
            
            // Purchase Result
            purchaseResult?.let { result ->
                Spacer(modifier = Modifier.height(20.dp))
                
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    colors = CardDefaults.cardColors(
                        containerColor = when {
                            result.contains("✅") -> AppColors.Success.copy(alpha = 0.1f)
                            result.contains("❌") || result.contains("Error", ignoreCase = true) -> AppColors.Error.copy(alpha = 0.1f)
                            result.contains("⚠️") || result.contains("cancelled", ignoreCase = true) -> AppColors.Warning
                            else -> Color.White
                        }
                    ),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp)
                    ) {
                        Text(
                            text = "Subscription Result",
                            fontWeight = FontWeight.Bold,
                            fontSize = 16.sp,
                            color = AppColors.OnSurface
                        )
                        
                        Spacer(modifier = Modifier.height(8.dp))
                        
                        Text(
                            text = result,
                            fontSize = 12.sp,
                            fontFamily = FontFamily.Monospace,
                            color = AppColors.OnSurface
                        )
                    }
                }
            }
        }
    }

    // Verification Method Selection Dialog
    if (showVerificationDialog) {
        AlertDialog(
            onDismissRequest = { showVerificationDialog = false },
            title = {
                Text("Select Verification Method")
            },
            text = {
                Column {
                    Text(
                        text = "Choose how to verify subscriptions after purchase",
                        fontSize = 14.sp,
                        color = AppColors.Secondary
                    )
                    Spacer(modifier = Modifier.height(16.dp))

                    VerificationMethod.entries.forEach { method ->
                        Card(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 4.dp)
                                .clickable {
                                    ExamplePurchaseFlow.select(method)
                                    showVerificationDialog = false
                                },
                            colors = CardDefaults.cardColors(
                                containerColor = if (method == verificationMethod)
                                    AppColors.Primary.copy(alpha = 0.1f)
                                else
                                    AppColors.Background
                            ),
                            shape = RoundedCornerShape(8.dp)
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(12.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = method.icon,
                                    fontSize = 20.sp
                                )
                                Spacer(modifier = Modifier.width(12.dp))
                                Column {
                                    Text(
                                        text = method.label,
                                        fontWeight = FontWeight.Medium,
                                        color = AppColors.OnSurface
                                    )
                                    Text(
                                        text = when (method) {
                                            VerificationMethod.None -> "Leave purchases unfinished until a method is chosen"
                                            VerificationMethod.Local -> "Verify on device (iOS only)"
                                            VerificationMethod.IAPKitLocal -> "IAPKit routed to IAPKIT_BASE_URL"
                                            VerificationMethod.IAPKit -> "Server-side verification via IAPKit"
                                        },
                                        fontSize = 12.sp,
                                        color = AppColors.Secondary
                                    )
                                }
                            }
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { showVerificationDialog = false }) {
                    Text("Cancel")
                }
            }
        )
    }
}

@Composable
fun SubscriptionCard(
    subscription: ProductSubscription,
    isSubscribed: Boolean,
    activeSubscription: ActiveSubscription? = null,
    onSubscribe: () -> Unit,
    isProcessing: Boolean
) {
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .clickable {
                // Log subscription product details to console
                println("\n========== SUBSCRIPTION PRODUCT ==========")
                println("ID: ${subscription.id}")
                println("Title: ${subscription.title}")
                println("Description: ${subscription.description}")
                println("Display Price: ${subscription.displayPrice}")
                println("Currency: ${subscription.currency}")
                println("Price: ${subscription.price}")
                println("Type: ${subscription.type}")
                println("Platform: ${subscription.platform}")

                // Platform-specific details
                when (subscription) {
                    is ProductSubscriptionAndroid -> {
                        println("--- Android Specific ---")
                        println("Subscription Offers: ${subscription.subscriptionOffers.size} offers")
                        subscription.subscriptionOffers.forEach { offer ->
                            println("  - Offer: ${offer.id}")
                            println("    Price: ${offer.displayPrice}")
                            println("    Type: ${offer.type}")
                            println("    Payment Mode: ${offer.paymentMode}")
                            offer.basePlanIdAndroid?.let { println("    Base Plan: $it") }
                            println("    Has offer credential: ${!offer.offerTokenAndroid.isNullOrBlank()}")
                        }
                    }
                    is ProductSubscriptionIOS -> {
                        println("--- iOS Specific ---")
                        println("Subscription Group: ${subscription.subscriptionGroupIdIOS}")
                        subscription.subscriptionOffers?.let { offers ->
                            println("Subscription Offers: ${offers.size} offers")
                            offers.forEach { offer ->
                                println("  - Offer: ${offer.id}")
                                println("    Price: ${offer.displayPrice}")
                                println("    Type: ${offer.type}")
                                println("    Payment Mode: ${offer.paymentMode}")
                                offer.period?.let { println("    Period: ${it.value} ${it.unit}") }
                            }
                        }
                    }
                    is ProductSubscriptionWeb -> {
                        println("--- Web Specific ---")
                        println("Period: ${subscription.subscriptionPeriodWeb.value} ${subscription.subscriptionPeriodWeb.unit}")
                    }
                    is ProductSubscriptionWindows -> {
                        println("--- Windows Specific ---")
                        println("Period: ${subscription.subscriptionPeriodWindows.value} ${subscription.subscriptionPeriodWindows.unit}")
                    }
                }

                println("Is Subscribed: $isSubscribed")

                // Log renewal info if available
                activeSubscription?.renewalInfoIOS?.let { renewalInfo ->
                    println("\n--- Renewal Info (iOS) ---")
                    println("willAutoRenew: ${renewalInfo.willAutoRenew}")
                    renewalInfo.pendingUpgradeProductId?.let { println("pendingUpgradeProductId: $it") }
                    renewalInfo.autoRenewPreference?.let { println("autoRenewPreference: $it") }
                    renewalInfo.renewalDate?.let {
                        val date = it.toLong().toFormattedDate()
                        println("renewalDate: $date")
                    }
                    renewalInfo.expirationReason?.let { println("expirationReason: $it") }
                    renewalInfo.gracePeriodExpirationDate?.let {
                        val date = it.toLong().toFormattedDate()
                        println("gracePeriodExpirationDate: $date")
                    }
                    renewalInfo.isInBillingRetry?.let { println("isInBillingRetry: $it") }
                    renewalInfo.priceIncreaseStatus?.let { println("priceIncreaseStatus: $it") }
                    renewalInfo.renewalOfferId?.let { println("renewalOfferId: $it") }
                    renewalInfo.renewalOfferType?.let { println("renewalOfferType: $it") }
                    println("------------------------")
                }
                println("====================================\n")
            },
        colors = CardDefaults.cardColors(containerColor = Color.White),
        shape = RoundedCornerShape(12.dp),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
    ) {
        Column(
            modifier = Modifier.padding(16.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Top
            ) {
                Column(
                    modifier = Modifier.weight(1f)
                ) {
                    Text(
                        text = subscription.title,
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 18.sp,
                        color = AppColors.OnSurface
                    )
                    
                    Spacer(modifier = Modifier.height(4.dp))
                    
                    Text(
                        text = subscription.description,
                        fontSize = 14.sp,
                        color = AppColors.Secondary
                    )
                    
                    // Show subscription period if available (would need to be extracted from platform-specific data)
                    // For now, just show that it's a subscription
                    Spacer(modifier = Modifier.height(4.dp))
                    Text(
                        text = "Type: Subscription",
                        fontSize = 12.sp,
                        color = AppColors.Primary,
                        fontWeight = FontWeight.Medium
                    )
                    
                    Spacer(modifier = Modifier.height(4.dp))

                    Text(
                        text = "ID: ${subscription.id}",
                        fontSize = 12.sp,
                        fontFamily = FontFamily.Monospace,
                        color = AppColors.Secondary
                    )
                }

                Column(
                    horizontalAlignment = Alignment.End
                ) {
                    Text(
                        // displayPrice names the first plan that renews.
                        text = soldPlan(subscription)?.formattedPrice ?: subscription.displayPrice,
                        fontWeight = FontWeight.Bold,
                        fontSize = 20.sp,
                        color = AppColors.Primary
                    )
                }
            }

            // Display subscription offers if available
            val subscriptionOffers: List<SubscriptionOffer>? = when (subscription) {
                is ProductSubscriptionAndroid -> subscription.subscriptionOffers.takeIf { it.isNotEmpty() }
                is ProductSubscriptionIOS -> subscription.subscriptionOffers
                is ProductSubscriptionWeb -> subscription.subscriptionOffers
                is ProductSubscriptionWindows -> subscription.subscriptionOffers
            }

            subscriptionOffers?.let { offers ->
                Spacer(modifier = Modifier.height(12.dp))

                Card(
                    modifier = Modifier.fillMaxWidth(),
                    colors = CardDefaults.cardColors(
                        containerColor = AppColors.Background
                    ),
                    shape = RoundedCornerShape(8.dp)
                ) {
                    Column(
                        modifier = Modifier.padding(12.dp)
                    ) {
                        Text(
                            text = "Available Offers (${offers.size})",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = AppColors.Primary
                        )

                        Spacer(modifier = Modifier.height(8.dp))

                        offers.forEachIndexed { index, offer ->
                            if (index > 0) {
                                HorizontalDivider(
                                    modifier = Modifier.padding(vertical = 6.dp),
                                    color = AppColors.Border.copy(alpha = 0.3f)
                                )
                            }

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    // Offer type badge
                                    val offerTypeLabel = when {
                                        offer.paymentMode?.rawValue?.contains("free", ignoreCase = true) == true -> "🎁 Free Trial"
                                        offer.type.rawValue.contains("intro", ignoreCase = true) -> "⭐ Introductory"
                                        offer.type.rawValue.contains("promo", ignoreCase = true) -> "🔥 Promotional"
                                        else -> "💰 ${offer.type.rawValue}"
                                    }

                                    Text(
                                        text = offerTypeLabel,
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Medium,
                                        color = when {
                                            offer.paymentMode?.rawValue?.contains("free", ignoreCase = true) == true -> AppColors.Success
                                            offer.type.rawValue.contains("intro", ignoreCase = true) -> AppColors.Orange
                                            else -> AppColors.Primary
                                        }
                                    )

                                    // Offer ID
                                    Text(
                                        text = offer.id.ifEmpty { "Default" },
                                        fontSize = 10.sp,
                                        color = AppColors.Secondary
                                    )

                                    // Period info if available
                                    offer.period?.let { period ->
                                        Text(
                                            text = "${period.value} ${period.unit.rawValue}(s)",
                                            fontSize = 10.sp,
                                            color = AppColors.Secondary
                                        )
                                    }
                                }

                                Text(
                                    text = offer.displayPrice,
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = AppColors.OnSurface
                                )
                            }
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(12.dp))
            
            // Show subscribed status badge if active
            if (isSubscribed) {
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    colors = CardDefaults.cardColors(
                        containerColor = AppColors.Success.copy(alpha = 0.1f)
                    ),
                    shape = RoundedCornerShape(8.dp)
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(12.dp),
                        horizontalArrangement = Arrangement.Center,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "✓ Subscribed",
                            color = AppColors.Success,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            } else {
                Button(
                    onClick = onSubscribe,
                    modifier = Modifier.fillMaxWidth(),
                    enabled = !isProcessing,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = AppColors.Primary
                    )
                ) {
                    if (isProcessing) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(16.dp),
                            strokeWidth = 2.dp,
                            color = Color.White
                        )
                    } else {
                        Text("Subscribe")
                    }
                }
            }
        }
    }
}
