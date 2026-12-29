import {DefaultTheme, Router} from '@crosstive/router';
import {StatusBar} from 'react-native';

// Every file under app/ is a screen; app/_layout.tsx is their navigator.
export default function App() {
  return (
    <>
      <StatusBar barStyle="dark-content" />
      <Router routes={require.context('./app')} theme={DefaultTheme} />
    </>
  );
}
