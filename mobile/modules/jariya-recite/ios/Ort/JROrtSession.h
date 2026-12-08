// A minimal Objective-C wrapper over the ONNX Runtime C API (onnxruntime.xcframework from the NuGet package
// Microsoft.ML.OnnxRuntime, fetched by fetch-onnxruntime.sh), just what ReciteModel.swift needs: one session with a
// set number of intra-op threads, its input/output names, and one run that feeds `mel` (float [1, bins, frames]) and
// optionally `riwaya` (int64 [1]) and copies one float output back.
//
// This header is Foundation-only on purpose: it is part of the module Swift imports, and the ORT headers have no
// module map. The C API is included only in JROrtSession.m.
#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

/// A copied float32 output tensor.
@interface JROrtOutput : NSObject
@property (nonatomic, readonly) NSData *data;
@property (nonatomic, readonly) NSArray<NSNumber *> *shape;
- (instancetype)init NS_UNAVAILABLE;
@end

/// Not thread-safe: use one session from one serial queue.
@interface JROrtSession : NSObject
@property (nonatomic, readonly) NSArray<NSString *> *inputNames;
@property (nonatomic, readonly) NSArray<NSString *> *outputNames;

- (nullable instancetype)initWithModelPath:(NSString *)modelPath
                            intraOpThreads:(int)intraOpThreads
                                     error:(NSError **)error;

/// `coreMLUnits` nil: CPU only. Otherwise the Core ML execution provider (ML Program format) is added with this
/// MLComputeUnits value ("MLComputeUnitsAll", "MLComputeUnitsCPUAndNeuralEngine", "MLComputeUnitsCPUAndGPU",
/// "MLComputeUnitsCPUOnly"); nodes it cannot take stay on the CPU.
- (nullable instancetype)initWithModelPath:(NSString *)modelPath
                            intraOpThreads:(int)intraOpThreads
                               coreMLUnits:(nullable NSString *)coreMLUnits
                                     error:(NSError **)error NS_DESIGNATED_INITIALIZER;
- (instancetype)init NS_UNAVAILABLE;

/// `mel` must hold bins * frames floats and stay valid for the call (ORT reads it in place, without copying).
/// `riwaya` nil: the model has no riwaya input.
- (nullable JROrtOutput *)runWithMel:(const float *)mel
                                bins:(int64_t)bins
                              frames:(int64_t)frames
                              riwaya:(nullable NSNumber *)riwaya
                          outputName:(NSString *)outputName
                               error:(NSError **)error;
@end

NS_ASSUME_NONNULL_END
