package dev.goygoy.app;

final class NativeLink {
    static { System.loadLibrary("goygoy"); }
    static native byte[] call(byte[] command);
    private NativeLink() {}
}