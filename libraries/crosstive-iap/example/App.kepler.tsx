import {Text} from 'react-native';
import Layout from './app/_layout';
import AllProducts from './app/all-products';
import AppOwnership from './app/app-ownership';
import AvailablePurchases from './app/available-purchases';
import Home from './app/index';
import PurchaseFlow from './app/purchase-flow';
import SubscriptionFlow from './app/subscription-flow';
import {VegaRouter} from './vega-shims/crosstive-router';

// On Vega OS a native alert takes the remote's focus and blocks the screen.
Object.assign(globalThis, {CROSSTIVE_IAP_SUPPRESS_NATIVE_ALERTS: true});

const NotOnVega = () => (
  <Text>The Amazon Appstore on Vega OS does not support this flow.</Text>
);

// Vega OS has no Crosstive router, so the screens are listed here.
const screens = {
  '/': Home,
  '/all-products': AllProducts,
  '/purchase-flow': PurchaseFlow,
  '/subscription-flow': SubscriptionFlow,
  '/available-purchases': AvailablePurchases,
  '/offer-code': NotOnVega,
  '/alternative-billing': NotOnVega,
  '/app-ownership': AppOwnership,
};

export default function App() {
  return (
    <VegaRouter screens={screens}>
      <Layout />
    </VegaRouter>
  );
}
