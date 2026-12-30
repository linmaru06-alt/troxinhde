"""Chromium against a built SPA. Allow only static app GETs and use an isolated PostgreSQL database and simulate Firebase."""
import os, json, subprocess
from urllib.parse import urlsplit, parse_qs
from playwright.sync_api import sync_playwright, expect

base = os.getenv("OPS_URL", "http://127.0.0.1:4173").rstrip("/")
owner = "00000000-0000-0000-0000-000000000002"
building = "d0000000-0000-0000-0000-000000000001"
room = "c0000000-0000-0000-0000-000000000001"
errors = []


def intercept(route):
    req = route.request
    path = urlsplit(req.url).path
    if req.url.startswith(base + "/") and req.method == "GET" and not path.startswith("/api/"):
        return route.continue_()
    headers = {"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*",
               "Access-Control-Allow-Methods": "GET,HEAD,POST,DELETE,PATCH,OPTIONS"}

    def send(data, code=200):
        return route.fulfill(status=code, headers=headers, json=data)

    if req.method == "OPTIONS":
        return send({})
    if path.endswith("/create-demo-token"):
        return send({"account": {"uid": "demo_owner_troxinh", "app_role": "owner", "name": "QA"}})
    if "/rest/v1/" not in path:
        return send({}, 400)
    table = path.split("/")[-1]
    global denied
    if table == "k23_expenses" and req.method == "POST" and not denied:
        denied = True
        return send({"message": "Từ chối ghi"}, 403)
    query = {k: v[0] for k,v in parse_qs(urlsplit(req.url).query).items()}
    if table == "rooms" and req.method == "PATCH":
        assert query["owner_id"] == "eq."+owner and query["building_id"] == "is.null"
        assert req.post_data_json == {"building_id": building}
    body = req.post_data_json if req.method in ("POST","PATCH") else None
    return send(sql(table, req.method, query, body))


def sql(table, method="GET", filters=None, body=None):
    line = json.dumps(dict(table=table,method=method,filters=filters or {},body=body))
    print(line, file=pg.stdin, flush=True)
    result = json.loads(pg.stdout.readline())
    assert "error" not in result, (table, result)
    return result["data"]


def test(t):
    t.route("**/*", intercept)
    t.route_web_socket("**/*", lambda ws: None)
    t.on("pageerror", lambda e: errors.append(str(e)))
    t.set_default_timeout(20000)
    t.goto(base+"/chu-tro/van-hanh")
    t.wait_for_url("**/dang-nhap?*")
    t.get_by_role("button", name="Chủ trọ", exact=True).click()
    t.wait_for_url("**/chu-tro/van-hanh")
    t.locator("main.ops").wait_for()
    t.wait_for_timeout(1200)
    # Only the intercepted PostgreSQL fixture is exercised here. The one-tap demo uses a separate in-memory portfolio.
    t.evaluate("""() => {
      const key = "troxinh_storage_v4";
      const store = JSON.parse(localStorage.getItem(key));
      store.state.currentUser = {...store.state.currentUser, id:"demo_owner_uuid", firebaseUid:"demo_owner_uuid", email:"owner@example.test", isDemoAccount:false};
      localStorage.setItem(key, JSON.stringify(store));
    }""")
    t.reload()
    main = t.locator("main.ops")

    def fit():
        assert t.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert main.evaluate('m=>m.scrollWidth<=m.clientWidth+1')

    def tab(name):
        main.locator("nav").get_by_text(name, exact=True).click()

    def fill(field, value):
        main.locator('[name="'+field+'"]').fill(value)

    def submit():
        fit()
        main.locator(".primary").click()

    expect(main.get_by_label("Tòa nhà").locator("option")).to_have_text(
        ["Nhà Mộc · #00000001", "Nhà Mộc · #00000002 — Cơ sở B"])
    main.locator("summary").click()
    main.locator("details select").select_option(room)
    main.get_by_role("button", name="Liên kết với Nhà Mộc").click()
    expect(main.locator("summary")).to_have_count(0)
    expect(main.locator("aside")).to_contain_text("P.201")
    expect(main).not_to_contain_text("P.P.")
    print("PASS room link")
    if t.viewport_size['width'] < 600:
        for label in ["Quét điện","Quét nước"]:
            main.get_by_role("button", name=label, exact=True).first.click()
            modal=t.get_by_role("dialog",name=label)
            modal.get_by_text("Mở camera").click()
            expect(modal.get_by_role("status")).to_contain_text("Không mở được camera")
            expect(modal.locator('input[type="file"]')).to_have_attribute("accept","image/*")
            modal.get_by_text("Đóng",exact=True).click()
        print("PASS camera permission fallback")
    for key, val in zip(["old0", "new0", "old1", "new1"], ["1240", "1200", "82", "87"]):
        fill(key, val)
    submit()
    assert not sql("meter_readings")
    fill("new0", "1308")
    expect(main.get_by_text("Tiêu thụ 68 kWh")).to_be_visible()
    submit()
    expect(main.get_by_text("Đã chốt 1/1 phòng")).to_be_visible()
    assert [int(r["current_reading"]) for r in sql("meter_readings")] == [1308, 87]
    t.reload()
    expect(main.locator('[name=new0]')).to_have_value("1308")
    print("PASS meter")
    tab("Hợp đồng")
    fill("tenant_name", "Mai Anh")
    fill("tenant_phone", "0912345678")
    fill("start_date", "2026-01-01")
    fill("end_date", "2090-01-01")
    main.get_by_role("button", name="Lưu bản nháp").click()
    tab("Điện nước")
    tab("Hợp đồng")
    expect(main.locator("[name=tenant_name]")).to_have_value("Mai Anh")
    assert not sql("k23_contracts")
    submit()
    expect(main.get_by_text("Xem hợp đồng")).to_be_visible()
    t.reload()
    expect(main.get_by_text("Xem hợp đồng")).to_be_visible()
    assert sql("k23_contracts")[0]["room_id"] == room
    print("PASS contract")
    tab("Chi phí")
    fill("title", "Vệ sinh")
    fill("amount", "650000")
    submit()
    expect(main.get_by_role("alert")).to_contain_text("Từ chối ghi")
    submit()
    expect(main.locator(".op-row")).to_contain_text("Vệ sinh")
    expect(main.locator(".op-row")).to_have_count(1)
    t.reload()
    expect(main.locator("article h2")).to_contain_text("650.000")
    main.get_by_label("Tòa nhà").select_option(index=1)
    expect(main.locator(".op-row")).to_have_count(0)
    main.get_by_label("Tòa nhà").select_option(building)
    print("PASS expense, rejected write, building isolation")
    tab("Sự cố")
    fill("title", "Rò nước")
    submit()
    fill("assigned", "An")
    fill("note", "Đã gọi thợ")
    main.locator("[name=status]").select_option("in_progress")
    submit()
    expect(main.locator(".op-row")).to_contain_text("Đang xử lý")
    t.reload()
    expect(main.locator("aside p")).to_contain_text("Đã gọi thợ")
    expect(main.locator("[name=assigned]")).to_have_value("An")
    print("PASS issue")
    tab("Nhân viên")
    fill("staff_name", "An")
    fill("phone", "0912345678")
    submit()
    expect(main.locator(".op-row")).to_contain_text("0/4")
    main.get_by_role("switch", name="Chốt điện nước").check()
    main.get_by_role("switch", name="Xử lý sự cố").check()
    submit()
    expect(main.locator(".op-row")).to_contain_text("2/4")
    t.reload()
    expect(main.get_by_role("switch", name="Chốt điện nước")).to_be_checked()
    expect(main.get_by_role("switch", name="Xem doanh thu")).not_to_be_checked()
    assert not errors, errors
    assert sql("k23_staff_assignments")[0]["can_manage_issues"]
    assert sql("k23_issues")[0]["status"] == "in_progress"
    assert len(sql("k23_expenses")) == 1
    assert sql("rooms")[0]["status"] == "rented"
    assert sql("k23_contracts")[0]["tenant"]["full_name"] == "Mai Anh"
    print("PASS staff and PostgreSQL readback")


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH", "/usr/bin/chromium"))
    for width in [1366, 360]:
        print(base, width)
        denied = False
        pg = subprocess.Popen(["node","scripts/k23-postgres-bridge.mjs"], text=True,
                              stdin=subprocess.PIPE, stdout=subprocess.PIPE)
        assert len(sql("rooms")) == 1
        t = browser.new_page(service_workers="block", viewport={"width": width, "height": 850})
        t.add_init_script("Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>{throw new DOMException('denied','NotAllowedError')}}})")
        try:
            test(t)
        except Exception:
            print(t.url, t.locator("body").inner_text()[-800:], errors)
            raise
        finally:
            t.close()
            pg.stdin.close()
            assert pg.wait(timeout=10) == 0
