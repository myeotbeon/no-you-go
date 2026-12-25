"""Runs again.js in the JavaScript engine of the old Edge, which every Windows still has. Called by engine.ts."""
import ctypes
import json
import sys
from ctypes import byref, c_size_t, c_void_p, c_wchar_p, wstring_at
from pathlib import Path

folder = Path(sys.argv[1])
js = ctypes.WinDLL("chakra.dll")

# It stopped learning in 2018. None of these has anything to do with numbers.
SINCE_THEN = """
var globalThis = this
function add(type, name, f) { if (!type[name]) type[name] = f }
add(Array.prototype, 'at', function (i) { return this[i < 0 ? this.length + i : i] })
add(String.prototype, 'at', function (i) { return this[i < 0 ? this.length + i : i] })
add(Array.prototype, 'flat', function () { return [].concat.apply([], this) })
add(Array.prototype, 'flatMap', function (f) { return [].concat.apply([], this.map(f)) })
add(Array.prototype, 'findLastIndex', function (f) { for (var i = this.length - 1; i >= 0; i--) if (f(this[i], i, this)) return i; return -1 })
add(Array.prototype, 'findLast', function (f) { return this[this.findLastIndex(f)] })
add(Object, 'fromEntries', function (all) { var o = {}; for (var one of all) o[one[0]] = one[1]; return o })
"""


def text(value: c_void_p) -> str:
    string, start, length = c_void_p(), c_void_p(), c_size_t()
    js.JsConvertValueToString(value, byref(string))
    js.JsStringToPointer(string, byref(start), byref(length))
    return wstring_at(start.value, length.value) if start.value else ""


def run(code: str, name: str) -> c_void_p:
    result = c_void_p()
    if js.JsRunScript(c_wchar_p(code), c_size_t(0), c_wchar_p(name), byref(result)):
        problem = c_void_p()
        js.JsGetAndClearException(byref(problem))
        sys.exit(f"{name}: {text(problem)}")
    return result


def answer(expression: str) -> str:
    """The engine throws away what only Python holds on to. So it gets a name over there first."""
    run(f"var kept = String({expression})", "answer")
    return text(run("kept", "kept"))


NO_WORK_IN_THE_BACKGROUND = 1
runtime, context = c_void_p(), c_void_p()
js.JsCreateRuntime(NO_WORK_IN_THE_BACKGROUND, None, byref(runtime))
js.JsCreateContext(runtime, byref(context))
js.JsSetCurrentContext(context)
run(SINCE_THEN, "since then")
run((folder / "again.js").read_text("utf8"), "again.js")
takes = (folder / "takes.json").read_text("utf8")
(folder / "again.json").write_text(answer(f"again({json.dumps(takes)})"), "utf8")
(folder / "loose.json").write_text(answer((folder / "loose.js").read_text("utf8")), "utf8")
js.JsSetCurrentContext(None)
js.JsDisposeRuntime(runtime)
version = ctypes.WinDLL("version.dll")
size = version.GetFileVersionInfoSizeW("chakra.dll", None)
info, block, length = ctypes.create_string_buffer(size), c_void_p(), ctypes.c_uint()
version.GetFileVersionInfoW("chakra.dll", 0, size, info)
version.VerQueryValueW(info, "\\", byref(block), byref(length))
high, low = (ctypes.c_uint32 * 13).from_address(block.value)[2:4]
print(f"{high >> 16}.{high & 0xFFFF}.{low >> 16}.{low & 0xFFFF}")
