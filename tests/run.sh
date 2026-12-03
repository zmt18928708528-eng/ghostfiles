#!/bin/sh
# 用 macOS 自带的 JavaScriptCore 运行逻辑测试，无需安装 Node
cd "$(dirname "$0")/.." || exit 1
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc
if [ ! -x "$JSC" ]; then JSC=$(command -v jsc); fi
"$JSC" tests/run.js && "$JSC" tests/ui-smoke.js
