// The parts of `@crosstive/router` the example uses, for Vega OS.
import {
  Children,
  createContext,
  isValidElement,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ComponentType,
  type ReactElement,
  type ReactNode,
} from 'react';
import {
  BackHandler,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

type Screens = Record<string, ComponentType>;

interface ScreenProps {
  name: string;
  options?: {title?: string};
}

const RouterContext = createContext<{
  screens: Screens;
  stack: string[];
  push: (href: string) => void;
  back: () => void;
}>({screens: {}, stack: [], push() {}, back() {}});

export const useRouter = () => useContext(RouterContext);

export function VegaRouter({
  screens,
  children,
}: {
  screens: Screens;
  children: ReactNode;
}) {
  const [stack, setStack] = useState(['/']);
  const router = useMemo(
    () => ({
      screens,
      stack,
      push: (href: string) => setStack((current) => [...current, href]),
      back: () =>
        setStack((current) =>
          current.length > 1 ? current.slice(0, -1) : current,
        ),
    }),
    [screens, stack],
  );
  return (
    <RouterContext.Provider value={router}>{children}</RouterContext.Provider>
  );
}

export function Stack({children}: {children: ReactNode}) {
  const {screens, stack, back} = useRouter();
  const canGoBack = stack.length > 1;

  // The remote's back button.
  useEffect(() => {
    if (!canGoBack) return;
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        back();
        return true;
      },
    );
    return () => subscription.remove();
  }, [back, canGoBack]);

  const titles = new Map(
    Children.toArray(children)
      .filter((child): child is ReactElement<ScreenProps> =>
        isValidElement(child),
      )
      .map(({props}) => [
        props.name === 'index' ? '/' : `/${props.name}`,
        props.options?.title,
      ]),
  );

  return (
    <SafeAreaView style={styles.container}>
      {stack.map((route, index) => {
        const Screen = screens[route];
        // As in a native stack, the screens below stay mounted.
        const isTop = index === stack.length - 1;
        return Screen ? (
          <View key={index} style={isTop ? styles.container : styles.covered}>
            <View style={styles.header}>
              {canGoBack ? (
                <TouchableOpacity accessibilityRole="button" onPress={back}>
                  <Text style={styles.back}>Back</Text>
                </TouchableOpacity>
              ) : null}
              <Text style={styles.title}>{titles.get(route)}</Text>
            </View>
            <Screen />
          </View>
        ) : null;
      })}
    </SafeAreaView>
  );
}

Stack.Screen = function Screen(_props: ScreenProps): null {
  return null;
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  covered: {
    display: 'none',
  },
  header: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    minHeight: 56,
    paddingHorizontal: 12,
  },
  back: {
    color: '#2563EB',
    fontSize: 16,
    fontWeight: '600',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  title: {
    color: '#0F172A',
    fontSize: 18,
    fontWeight: '700',
    paddingHorizontal: 12,
  },
});
