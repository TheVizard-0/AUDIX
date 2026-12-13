# SONYRA Android R8 / ProGuard keep rules
-keep class com.sonyra.player.** { *; }
-keep class android.app.NativeActivity { *; }
-keep class * extends android.app.NativeActivity { *; }
-keepclasseswithmembernames,includedescriptorclasses class * {
    native <methods>;
}
-keep class androidx.media3.** { *; }
-dontwarn androidx.media3.**
