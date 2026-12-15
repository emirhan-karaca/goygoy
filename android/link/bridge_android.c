#include <jni.h>
#include <stdlib.h>
#include <string.h>
#include "_cgo_export.h"

JNIEXPORT jbyteArray JNICALL Java_dev_goygoy_app_NativeLink_call(JNIEnv *env, jclass cls, jbyteArray request) {
    jsize n = (*env)->GetArrayLength(env, request);
    char *input = malloc((size_t)n+1);
    if (!input) return NULL;
    (*env)->GetByteArrayRegion(env, request, 0, n, (jbyte*)input);
    if ((*env)->ExceptionCheck(env)) {free(input); return NULL;}
    input[n] = 0;
    char *output = GoygoyCall(input);
    free(input);
    size_t len = strlen(output);
    jbyteArray response = len <= 2147483647 ? (*env)->NewByteArray(env, (jsize)len) : NULL;
    if (response) (*env)->SetByteArrayRegion(env, response, 0, (jsize)len, (jbyte*)output);
    free(output);
    return response;
}