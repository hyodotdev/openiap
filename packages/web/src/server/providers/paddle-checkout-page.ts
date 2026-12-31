/** The seller page Paddle's checkout runs in: it loads Paddle.js in sandbox mode and opens the transaction named in `_ptxn`. */
export const PADDLE_CHECKOUT_PAGE = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Checkout</title>
    <script src="https://cdn.paddle.com/paddle/v2/paddle.js"></script>
  </head>
  <body style="font: 16px system-ui; max-width: 28rem; margin: 3rem auto">
    <p id="status">Opening the Paddle sandbox checkout.</p>
    <script>
      const query = new URLSearchParams(location.search);
      // Only this server's own return URLs are followed, so the page is not an open redirect.
      const ownUrl = (name) => {
        try {
          const url = new URL(query.get(name) ?? "");
          return url.origin === location.origin ? url.href : null;
        } catch {
          return null;
        }
      };
      const transactionId = query.get("_ptxn");
      const successUrl = ownUrl("success");
      const cancelUrl = ownUrl("cancel");
      let completed = false;

      if (!transactionId) {
        document.getElementById("status").textContent =
          "This link names no transaction to pay.";
      } else {
        Paddle.Environment.set("sandbox");
        // Paddle.js opens the _ptxn transaction itself; a Checkout.open call here would stack a second overlay on it.
        Paddle.Initialize({
          token: "__PADDLE_CLIENT_TOKEN__",
          checkout: {
            settings: {
              displayMode: "overlay",
              // Either could change the total, and the server grants only the catalog price.
              showAddDiscounts: false,
              showAddTaxId: false,
              ...(successUrl ? { successUrl } : {}),
            },
          },
          eventCallback: (event) => {
            if (event.name === "checkout.completed") completed = true;
            // Closing the checkout unpaid is the buyer cancelling.
            if (event.name === "checkout.closed" && !completed && cancelUrl)
              location.assign(cancelUrl);
          },
        });
      }
    </script>
  </body>
</html>
`;
