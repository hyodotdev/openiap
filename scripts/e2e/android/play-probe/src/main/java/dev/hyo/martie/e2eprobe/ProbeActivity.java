package dev.hyo.martie.e2eprobe;

import android.app.Activity;
import android.os.Bundle;
import android.util.Log;

import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.ConsumeParams;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;

import java.util.Collections;
import java.util.List;

/**
 * Reads what the signed-in Play license tester owns for dev.hyo.martie and,
 * when asked, consumes one product so a test purchase can be undone, or buys
 * and acknowledges one so ownership the run took away is given back (the
 * runner completes Play's test sheet).
 *   am start -n dev.hyo.martie/.e2eprobe.ProbeActivity [--es consume <id> | --es buy <id>]
 * Prints `E2EPROBE ...` lines under the OpenIapE2E tag; never the purchase token.
 */
public class ProbeActivity extends Activity {
    private static final String TAG = "OpenIapE2E";
    private BillingClient client;
    private int pending = 2;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        final String consume = getIntent().getStringExtra("consume");
        final String buy = getIntent().getStringExtra("buy");
        client = BillingClient.newBuilder(this)
            .setListener((result, purchases) -> onPurchased(buy, result, purchases))
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            .build();
        client.startConnection(new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(BillingResult result) {
                if (result.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                    done("E2EPROBE error setup " + result.getResponseCode() + " " + result.getDebugMessage());
                    return;
                }
                if (buy != null) {
                    launchBuy(buy);
                    return;
                }
                query(BillingClient.ProductType.INAPP, consume);
                query(BillingClient.ProductType.SUBS, null);
            }

            @Override
            public void onBillingServiceDisconnected() {
                done("E2EPROBE error disconnected");
            }
        });
    }

    private void query(String type, String consume) {
        client.queryPurchasesAsync(
            QueryPurchasesParams.newBuilder().setProductType(type).build(),
            (result, purchases) -> {
                if (result.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                    step("E2EPROBE error query " + type + " " + result.getResponseCode());
                    return;
                }
                for (Purchase purchase : purchases) {
                    for (String product : purchase.getProducts()) {
                        Log.i(TAG, "E2EPROBE owned type=" + type + " product=" + product
                            + " state=" + purchase.getPurchaseState()
                            + " acknowledged=" + purchase.isAcknowledged()
                            + " autoRenewing=" + purchase.isAutoRenewing()
                            + " time=" + purchase.getPurchaseTime());
                    }
                }
                Purchase target = null;
                if (consume != null) {
                    for (Purchase purchase : purchases) {
                        if (purchase.getProducts().contains(consume)) target = purchase;
                    }
                }
                if (consume != null && target == null) {
                    step("E2EPROBE consume product=" + consume + " result=not-owned");
                } else if (target != null) {
                    client.consumeAsync(
                        ConsumeParams.newBuilder().setPurchaseToken(target.getPurchaseToken()).build(),
                        (consumeResult, token) -> step("E2EPROBE consume product=" + consume
                            + " result=" + (consumeResult.getResponseCode() == BillingClient.BillingResponseCode.OK
                                ? "consumed" : "error-" + consumeResult.getResponseCode())));
                } else {
                    step(null);
                }
            });
    }

    private void launchBuy(String productId) {
        QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder()
            .setProductList(Collections.singletonList(QueryProductDetailsParams.Product.newBuilder()
                .setProductId(productId).setProductType(BillingClient.ProductType.INAPP).build()))
            .build();
        client.queryProductDetailsAsync(params, (result, details) -> {
            List<ProductDetails> list = details.getProductDetailsList();
            if (result.getResponseCode() != BillingClient.BillingResponseCode.OK || list.isEmpty()) {
                done("E2EPROBE error details " + result.getResponseCode());
                return;
            }
            BillingFlowParams flow = BillingFlowParams.newBuilder()
                .setProductDetailsParamsList(Collections.singletonList(
                    BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(list.get(0)).build()))
                .build();
            runOnUiThread(() -> {
                BillingResult launched = client.launchBillingFlow(this, flow);
                if (launched.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                    done("E2EPROBE buy product=" + productId + " result=error-" + launched.getResponseCode());
                }
            });
        });
    }

    private void onPurchased(String productId, BillingResult result, List<Purchase> purchases) {
        if (productId == null) return;
        if (result.getResponseCode() != BillingClient.BillingResponseCode.OK || purchases == null || purchases.isEmpty()) {
            done("E2EPROBE buy product=" + productId + " result=error-" + result.getResponseCode());
            return;
        }
        Purchase purchase = purchases.get(0);
        // Play refunds an unacknowledged purchase after three days.
        client.acknowledgePurchase(
            AcknowledgePurchaseParams.newBuilder().setPurchaseToken(purchase.getPurchaseToken()).build(),
            (ack) -> done("E2EPROBE buy product=" + productId + " result="
                + (ack.getResponseCode() == BillingClient.BillingResponseCode.OK ? "acknowledged" : "error-ack-" + ack.getResponseCode())));
    }

    private synchronized void step(String line) {
        if (line != null) Log.i(TAG, line);
        pending -= 1;
        if (pending == 0) done("E2EPROBE done");
    }

    private void done(String line) {
        Log.i(TAG, line);
        if (!line.equals("E2EPROBE done")) Log.i(TAG, "E2EPROBE done");
        runOnUiThread(() -> {
            if (client != null) client.endConnection();
            finish();
        });
    }
}
