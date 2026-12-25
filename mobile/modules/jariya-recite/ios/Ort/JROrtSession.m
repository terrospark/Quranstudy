// Every C API call here was checked against onnxruntime_c_api.h of ONNX Runtime 1.30.0 (ORT_API_VERSION 30).
// Each OrtStatus* is either NULL (success) or released after its message is copied into an NSError.
#import "JROrtSession.h"
#import <onnxruntime/onnxruntime_c_api.h>
#include <stdlib.h>

static NSString *const JROrtErrorDomain = @"org.alameenfoundation.jariya.onnxruntime";

static NSError *JROrtError(NSInteger code, NSString *text) {
  return [NSError errorWithDomain:JROrtErrorDomain code:code userInfo:@{NSLocalizedDescriptionKey : text}];
}

static const OrtApi *JROrtGetApi(void) {
  static const OrtApi *api = NULL;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    // Before the engine is first touched, or it reports its use to Microsoft (onnxruntime docs/Privacy.md).
    setenv("ORT_DISABLE_TELEMETRY", "1", 1);
    const OrtApiBase *base = OrtGetApiBase();
    if (base != NULL) {
      api = base->GetApi(ORT_API_VERSION);
    }
  });
  return api;
}

/// YES when `status` is NULL. Otherwise copies its message into `error`, releases it and returns NO.
static BOOL JROrtOk(const OrtApi *api, OrtStatus *status, const char *what, NSError **error) {
  if (status == NULL) {
    return YES;
  }
  const char *message = api->GetErrorMessage(status);
  NSInteger code = (NSInteger)api->GetErrorCode(status);
  NSString *text = [NSString stringWithFormat:@"%s: %@", what,
                                              message != NULL ? [NSString stringWithUTF8String:message] : @"unknown error"];
  api->ReleaseStatus(status);
  if (error != NULL) {
    *error = JROrtError(code, text);
  }
  return NO;
}

@interface JROrtOutput ()
- (instancetype)initWithData:(NSData *)data shape:(NSArray<NSNumber *> *)shape;
@end

@implementation JROrtOutput

- (instancetype)initWithData:(NSData *)data shape:(NSArray<NSNumber *> *)shape {
  self = [super init];
  if (self) {
    _data = data;
    _shape = shape;
  }
  return self;
}

@end

@implementation JROrtSession {
  const OrtApi *_api;
  OrtEnv *_env;
  OrtSession *_session;
  OrtMemoryInfo *_cpu;
}

- (nullable instancetype)initWithModelPath:(NSString *)modelPath
                            intraOpThreads:(int)intraOpThreads
                                     error:(NSError **)error {
  return [self initWithModelPath:modelPath intraOpThreads:intraOpThreads coreMLUnits:nil error:error];
}

- (nullable instancetype)initWithModelPath:(NSString *)modelPath
                            intraOpThreads:(int)intraOpThreads
                               coreMLUnits:(nullable NSString *)coreMLUnits
                                     error:(NSError **)error {
  self = [super init];
  if (self == nil) {
    return nil;
  }
  _api = JROrtGetApi();
  if (_api == NULL) {
    if (error != NULL) {
      *error = JROrtError(-1, [NSString stringWithFormat:@"ONNX Runtime does not provide API version %d", ORT_API_VERSION]);
    }
    return nil;  // dealloc releases whatever was created
  }
  const OrtApi *api = _api;

  if (!JROrtOk(api, api->CreateEnv(ORT_LOGGING_LEVEL_WARNING, "JariyaRecite", &_env), "CreateEnv", error)) {
    return nil;
  }

  OrtSessionOptions *options = NULL;
  if (!JROrtOk(api, api->CreateSessionOptions(&options), "CreateSessionOptions", error)) {
    return nil;
  }
  BOOL ok = JROrtOk(api, api->SetIntraOpNumThreads(options, intraOpThreads), "SetIntraOpNumThreads", error) &&
            JROrtOk(api, api->SetSessionGraphOptimizationLevel(options, ORT_ENABLE_ALL),
                    "SetSessionGraphOptimizationLevel", error);
  if (ok && coreMLUnits != nil) {
    // Keys from coreml_provider_factory.h (kCoremlProviderOption_*). Dynamic input shapes are allowed: the window
    // length varies while the first seconds fill.
    const char *keys[] = {"ModelFormat", "MLComputeUnits", "RequireStaticInputShapes"};
    const char *values[] = {"MLProgram", coreMLUnits.UTF8String, "0"};
    ok = JROrtOk(api, api->SessionOptionsAppendExecutionProvider(options, "CoreML", keys, values, 3),
                 "SessionOptionsAppendExecutionProvider(CoreML)", error);
  }
  ok = ok &&
            JROrtOk(api, api->CreateSession(_env, modelPath.fileSystemRepresentation, options, &_session),
                    "CreateSession", error);
  api->ReleaseSessionOptions(options);
  if (!ok) {
    return nil;
  }

  if (!JROrtOk(api, api->CreateCpuMemoryInfo(OrtArenaAllocator, OrtMemTypeDefault, &_cpu), "CreateCpuMemoryInfo",
               error)) {
    return nil;
  }

  NSArray<NSString *> *inputs = [self namesOfInputs:YES error:error];
  NSArray<NSString *> *outputs = inputs != nil ? [self namesOfInputs:NO error:error] : nil;
  if (inputs == nil || outputs == nil) {
    return nil;
  }
  _inputNames = inputs;
  _outputNames = outputs;
  return self;
}

- (nullable NSArray<NSString *> *)namesOfInputs:(BOOL)wantInputs error:(NSError **)error {
  const OrtApi *api = _api;
  OrtAllocator *allocator = NULL;
  if (!JROrtOk(api, api->GetAllocatorWithDefaultOptions(&allocator), "GetAllocatorWithDefaultOptions", error)) {
    return nil;
  }
  size_t count = 0;
  OrtStatus *status = wantInputs ? api->SessionGetInputCount(_session, &count)
                                 : api->SessionGetOutputCount(_session, &count);
  if (!JROrtOk(api, status, "SessionGetInputCount/OutputCount", error)) {
    return nil;
  }
  NSMutableArray<NSString *> *names = [NSMutableArray arrayWithCapacity:count];
  for (size_t i = 0; i < count; i++) {
    char *name = NULL;
    status = wantInputs ? api->SessionGetInputName(_session, i, allocator, &name)
                        : api->SessionGetOutputName(_session, i, allocator, &name);
    if (!JROrtOk(api, status, "SessionGetInputName/OutputName", error)) {
      return nil;
    }
    NSString *text = name != NULL ? [NSString stringWithUTF8String:name] : nil;
    if (name != NULL && !JROrtOk(api, api->AllocatorFree(allocator, name), "AllocatorFree", error)) {
      return nil;
    }
    if (text == nil) {
      if (error != NULL) {
        *error = JROrtError(-1, @"a model input/output name is not UTF-8");
      }
      return nil;
    }
    [names addObject:text];
  }
  return names;
}

- (nullable JROrtOutput *)runWithMel:(const float *)mel
                                bins:(int64_t)bins
                              frames:(int64_t)frames
                              riwaya:(nullable NSNumber *)riwaya
                          outputName:(NSString *)outputName
                               error:(NSError **)error {
  if (mel == NULL || bins <= 0 || frames <= 0) {
    if (error != NULL) {
      *error = JROrtError(-1, @"empty mel input");
    }
    return nil;
  }
  const OrtApi *api = _api;
  OrtValue *melValue = NULL;
  OrtValue *riwayaValue = NULL;
  OrtValue *output = NULL;
  OrtTensorTypeAndShapeInfo *info = NULL;
  JROrtOutput *result = nil;

  int64_t melShape[3] = {1, bins, frames};
  int64_t riwayaData = riwaya.longLongValue;
  int64_t riwayaShape[1] = {1};
  const char *inputNames[2];
  const OrtValue *inputs[2];
  size_t inputCount = 0;
  const char *outputNames[1] = {outputName.UTF8String};

  do {
    // ORT does not write to an input; the cast only satisfies CreateTensorWithDataAsOrtValue's void*.
    if (!JROrtOk(api,
                 api->CreateTensorWithDataAsOrtValue(_cpu, (void *)mel, (size_t)(bins * frames) * sizeof(float),
                                                     melShape, 3, ONNX_TENSOR_ELEMENT_DATA_TYPE_FLOAT, &melValue),
                 "CreateTensorWithDataAsOrtValue(mel)", error)) {
      break;
    }
    inputNames[inputCount] = "mel";
    inputs[inputCount] = melValue;
    inputCount++;

    if (riwaya != nil) {
      if (!JROrtOk(api,
                   api->CreateTensorWithDataAsOrtValue(_cpu, &riwayaData, sizeof(int64_t), riwayaShape, 1,
                                                       ONNX_TENSOR_ELEMENT_DATA_TYPE_INT64, &riwayaValue),
                   "CreateTensorWithDataAsOrtValue(riwaya)", error)) {
        break;
      }
      inputNames[inputCount] = "riwaya";
      inputs[inputCount] = riwayaValue;
      inputCount++;
    }

    if (!JROrtOk(api, api->Run(_session, NULL, inputNames, inputs, inputCount, outputNames, 1, &output), "Run",
                 error)) {
      break;
    }
    if (!JROrtOk(api, api->GetTensorTypeAndShape(output, &info), "GetTensorTypeAndShape", error)) {
      break;
    }
    ONNXTensorElementDataType type = ONNX_TENSOR_ELEMENT_DATA_TYPE_UNDEFINED;
    if (!JROrtOk(api, api->GetTensorElementType(info, &type), "GetTensorElementType", error)) {
      break;
    }
    if (type != ONNX_TENSOR_ELEMENT_DATA_TYPE_FLOAT) {
      if (error != NULL) {
        *error = JROrtError(-1, [NSString stringWithFormat:@"output element type %d is not float", (int)type]);
      }
      break;
    }
    size_t rank = 0;
    if (!JROrtOk(api, api->GetDimensionsCount(info, &rank), "GetDimensionsCount", error)) {
      break;
    }
    int64_t dims[8] = {0};
    if (rank == 0 || rank > 8) {
      if (error != NULL) {
        *error = JROrtError(-1, [NSString stringWithFormat:@"output rank %zu", rank]);
      }
      break;
    }
    if (!JROrtOk(api, api->GetDimensions(info, dims, rank), "GetDimensions", error)) {
      break;
    }
    size_t count = 1;
    BOOL valid = YES;
    NSMutableArray<NSNumber *> *shape = [NSMutableArray arrayWithCapacity:rank];
    for (size_t i = 0; i < rank; i++) {
      if (dims[i] < 0 || dims[i] > (1 << 24)) {
        valid = NO;
      } else {
        count *= (size_t)dims[i];
      }
      [shape addObject:@(dims[i])];
    }
    if (!valid || count > (1 << 26)) {
      if (error != NULL) {
        *error = JROrtError(-1, [NSString stringWithFormat:@"output shape %@", shape]);
      }
      break;
    }
    void *data = NULL;
    if (!JROrtOk(api, api->GetTensorMutableData(output, &data), "GetTensorMutableData", error)) {
      break;
    }
    if (data == NULL && count > 0) {
      if (error != NULL) {
        *error = JROrtError(-1, @"output has no data");
      }
      break;
    }
    NSData *bytes = count > 0 ? [NSData dataWithBytes:data length:count * sizeof(float)] : [NSData data];
    result = [[JROrtOutput alloc] initWithData:bytes shape:shape];
  } while (0);

  if (info != NULL) {
    api->ReleaseTensorTypeAndShapeInfo(info);
  }
  if (output != NULL) {
    api->ReleaseValue(output);
  }
  if (riwayaValue != NULL) {
    api->ReleaseValue(riwayaValue);
  }
  if (melValue != NULL) {
    api->ReleaseValue(melValue);
  }
  return result;
}

- (void)dealloc {
  if (_api == NULL) {
    return;
  }
  if (_cpu != NULL) {
    _api->ReleaseMemoryInfo(_cpu);
  }
  if (_session != NULL) {
    _api->ReleaseSession(_session);
  }
  if (_env != NULL) {
    _api->ReleaseEnv(_env);
  }
}

@end
