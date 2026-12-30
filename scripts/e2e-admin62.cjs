const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  const p = await browser.newPage({
    ...(process.env.ADMIN_MOBILE ? {viewport: {width: 375,height:812},hasTouch:true,isMobile:true, serviceWorkers:"block"} : {}),
    baseURL: process.env.BASE_URL || "http://127.0.0.1:5262",
  });
  if (process.env.ADMIN_MOBILE) {
    const base = new URL(process.env.BASE_URL || "http://127.0.0.1:5262");
    assert(["localhost", "127.0.0.1"].includes(base.hostname));
    await p.route("**/*", r => {
      const u = new URL(r.request().url());
      return u.origin === base.origin && r.request().method() === "GET" && !u.pathname.startsWith("/api/")
        ? r.continue() : r.fulfill({status:400, body:"{}"});
    });
    await p.routeWebSocket("**/*", () => {});
  }
  const errors = [],
    writes = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("request", (r) => {
    if (
      r.url().includes("/rest/v1/") &&
      r.method() !== "GET" &&
      r.method() !== "OPTIONS"
    )
      writes.push(new URL(r.url()).pathname);
  });
  p.setDefaultTimeout(process.env.ADMIN_MOBILE ? 30000 : 15000);
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const see = (t) => p.getByText(t, { exact: false }).first().waitFor();
  const go = (path) => p.goto(path, { waitUntil: "domcontentloaded" });
  const confirm = async () => {
    await p
      .locator("textarea:visible")
      .last()
      .fill("Đối chiếu dữ liệu mẫu trong phiên kiểm thử");
    const form = p.locator("form:visible").last();
    if (await form.locator("input[type=checkbox]").count())
      await form.locator("input[type=checkbox]").first().check();
    await form.locator("[type=submit]").click();
  };
  try {
    await go("/admin");
    await p.waitForURL("**/dang-nhap**");
    console.log("guest redirected");
    await p.waitForTimeout(1300);
    await click("Admin");
    await p.waitForURL("**/admin", {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });
    await see("Tổng 37 phòng");
    await p.reload({ waitUntil: "domcontentloaded" });
    await see("Tổng 37 phòng");
    console.log("admin F5");
    writes.length = 0;
    await go("/admin/kiem-duyet");
    await click("Kiểm duyệt theo Checklist");
    for (let i = 0; i < 5; i++)
      await p.locator("input[type=checkbox]:visible").nth(i).check();
    await click("Phê duyệt & Xuất bản");
    await see(/Chờ duyệt\s*1$/);
    await click("Kiểm duyệt theo Checklist");
    await click("Từ chối tin này");
    await confirm();
    await see(/Chờ duyệt\s*0$/);
    await p.reload({ waitUntil: "domcontentloaded" });
    await see(/Đang công khai\s*6$/);
    console.log("approve reject F5");
    await go("/admin/nguoi-dung");
    await p
      .locator("tr")
      .filter({ hasText: "Lê Minh Hà" })
      .getByRole("button", { name: "Khóa", exact: true })
      .click();
    await confirm();
    await click("Mở khóa");
    await p.getByText("Đã khóa", { exact: true }).waitFor({ state: "hidden" });
    console.log("ban unban");
    await go("/admin/don-chu-tro");
    await click("Xem Chi Tiết →");
    await click("Phê Duyệt Làm Chủ Trọ");
    await click("Xác Nhận Duyệt");
    await see("✓ Đã Phê Duyệt");
    console.log("owner application");
    await go("/admin/kiem-duyet");
    await p
      .getByRole("button", { name: /Báo Cáo Vi Phạm/i })
      .first()
      .click();
    await click("Bỏ qua");
    await see(/Báo Cáo Vi Phạm\s*0$/i);
    await go("/admin/nhat-ky");
    await see("approved_owner_application");
    await see("dismiss");
    await see("approved_room");
    await see("rejected_room");
    await see("unban_user");
    await go("/admin/thong-ke");
    await see("6 phòng đã công khai");
    await go("/admin/lich-hen");
    await see("15:30");
    await go("/admin/tai-chinh");
    await see("Gói Chuỗi");
    await p.locator("select:visible").first().selectOption({ label: "K23" });
    await see("demo-k23");
    console.log("audit metrics visits finance", writes, errors);
    assert.deepEqual(errors, []);
    assert.deepEqual(
      writes.filter((x) => !x.includes("/rpc/get_")),
      [],
    );
  } catch (e) {
    console.error(
      (await p.locator("body").innerText()).slice(120, 1250),
      errors,
      writes,
    );
    throw e;
  } finally {
    await browser.close();
  }
})();
