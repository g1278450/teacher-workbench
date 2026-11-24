#!/bin/sh
# 打包給老師的檔案版：release/導師工作台_v<版本>/（html＋使用說明）和同名 zip
set -e
cd "$(dirname "$0")/.."

VERSION=$(node -p "require('./package.json').version")
NAME="TeacherWorkbench_v${VERSION}"
OUT="release/${NAME}"

npm run build
rm -rf "${OUT}" "release/${NAME}.zip"
mkdir -p "${OUT}"
cp dist/index.html "${OUT}/TeacherWorkbench.html"
cp docs/使用說明.md "${OUT}/README.md"
# 檔名一律用英文：Mac 壓縮的中文檔名，在 Windows 解壓縮常變亂碼
find "${OUT}" -name .DS_Store -delete
ditto -c -k --keepParent "${OUT}" "release/${NAME}.zip"

echo "完成：${OUT}/ 和 release/${NAME}.zip"
