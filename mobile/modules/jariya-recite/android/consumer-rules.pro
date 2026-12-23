# The speech engine's native half finds these classes by name, so R8 must neither drop nor rename them.
# Its telemetry starter is left out on purpose: see src/main/AndroidManifest.xml.
-keep class !ai.onnxruntime.TelemetryInitializer,ai.onnxruntime.* { *; }
