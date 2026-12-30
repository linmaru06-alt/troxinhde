"""Playwright regression tests. Start Vite preview on 127.0.0.1:4173 first.
All remote HTTP and WebSocket connections are intercepted before navigation.
"""

import json
import re
import os
from urllib.parse import urlsplit, parse_qs
from playwright.sync_api import sync_playwright, expect

base = "http://127.0.0.1:4173"
room_id = "c0000000-0000-0000-0000-000000000001"
owner_id = "00000000-0000-0000-0000-000000000002"
rooms = [
    dict(
        id=room_id,
        owner_id=owner_id,
        title="Phòng kiểm thử",
        room_number="101",
        price=3500000,
        area=25,
        status="available",
        verified=True,
        owner_name="Chủ thử",
        description="<b>Kiểm tra văn bản</b>",
        room_images=[],
        buildings={},
    )
]
errors, orders, saved = [], [], []
state = {"conflict": True, "reject_save": True}


def intercept(route):
    req = route.request
    if req.url.startswith(base + "/"):
        return route.continue_()
    path = urlsplit(req.url).path
    headers = {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "*",
        "Access-Control-Allow-Methods": "GET,HEAD,POST,DELETE,PATCH,OPTIONS",
    }

    def send(data, status=200):
        return route.fulfill(status=status, headers=headers, json=data)

    if req.method == "OPTIONS":
        return send({})
    # An owner demo profile with stale contact data must never become admin.
    if path.endswith("/create-demo-token") and req.post_data_json.get("demoType") == "owner":
        return send({"account": {
            "uid": "demo_owner_troxinh", "app_role": "owner",
            "name": "Chủ thử", "email": "admin@troxinh.vn",
        }})
    if "/rest/v1/" not in path:
        return send({}, 400)
    table = path.split("/")[-1]
    if table == "rooms":
        return send(rooms)
    if table == "saved_rooms":
        if req.method == "GET":
            return send(
                (saved[0] if saved else None) if "room_id=eq." in req.url else saved
            )
        if state["reject_save"]:
            return send({"message": "Không thể lưu"}, 403)
        if req.method == "POST":
            saved.append(req.post_data_json)
            return send(saved[0], 201)
        if req.method == "DELETE":
            return send(saved.pop())
    if table == "book_viewing_slot_atomic":
        orders.append(req.post_data_json)
        if state["conflict"]:
            return send({"message": "SLOT_ALREADY_BOOKED"}, 409)
        body = req.post_data_json
        state["booking"] = dict(
            id="booking-1",
            room_id=room_id,
            owner_id=owner_id,
            renter_id=body["p_renter_id"],
            requested_date=body["p_requested_date"],
            requested_time=body["p_requested_time"],
            renter_name="Renter E2E",
            room_title=rooms[0]["title"],
            rooms=rooms[0],
            status="pending",
            created_at="2026-01-01T00:00:00Z",
        )
        return send({"success": True, "booking_id": "booking-1"})
    if (
        table in ("view_owner_bookings", "viewing_requests")
        and req.method == "GET"
        and "booking" in state
    ):
        return send([state["booking"]])
    if table == "transition_booking_status":
        body = req.post_data_json
        if body["p_booking_id"] != "booking-1" or body["p_actor_id"] != (owner_id if body["p_actor_role"] == "owner" else state["booking"]["renter_id"]):
            return send({"success": False})
        state["booking"]["status"] = body["p_next_status"]
        return send({"success": True})
    if table == "viewing_requests" and req.method == "POST":
        errors.append("Direct insert after RPC failure")
    if table == "invoices":
        return send(
            [
                {
                    "id": "inv-1",
                    "owner_id": owner_id,
                    "room_id": room_id,
                    "invoice_code": "TEST-001",
                    "billing_month": 1,
                    "billing_year": 2026,
                    "status": "sent",
                    "total_amount": 3500000,
                    "paid_amount": 0,
                    "remaining": 3500000,
                }
            ]
        )
    return send([])


def page(role, width=1366):
    t = browser.new_page(
        service_workers="block", viewport={"width": width, "height": 850}
    )
    t.set_default_timeout(12000)
    t.route("**/*", intercept)
    t.route_web_socket("**/*", lambda ws: None)
    t.on("pageerror", lambda error: errors.append(str(error)))
    if role:
        t.goto(base + "/dang-nhap")
        t.get_by_text(role, exact=True).first.click()
        t.wait_for_url(lambda url: "/dang-nhap" not in url)
        t.reload()
    return t


def go(t, path):
    t.goto(base + path, wait_until="domcontentloaded")
    t.wait_for_timeout(600)
    expect(t.get_by_text("Đã xảy ra sự cố", exact=True)).to_have_count(0)


with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=os.getenv("CHROMIUM_PATH")
        or (
            "/usr/bin/chromium"
            if not os.getenv("CI") and os.path.exists("/usr/bin/chromium")
            else None
        )
    )
    t = page(None, 360)
    go(t, "/tim-kiem")
    expect(t.get_by_text("Phòng kiểm thử", exact=True).first).to_be_visible()
    expect(t.get_by_role("button", name="Xóa phòng")).to_have_count(0)
    go(t, "/phong/" + room_id)
    expect(t.get_by_text("Phòng kiểm thử", exact=True).first).to_be_visible()
    go(t, "/chu-tro/hop-dong?tab=abc#x")
    t.wait_for_url("**/dang-nhap?*")
    assert parse_qs(urlsplit(t.url).query)["returnUrl"] == [
        "/chu-tro/hop-dong?tab=abc#x"
    ]
    t.close()
    print("PASS guest")
    t = page("Người thuê")
    go(t, "/dang-ky-chu-tro")
    for attempt in range(2):
        identity = t.get_by_placeholder("Nhập số CCCD", exact=True)
        expect(identity).to_have_count(2)
        expect(identity.first).to_have_value("")
        expect(identity.last).to_have_value("")
        expect(t.locator('img[alt*="CCCD"]')).to_have_count(0)
        expect(t.get_by_placeholder("Nhập số điện thoại", exact=True).first).not_to_have_value("")
        if not attempt:
            identity.first.fill("123")
            t.reload()
    print("PASS registration identity is blank after reload, contact retained")
    for path, label, field in [
        ("/cho-do-cu", "Đăng Tin Thanh Lý", t.get_by_placeholder(re.compile("Bàn học gấp")).first),
        ("/tim-ban-cung-phong", "Đăng Tin Tìm Bạn Ghép", t.locator("textarea:visible").first),
    ]:
        go(t, path)
        open_post = t.get_by_text(label, exact=True).first
        open_post.click()
        expect(field).to_have_value("")
        field.fill("QA draft")
        t.wait_for_timeout(1100)
        for restore in (False, True):
            t.reload()
            t.once("dialog", lambda d: d.accept() if restore else d.dismiss())
            open_post.click()
            expect(field).to_have_value("QA draft" if restore else "")
        print("PASS draft consent", path)
    go(t, "/admin")
    expect(t.get_by_text("Không có quyền truy cập", exact=True)).to_be_visible()
    go(t, "/tim-kiem")
    expect(t.get_by_role("button",name="Xóa phòng")).to_have_count(0)
    heart = t.locator('button[aria-label="Lưu phòng"]:visible').first
    heart.click()
    expect(t.get_by_text("Không thể lưu phòng", exact=True).first).to_be_visible()
    assert not saved
    state["reject_save"] = False
    heart.click()
    expect(
        t.get_by_text("Đã lưu phòng thành công ❤️", exact=True).first
    ).to_be_visible()
    assert saved[0]["room_id"] == room_id
    rooms[0]["expires_at"] = "2020-01-01T00:00:00Z"
    go(t, "/tim-kiem")
    expect(t.get_by_text("Phòng kiểm thử", exact=True)).to_have_count(0)
    go(t, "/dat-lich/" + room_id)
    expect(t.locator('input[type="tel"]:visible')).to_have_count(0)
    del rooms[0]["expires_at"]
    go(t, "/dat-lich/" + room_id)
    # 10:00 in Vietnam regardless of the browser timezone.
    import datetime
    date_field = t.locator('input[type=date]:visible').first
    expect(date_field).to_have_value("")
    today = date_field.get_attribute("min")
    day = (datetime.date.fromisoformat(today) + datetime.timedelta(days=1)).isoformat()
    t.clock.set_fixed_time(today + "T03:00:00Z")
    t.reload()
    date_input = t.locator('input[type=date]:visible').first
    date_input.fill(today)
    expect(t.get_by_role("button", name=re.compile("08:30"))).to_be_disabled()
    t.get_by_role("button", name=re.compile("14:00")).click()
    date_input.fill(day)
    expect(t.locator("button[type=submit]:visible").last).to_be_disabled()
    expect(t.get_by_role("button", name=re.compile("08:30"))).to_be_enabled()
    t.get_by_role("button", name=re.compile("14:00")).click()
    t.evaluate("""() => { window.successSeen=false; new MutationObserver(()=>{
      if(document.body.innerText.includes('Đặt Lịch Xem Phòng Thành Công')) window.successSeen=true;
    }).observe(document.body,{subtree:true, childList:true}) }""")
    submit = t.locator("button[type=submit]:visible").last
    t.locator('input[type="tel"]:visible').last.fill("123")
    submit.click()
    expect(t.get_by_text("Số điện thoại không hợp lệ", exact=True).first).to_be_visible()
    assert not orders
    t.locator('input[type="tel"]:visible').last.fill("0912345678")
    submit.click()
    expect(
        t.get_by_text("Khung giờ này vừa có người đặt!", exact=True).first
    ).to_be_visible()
    assert len(orders) == 1 and not t.evaluate("window.successSeen")
    state["conflict"] = False
    t.get_by_role("button", name=re.compile("15:30")).click()
    submit.click()
    expect(t.get_by_text("Đặt Lịch Xem Phòng Thành Công!", exact=True)).to_be_visible()
    assert len(orders) == 2
    go(t, "/thong-bao")
    renter_page = t
    print("PASS renter")
    t = page(None)
    go(t, "/chu-tro")
    t.wait_for_url("**/dang-nhap?*")
    t.get_by_role("button", name="Chủ trọ", exact=True).click()
    expect(t).to_have_url(base + "/chu-tro", timeout=12000)
    expect(t.get_by_role("heading", name=re.compile("Xin chào"))).to_be_visible()
    expect(t).to_have_url(base + "/chu-tro")
    t.reload()
    expect(t.get_by_role("heading", name=re.compile("Xin chào"))).to_be_visible()
    expect(t).to_have_url(base + "/chu-tro")
    print("PASS owner direct entry and reload")
    go(t, "/tin-nhan")
    support = t.get_by_text("Ban Quản Trị Trọ Xinh", exact=True).first
    support.click()
    composer = t.get_by_placeholder(re.compile("Nhập (câu hỏi|tin nhắn)")).first
    composer.fill("QA local chat navigation")
    composer.press("Enter")
    expect(t.get_by_text("QA local chat navigation", exact=True).first).to_be_visible()
    t.get_by_role("button", name="Quay lại hộp thư").first.click()
    expect(t).to_have_url(base + "/tin-nhan")
    support.click()
    expect(composer).to_be_visible()
    # Keep the destination module pending while checking the old chat has gone.
    pending = []
    t.route("**/SearchPage-*.js", lambda route: pending.append(route))
    with t.expect_request("**/SearchPage-*.js"):
        t.locator('a[href="/tim-phong"]:visible').first.click()
    expect(t).to_have_url(base + "/tim-phong")
    expect(t.get_by_text("Hộp Thư Tin Nhắn", exact=True)).to_have_count(0)
    for route in pending:
        route.continue_()
    expect(t.get_by_text("Phòng kiểm thử", exact=True).first).to_be_visible()
    print("PASS chat back and exit while search module is pending")
    go(t, "/chu-tro/toa-nha/tao-moi")
    expect(t.get_by_placeholder(re.compile("Ví dụ: Tòa Nhà")).first).to_have_value("")
    go(t, "/chu-tro/phong/tao-moi")
    room_number = t.get_by_placeholder(re.compile("Ví dụ: P.305")).first
    expect(room_number).to_have_value("")
    room_number.fill("QA999")
    t.once("dialog", lambda dialog: dialog.dismiss())
    t.reload()
    expect(room_number).to_have_value("")
    t.once("dialog", lambda dialog: dialog.accept())
    t.reload()
    expect(room_number).to_have_value("QA999")
    print("PASS empty building, room, decline and accept saved draft")
    go(t, "/chu-tro/hop-dong")
    expect(t.get_by_text("Đã xảy ra sự cố", exact=True)).to_have_count(0)
    # Demo records are intentionally isolated from the simulated REST database.
    go(t, "/chu-tro/hoa-don")
    expect(t.locator("tbody tr")).to_have_count(30)
    t.get_by_text("Xem A5", exact=True).click()
    sheet = t.locator("[data-a5]")
    expect(sheet).to_have_attribute("data-a5", re.compile("^DEMO-CG-101-"))
    expect(sheet.locator("img")).to_have_count(0)
    with t.expect_download() as pdf:
        t.get_by_text("Xuất PDF", exact=True).click()
    assert pdf.value.path().read_bytes().startswith(b"%PDF-")
    assert state["booking"]["status"] == "pending"
    # A different isolated user exercises the mocked owner API and cross-role booking.
    t.evaluate("""id => {
      const key = "troxinh_storage_v4";
      const store = JSON.parse(localStorage.getItem(key));
      store.state.currentUser = {...store.state.currentUser, id, firebaseUid: id, email:"owner@example.test", isDemoAccount:false};
      localStorage.setItem(key, JSON.stringify(store));
    }""", "demo_owner_uuid")
    go(t, "/chu-tro/lich-hen")
    t.get_by_text("Danh sách", exact=True).first.click()
    t.get_by_text("Chi tiết & Xử lý →", exact=True).first.click()
    t.get_by_text("Xác nhận đón khách", exact=True).first.click()
    t.wait_for_timeout(800)
    assert state["booking"]["status"] == "confirmed"
    go(renter_page, "/lich-hen")
    expect(renter_page.get_by_text("Đã xác nhận", exact=True).first).to_be_visible()
    renter_page.get_by_text("Hủy hẹn", exact=True).first.click()
    expect(renter_page.get_by_text("Đã hủy", exact=True).first).to_be_visible()
    assert state["booking"]["status"] == "cancelled_by_renter"
    renter_page.reload()
    expect(renter_page.get_by_text("Đã hủy", exact=True).first).to_be_visible()
    state["booking"].update(status="pending", requested_date="2020-01-01")
    renter_page.reload()
    expect(renter_page.get_by_text("Hết hạn", exact=True).first).to_be_visible()
    expect(renter_page.get_by_text("Hủy hẹn", exact=True)).to_have_count(0)
    renter_page.close()
    t.reload()
    t.get_by_text("Danh sách", exact=True).first.click()
    t.get_by_text("Chi tiết & Xử lý →", exact=True).first.click()
    expect(t.get_by_text("Xác nhận đón khách", exact=True)).to_have_count(0)
    expect(t.get_by_text("Hết hạn", exact=True).filter(visible=True).first).to_be_visible()
    state["booking"].update(status="cancelled_by_renter", requested_date=day)
    print("PASS Vietnam time, confirmed cancellation, F5 and expired on both screens")
    go(t, "/chu-tro/hoa-don")
    expect(t.locator("body")).to_contain_text("3.500.000")
    t.get_by_text("Xem A5", exact=True).click()
    expect(sheet).to_have_attribute("data-a5", "TEST-001")
    expect(sheet).to_contain_text("3.500.000")
    t.get_by_text("Xem bảng", exact=True).click()
    import zipfile

    with t.expect_download() as download:
        t.get_by_text("Xuất Excel", exact=True).first.click()
    with zipfile.ZipFile(download.value.path()) as workbook:
        assert "xl/worksheets/sheet2.xml" in workbook.namelist()
        assert b"TEST-001" in b"".join(
            workbook.read(n) for n in workbook.namelist() if n.endswith(".xml")
        )
    go(t, "/chu-tro/thong-bao")
    t.close()
    print("PASS owner")
    t = page("Người thuê")
    go(t, "/lich-hen")
    expect(t.get_by_text("Đã hủy", exact=True).first).to_be_visible()
    t.close()
    print("PASS cross-role booking and spreadsheet export")
    t = page("Admin")
    go(t, "/admin/kiem-duyet")
    expect(t.locator("body")).to_contain_text("Trung Tâm Kiểm Duyệt")
    t.get_by_text("Đăng xuất", exact=True).first.click()
    t.wait_for_url(base + "/")
    go(t, "/admin")
    t.wait_for_url("**/dang-nhap?*")
    print("PASS admin")
    browser.close()
    assert not errors, errors
