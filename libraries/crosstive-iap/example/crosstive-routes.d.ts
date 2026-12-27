// Written by @crosstive/router from the files under app/. Commit it, so the
// paths are checked where Metro does not run. Do not edit it.

import "@crosstive/router";

declare module "@crosstive/router" {
  interface RouteTable {
    "/": true;
    "/all-products": true;
    "/alternative-billing": true;
    "/app-ownership": true;
    "/available-purchases": true;
    "/offer-code": true;
    "/purchase-flow": true;
    "/subscription-flow": true;
  }

  interface ScreenTable {
    "all-products": true;
    "alternative-billing": true;
    "app-ownership": true;
    "available-purchases": true;
    index: true;
    "offer-code": true;
    "purchase-flow": true;
    "subscription-flow": true;
  }
}
