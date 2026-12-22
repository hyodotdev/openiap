plugins {
    id("com.android.application") version "8.13.2"
}

System.getenv("E2E_PROBE_BUILD_DIR")?.let { layout.buildDirectory.set(file(it)) }

android {
    namespace = "dev.hyo.martie.e2eprobe"
    compileSdk = 36
    defaultConfig {
        // Play Billing answers only for the app id that owns the purchases.
        applicationId = "dev.hyo.martie"
        minSdk = 23
        targetSdk = 36
        versionCode = 1
        versionName = "e2e-probe"
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("com.android.billingclient:billing:9.1.0")
    // Aligns kotlin-stdlib-jdk7/8 with the stdlib Billing pulls in (duplicate classes otherwise).
    implementation(platform("org.jetbrains.kotlin:kotlin-bom:1.8.22"))
}
