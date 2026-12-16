-keepattributes *Annotation*
-keepclassmembers class * {
    @kotlinx.serialization.Serializable *;
}
-keep class com.smartclass.lms.data.api.dto.** { *; }
-dontwarn okhttp3.**
-dontwarn okio.**
