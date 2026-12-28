import jsPDF from "jspdf";
import html2canvas from "html2canvas";

// Render a full-width sheet even when the preview is inside a narrow mobile panel.
export async function captureBill(element: HTMLElement) {
  const sheet = element.cloneNode(true) as HTMLElement;
  const host = document.createElement("div");
  host.style.cssText =
    "position:fixed;left:-2000px;top:0;width:760px;pointer-events:none;background:white";
  sheet.style.cssText +=
    ";width:760px;max-width:none;box-shadow:none;padding:28px";
  host.append(sheet);
  document.body.append(host);
  try {
    await document.fonts.ready;
    await Promise.all(
      Array.from(sheet.querySelectorAll("img"), async (img) => {
        try {
          await img.decode();
        } catch {
          throw Error("Không tải được mã QR.");
        }
      }),
    );
    return await html2canvas(sheet, {
      windowWidth: 1024,
      scale: 2,
      useCORS: true,
      backgroundColor: "#ffffff",
      logging: false,
    });
  } finally {
    host.remove();
  }
}

export async function exportInvoiceToPdf(
  element: HTMLElement,
  fileName: string,
) {
  const canvas = await captureBill(element);
  const pdf = new jsPDF({ unit: "mm", format: "a5", orientation: "portrait" });
  const width = pdf.internal.pageSize.getWidth(),
    height = pdf.internal.pageSize.getHeight();
  const scale = Math.min(
    (width - 8) / canvas.width,
    (height - 8) / canvas.height,
  );
  const w = canvas.width * scale;
  pdf.addImage(
    canvas.toDataURL("image/png"),
    "PNG",
    (width - w) / 2,
    4,
    w,
    canvas.height * scale,
    undefined,
    "FAST",
  );
  pdf.save(fileName);
}
export async function printInvoiceDirect(element: HTMLElement) {
  const win = window.open("", "_blank");
  if (!win) throw Error("Trình duyệt đã chặn cửa sổ in.");
  try {
    const canvas = await captureBill(element);
    win.document.title = "Trọ Xinh • Phiếu A5";
    const style = win.document.createElement("style");
    style.textContent =
      "@page{size:A5 portrait;margin:4mm} body{margin:0} img{display:block;max-width:100%;width:140mm;max-height:201mm;object-fit:contain;margin:auto}";
    win.document.head.append(style);
    const img = win.document.createElement("img");
    img.src = canvas.toDataURL();
    win.document.body.append(img);
    await img.decode();
    win.print();
  } catch (e) {
    win.close();
    throw e;
  }
}
