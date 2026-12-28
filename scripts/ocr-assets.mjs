import { mkdirSync, copyFileSync } from "node:fs";
const dest = "public/ocr-v6/";
mkdirSync(dest, { recursive: true });
for (const file of [
  "tesseract.js/dist/worker.min.js",
  "tesseract.js-core/tesseract-core-lstm.wasm.js",
  ...["vie", "eng"].map(
    (l) =>
      "@tesseract.js-data/" + l + "/4.0.0_best_int/" + l + ".traineddata.gz",
  ),
]) {
  copyFileSync("node_modules/" + file, dest + file.split("/").pop());
}
