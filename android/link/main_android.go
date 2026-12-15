package main

/*
#include <stdlib.h>
*/
import "C"

//export GoygoyCall
func GoygoyCall(input *C.char) *C.char {
	return C.CString(string(call([]byte(C.GoString(input)))))
}
