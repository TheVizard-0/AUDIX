plugins {
    id("com.android.application") version "8.7.2"
    id("org.jetbrains.kotlin.android") version "2.0.21"
}

val githubReleasesRepo: String = (
    System.getenv("SONYRA_GITHUB_REPO")
        ?: System.getenv("GITHUB_REPOSITORY")
        ?: ""
).trim().replace("\"", "")

android {
    namespace = "com.sonyra.player"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.sonyra.player"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"

        buildConfigField("String", "GITHUB_RELEASES_REPO", "\"$githubReleasesRepo\"")
    }

    buildFeatures {
        buildConfig = true
    }

    signingConfigs {
        create("release") {
            val keystorePath = System.getenv("SONYRA_KEYSTORE_PATH")
                ?: System.getenv("SONYRA_ANDROID_KEYSTORE")
            if (!keystorePath.isNullOrBlank()) {
                storeFile = file(keystorePath)
                storePassword = System.getenv("SONYRA_KEYSTORE_PASSWORD")
                    ?: System.getenv("SONYRA_ANDROID_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("SONYRA_KEY_ALIAS")
                    ?: System.getenv("SONYRA_ANDROID_KEY_ALIAS")
                keyPassword = System.getenv("SONYRA_KEY_PASSWORD")
                    ?: System.getenv("SONYRA_ANDROID_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
            isDebuggable = true
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            val keystorePath = System.getenv("SONYRA_KEYSTORE_PATH")
                ?: System.getenv("SONYRA_ANDROID_KEYSTORE")
            if (!keystorePath.isNullOrBlank()) {
                signingConfig = signingConfigs.getByName("release")
            }
        }
    }

    sourceSets {
        getByName("main") {
            jniLibs.srcDirs("src/main/jniLibs")
        }
    }

    packaging {
        jniLibs {
            useLegacyPackaging = true
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    // AndroidX WebKit for local offline WebViewAssetLoader & origin-locked WebMessageListener
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")

    // Jetpack Media3 preserved for Phase 2 native offline playback, lock-screen MediaSession & video
    implementation("androidx.media3:media3-exoplayer:1.4.1")
    implementation("androidx.media3:media3-session:1.4.1")
    implementation("androidx.media3:media3-ui:1.4.1")
}
