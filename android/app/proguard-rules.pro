# Keep Capacitor bridge and plugins safe under R8/ProGuard
-keepattributes *Annotation*,Signature,SourceFile,LineNumberTable
-keep class com.getcapacitor.** { *; }
-keep class com.capacitorjs.** { *; }
-keep class ee.forgr.biometric.** { *; }
-keep class com.getcapacitor.community.tts.** { *; }
-keep class androidx.biometric.** { *; }
