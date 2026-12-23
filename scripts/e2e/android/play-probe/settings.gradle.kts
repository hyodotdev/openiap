// Standalone, so its build never touches packages/google. Built by run.mjs with
// packages/google/gradlew -p <this dir>; outputs go to E2E_PROBE_BUILD_DIR.
pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "openiap-e2e-play-probe"
