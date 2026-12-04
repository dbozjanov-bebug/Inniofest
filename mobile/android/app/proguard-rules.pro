# kotlinx.serialization
-keepattributes *Annotation*, InnerClasses
-keepclassmembers class kz.qorgan.core.** { *** Companion; kotlinx.serialization.KSerializer serializer(...); }
-keep,includedescriptorclasses class kz.qorgan.core.**$$serializer { *; }
