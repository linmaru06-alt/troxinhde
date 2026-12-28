export type Kind = "electricity" | "water" | "card" | "expense";
export type Fields = Record<string, string>;
const date = (s = "") =>
  s.replace(/^(\d\d)[./-]?(\d\d)[./-]?(\d{4})$/, "$3-$2-$1");
function parse(text: string, kind: Kind): Fields {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const day = text.match(/\b\d{2}[./-]\d{2}[./-]\d{4}\b/)?.[0];
  if (kind === "card") {
    const parts = text.trim().split("|");
    if (/^\d{12}$/.test(parts[0]) && parts.length >= 6)
      return {
        id: parts[0],
        name: parts[2],
        dob: date(parts[3]),
        address: parts[5],
      };
    const field = (r: RegExp) => {
      const i = lines.findIndex((l) => r.test(l));
      return i < 0 ? "" : lines[i].replace(r, "").trim() || lines[i + 1] || "";
    };
    return {
      id: text.match(/\b\d{12}\b/)?.[0] || "",
      name: field(/^.*(?:họ và tên|full name|ho va ten)[^:]*:\s*/i),
      dob: date(
        text.match(/(?:ngày sinh|birth).*?(\d\d[./-]\d\d[./-]\d{4})/i)?.[1] ||
          day,
      ),
      address: field(
        /^.*(?:thường trú|residence|địa chỉ|thuong tru)[^:]*:\s*/i,
      ),
    };
  }
  if (kind === "expense") {
    const total = lines
      .filter(
        (l) => /tổng|tong|total|phải trả|thanh toán/i.test(l) && /\d/.test(l),
      )
      .pop();
    return {
      title: lines[0] || "",
      amount:
        total
          ?.match(/\d[\d., ]*/g)
          ?.pop()
          ?.trim()
          .replace(/[,.]00$/, "")
          .replace(/\D/g, "") || "",
      day: date(day),
    };
  }
  return {
    reading:
      text
        .match(/\d+(?:[.,]\d+)?/g)
        ?.sort((a, b) => b.length - a.length)[0]
        ?.replace(",", ".") || "",
  };
}
export async function readPhoto(file: Blob, kind: Kind) {
  if (file.size > 16 * 1024 * 1024) throw Error("Ảnh vượt 16 MB");
  const bitmap = await createImageBitmap(file);
  const c = document.createElement("canvas");
  const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  c.width = bitmap.width * scale;
  c.height = bitmap.height * scale;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bitmap, 0, 0, c.width, c.height);
  bitmap.close();
  if (kind === "card") {
    const { default: qr } = await import("jsqr");
    const data = qr(
      ctx.getImageData(0, 0, c.width, c.height).data,
      c.width,
      c.height,
    )?.data;
    if (data && /^\d{12}\|/.test(data))
      return { fields: parse(data, kind), photo: "", confidence: 100 };
  }
  const meter = kind === "water" || kind === "electricity";
  const { createWorker, PSM } = await import("tesseract.js");
  const path = location.origin + "/ocr-v6/";
  const worker = await createWorker(meter ? "eng" : "vie+eng", 1, {
    workerPath: path + "worker.min.js",
    workerBlobURL: false,
    corePath: path + "tesseract-core-lstm.wasm.js",
    langPath: path,
    errorHandler: () => {},
  });
  try {
    await worker.setParameters(
      meter
        ? {
            tessedit_char_whitelist: "0123456789,.",
            tessedit_pageseg_mode: PSM.SINGLE_LINE,
          }
        : { tessedit_pageseg_mode: PSM.SINGLE_BLOCK },
    );
    const { data } = await worker.recognize(c);
    const small = document.createElement("canvas");
    const k = Math.min(1, 840 / Math.max(c.width, c.height));
    small.width = c.width * k;
    small.height = c.height * k;
    small.getContext("2d")!.drawImage(c, 0, 0, small.width, small.height);
    return {
      fields: parse(data.text, kind),
      photo: kind === "card" ? "" : small.toDataURL("image/jpeg", 0.68),
      confidence: data.confidence,
    };
  } finally {
    await worker.terminate();
  }
}
