"""Chromium against a built SPA. Allow only static app GETs and emulate remote APIs."""
import os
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
    if table == "buildings":
        return send([dict(id=building, owner_id=owner, name="Nhà Mộc", rooms=[]),
                     dict(id="second", owner_id=owner, name="Tòa B", rooms=[])])
    if table == "rooms":
        if req.method == "PATCH":
            assert "owner_id=eq."+owner in req.url and "building_id=is.null" in req.url
            assert req.post_data_json == {"building_id": building}
            db["link"] = building
            return send({"id": room})
        return send([dict(id=room, title="Phòng kiểm thử", room_number="201", building_id=db.get("link"),
                          owner_id=owner, status="available", price=3500000, room_images=[], buildings={})])
    if table == "building_services":
        return send([dict(id=i, service=dict(icon=i, charge_type="per_unit"), is_active=True)
                     for i in ["zap", "droplets"]])
    if req.method in ("GET", "HEAD"):
        if table == "meter_readings":
            month = parse_qs(urlsplit(req.url).query)["billing_month"][0]
            return send([v for v in db[table] if month == "eq."+str(v["billing_month"])])
        return send(db.get(table, []))
    if table == "contract_056":
        value = req.post_data_json["payload"]
        record = dict(value, id="contract", status="active", tenant={"full_name": value["tenant_name"]})
        db["k23_contracts"].append(record)
        return send(record)
    if table == "meter_readings":
        db[table] = req.post_data_json
        return send([], 201)
    if table in db:
        if req.method == "PATCH":
            assert "id=eq.test" in req.url
            db[table][0].update(req.post_data_json)
            return send({"id": "test"})
        if table == "k23_expenses" and not db["denied"]:
            db["denied"].append(True)
            return send({"message": "Từ chối ghi"}, 403)
        record = dict(req.post_data_json, id="test", created_at="2026-05-01")
        db[table].append(record)
        return send(record, 201)
    return send([], 403)


def test(t):
    t.route("**/*", intercept)
    t.route_web_socket("**/*", lambda ws: None)
    t.on("pageerror", lambda e: errors.append(str(e)))
    t.set_default_timeout(9000)
    t.goto(base+"/chu-tro/van-hanh")
    t.wait_for_url("**/dang-nhap?*")
    t.get_by_role("button", name="Chủ trọ", exact=True).click()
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

    main.locator("summary").click()
    main.locator("details select").select_option(room)
    main.get_by_role("button", name="Liên kết với Nhà Mộc").click()
    expect(main.locator("summary")).to_have_count(0)
    print("PASS room link")
    for key, val in zip(["old0", "new0", "old1", "new1"], ["1240", "1200", "82", "87"]):
        fill(key, val)
    submit()
    assert not db["meter_readings"]
    fill("new0", "1308")
    expect(main.get_by_text("Tiêu thụ 68 kWh")).to_be_visible()
    submit()
    expect(main.get_by_text("Đã chốt 1/1 phòng")).to_be_visible()
    assert [r["current_reading"] for r in db["meter_readings"]] == [1308, 87]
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
    assert not db["k23_contracts"]
    submit()
    expect(main.get_by_text("Xem hợp đồng")).to_be_visible()
    t.reload()
    expect(main.get_by_text("Xem hợp đồng")).to_be_visible()
    assert db["k23_contracts"][0]["room_id"] == room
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
    main.get_by_label("Tòa nhà").select_option("second")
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
    print("PASS staff")


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH", "/usr/bin/chromium"))
    for width in [1366, 360]:
        print(base, width)
        db = {k: [] for k in ["k23_staff_assignments", "k23_issues", "k23_expenses",
                              "k23_contracts", "meter_readings", "denied"]}
        t = browser.new_page(service_workers="block", viewport={"width": width, "height": 850})
        try:
            test(t)
        except Exception:
            print(t.url, t.locator("body").inner_text()[-800:], errors)
            raise
        t.close()
