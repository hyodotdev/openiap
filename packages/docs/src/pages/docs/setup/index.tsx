import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import AnchorLink from '../../../components/AnchorLink';
import SEO from '../../../components/SEO';
import { useScrollToHash } from '../../../hooks/useScrollToHash';
import { LIBRARIES } from '../../../lib/images';

const FRAMEWORK_NAMES = LIBRARIES.map((library) => library.frameworkName).join(
  ', '
);

interface Term {
  word: string;
  question: string;
  examples: ReactNode;
}

const TERMS: Term[] = [
  {
    word: 'Framework',
    question: 'What is the app written with?',
    examples: (
      <>
        {FRAMEWORK_NAMES}. An app written only in Swift or Kotlin, and a
        website, use no framework.
      </>
    ),
  },
  {
    word: 'Platform',
    question: 'Which purchase system does the app call?',
    examples: (
      <>
        iOS, Android, Windows, or Web. It is not always the device’s name: a
        Fire tablet and a Meta Quest run Android apps, so their platform is
        Android, and a Linux app opens a checkout page, so its platform is Web.
      </>
    ),
  },
  {
    word: 'Store',
    question: 'Who takes the buyer’s money?',
    examples: (
      <>
        The App Store, Google Play, the Amazon Appstore, the Meta Horizon Store,
        or the Microsoft Store. A website has no store, so a payment provider,
        Stripe or Paddle, takes that place.
      </>
    ),
  },
];

interface Example {
  app: string;
  framework: string;
  platform: string;
  store: string;
  follow: ReactNode;
}

const EXAMPLES: Example[] = [
  {
    app: 'An Expo app for iPhones and Android phones',
    framework: 'Expo',
    platform: 'iOS and Android',
    store: 'App Store and Google Play',
    follow: <Link to="/docs/setup/framework/expo">Expo Setup</Link>,
  },
  {
    app: 'The same kind of app in Flutter, also sold on Fire tablets',
    framework: 'Flutter',
    platform: 'iOS and Android',
    store: 'App Store, Google Play, and the Amazon Appstore',
    follow: (
      <>
        <Link to="/docs/setup/framework/flutter">Flutter Setup</Link>, then{' '}
        <Link to="/docs/setup/store/amazon">Amazon</Link> in Store Setup for the
        Fire tablet build
      </>
    ),
  },
  {
    app: 'A React Native app for Meta Quest headsets',
    framework: 'React Native',
    platform: 'Android',
    store: 'Meta Horizon Store',
    follow: (
      <>
        <Link to="/docs/setup/framework/react-native">React Native Setup</Link>,
        then <Link to="/docs/setup/store/horizon">Horizon OS</Link> in Store
        Setup
      </>
    ),
  },
  {
    app: 'An iPhone app written in Swift',
    framework: 'None',
    platform: 'iOS',
    store: 'App Store',
    follow: <Link to="/docs/setup/platform/ios">iOS Setup</Link>,
  },
  {
    app: 'An Android app written in Kotlin',
    framework: 'None',
    platform: 'Android',
    store: 'Google Play',
    follow: <Link to="/docs/setup/platform/android">Android Setup</Link>,
  },
  {
    app: 'A Windows app installed from the Microsoft Store',
    framework: 'None',
    platform: 'Windows',
    store: 'Microsoft Store',
    follow: <Link to="/docs/setup/platform/windows">Windows Setup</Link>,
  },
  {
    app: 'A Windows app people download from your own site',
    framework: 'None',
    platform: 'Web',
    store: 'Stripe or Paddle',
    follow: (
      <>
        <Link to="/docs/setup/platform/windows#direct">Windows Setup</Link>, the
        part on selling outside the Store
      </>
    ),
  },
  {
    app: 'A website that sells a monthly subscription',
    framework: 'None',
    platform: 'Web',
    store: 'Stripe or Paddle',
    follow: <Link to="/docs/setup/platform/web">Web and Linux Setup</Link>,
  },
  {
    app: 'A Linux desktop app',
    framework: 'None',
    platform: 'Web',
    store: 'Stripe or Paddle',
    follow: (
      <>
        <Link to="/docs/setup/platform/web#linux">Web and Linux Setup</Link>,
        the part on Linux
      </>
    ),
  },
];

/** Sections that moved to Framework Setup; a host redirect cannot see a hash. */
const MOVED_TO_FRAMEWORK = [
  '#frameworks',
  '#before-you-start',
  '#cross-cutting',
];

function SetupGuide() {
  const { hash } = useLocation();
  useScrollToHash();

  if (MOVED_TO_FRAMEWORK.includes(hash)) {
    return (
      <Navigate to={{ pathname: '/docs/setup/framework', hash }} replace />
    );
  }

  return (
    <div className="doc-page">
      <SEO
        title="Setup Guide"
        description="Find the OpenIAP setup guide your app needs. Learn what framework, platform, and store mean with examples, then follow the framework guide for a cross-platform app, the platform guide for a native app, website, Windows app, or Linux app, and store setup only for a store that is not the platform's default."
        path="/docs/setup"
        keywords="OpenIAP setup, in-app purchase setup, Platform Setup, Framework Setup, Store Setup, framework platform store"
      />
      <h1>Setup Guide</h1>
      <p>
        Setup has three groups, named after three words: framework, platform,
        and store. No app follows all three groups. Learn the words first, then
        find your app in the tables below and follow only the guides its row
        names.
      </p>

      <section>
        <AnchorLink id="terms" level="h2">
          Framework, Platform, and Store
        </AnchorLink>
        <p>Each word answers one question about your app.</p>
        <table className="doc-table">
          <thead>
            <tr>
              <th>Word</th>
              <th>The question</th>
              <th>Answers</th>
            </tr>
          </thead>
          <tbody>
            {TERMS.map((term) => (
              <tr key={term.word}>
                <td>
                  <strong>{term.word}</strong>
                </td>
                <td>{term.question}</td>
                <td>{term.examples}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          Take one game, written with Flutter and installed on a Fire tablet.
          Its framework is Flutter, because that is what the code is written
          with. Its platform is Android, because a Fire tablet runs Android
          apps. Its store is the Amazon Appstore, because Amazon charges the
          buyer’s card. The same game on an iPhone keeps the framework and
          changes the other two: the platform is iOS and the store is the App
          Store.
        </p>
        <p>
          Every platform comes with one store that needs no extra work, its
          default store:{' '}
          <Link to="/docs/setup/platform#platforms">Platform Setup</Link> lists
          them.
        </p>
      </section>

      <section>
        <AnchorLink id="where-to-start" level="h2">
          Where to Start
        </AnchorLink>
        <table className="doc-table">
          <thead>
            <tr>
              <th>Your app</th>
              <th>Follow</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Built with a cross-platform framework: {FRAMEWORK_NAMES}</td>
              <td>
                <Link to="/docs/setup/framework">Framework Setup</Link> only.
                Your framework’s guide covers install and code for every
                platform it targets, and links the App Store Connect and Play
                Console steps in the iOS and Android platform guides when it
                reaches them.
              </td>
            </tr>
            <tr>
              <td>Written for one platform in Swift or Kotlin</td>
              <td>
                <Link to="/docs/setup/platform">Platform Setup</Link> only: the{' '}
                <Link to="/docs/setup/platform/ios">iOS</Link> or{' '}
                <Link to="/docs/setup/platform/android">Android</Link> guide.
              </td>
            </tr>
            <tr>
              <td>A Windows app, a website, or a Linux app</td>
              <td>
                <Link to="/docs/setup/platform">Platform Setup</Link> only. No
                framework SDK covers these platforms yet, so follow the{' '}
                <Link to="/docs/setup/platform/windows">Windows</Link> or the{' '}
                <Link to="/docs/setup/platform/web">Web and Linux</Link> guide.
                Both are experimental, and link to the purchase pages.
              </td>
            </tr>
            <tr>
              <td>
                Sold through a store that is not the platform’s default, such as
                the Amazon Appstore on Fire OS or the Meta Horizon Store on a
                Quest
              </td>
              <td>
                The guide from the rows above, then{' '}
                <Link to="/docs/setup/store">Store Setup</Link> for that store.
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <section>
        <AnchorLink id="groups" level="h2">
          What Each Group Covers
        </AnchorLink>
        <ul>
          <li>
            <Link to="/docs/setup/platform">Platform Setup</Link> — what one
            platform and its default store need: the store console, the project
            configuration, and test purchases.
          </li>
          <li>
            <Link to="/docs/setup/framework">Framework Setup</Link> — install
            commands and working code for one SDK.
          </li>
          <li>
            <Link to="/docs/setup/store">Store Setup</Link> — the extra build
            configuration for a store other than the platform’s default. An app
            that sells only through its platform’s default store, such as the
            App Store on iOS or Google Play on Android, skips it.
          </li>
        </ul>
      </section>

      <section>
        <AnchorLink id="examples" level="h2">
          Examples
        </AnchorLink>
        <p>
          Find the app closest to yours. The middle column answers the three
          questions for it, and the last column is everything to follow, in
          order.
        </p>
        <table className="doc-table">
          <thead>
            <tr>
              <th>App</th>
              <th>The three answers</th>
              <th>Follow</th>
            </tr>
          </thead>
          <tbody>
            {EXAMPLES.map((example) => (
              <tr key={example.app}>
                <td>{example.app}</td>
                <td>
                  <strong>Framework:</strong> {example.framework}
                  <br />
                  <strong>Platform:</strong> {example.platform}
                  <br />
                  <strong>Store:</strong> {example.store}
                </td>
                <td>{example.follow}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

export default SetupGuide;
