import {Stack} from '@crosstive/router';
import {DataModalProvider} from '../src/contexts/DataModalContext';

export default function Layout() {
  return (
    <DataModalProvider>
      <Stack>
        <Stack.Screen name="index" options={{title: 'Crosstive IAP'}} />
        <Stack.Screen name="all-products" options={{title: 'All Products'}} />
        <Stack.Screen
          name="purchase-flow"
          options={{title: 'In-App Purchase Flow'}}
        />
        <Stack.Screen
          name="subscription-flow"
          options={{title: 'Subscription Flow'}}
        />
        <Stack.Screen
          name="available-purchases"
          options={{title: 'Available Purchases'}}
        />
        <Stack.Screen
          name="offer-code"
          options={{title: 'Offer Code Redemption'}}
        />
        <Stack.Screen
          name="alternative-billing"
          options={{title: 'Alternative Billing'}}
        />
        <Stack.Screen name="app-ownership" options={{title: 'App Ownership'}} />
      </Stack>
    </DataModalProvider>
  );
}
