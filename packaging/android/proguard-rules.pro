# Sim Sim — Android 16 / Capacitor 8 R8 & ProGuard Keep Rules
# Preserves Capacitor WebView JS bridge annotations, plugin entrypoints, and FileProvider URIs.

-keep class com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
    @android.webkit.JavascriptInterface <methods>;
}

# Preserve WebView & Android 16 FileProvider / ShareSheet classes
-keepclassmembers class androidx.core.content.FileProvider { *; }
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod

# Preserve Kotlin / Coroutines metadata used by AndroidX 1.15+
-dontwarn kotlinx.coroutines.**
-dontwarn org.apache.cordova.**

# Strip verbose debug logs in release AAB builds
-assumenosideeffects class android.util.Log {
    public static int d(...);
    public static int v(...);
}
