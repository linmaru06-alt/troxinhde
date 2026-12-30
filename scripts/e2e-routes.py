from playwright.sync_api import sync_playwright
import re, sys, json, os

failed = []
role = sys.argv[1]
base = os.getenv("ROUTE_URL","http://127.0.0.1:4173")
assert re.fullmatch(r"http://(127\.0\.0\.1|localhost):[0-9]+",base)
sizes = [int(x) for x in os.getenv("ROUTE_WIDTHS","1366,360").split(",")]
paths = re.findall(r'path="(/[^"]*)"', open("src/App.tsx").read())


def assign(x):
    if x.startswith(("/admin", "/quan-tri")):
        return "admin"
    if x.startswith(("/chu-tro", "/thanh-toan", "/vi-xu")):
        return "owner"
    if (
        paths.index("/onboarding")
        <= paths.index(x)
        < paths.index("/chu-tro/onboarding")
    ):
        return "renter"
    return "guest"


with sync_playwright() as p:
    b = p.chromium.launch(
        executable_path=os.getenv("CHROMIUM_PATH")
        or (None if os.getenv("CI") else "/usr/bin/chromium"),
        args=["--no-sandbox"],
    )
    t = b.new_page(service_workers="block")
    t.route(
        "**/*",
        lambda r: (
            r.continue_()
            if r.request.url.startswith(base + "/")
            else r.fulfill(
                status=400, headers={"Access-Control-Allow-Origin": "*"}, body="{}"
            )
        ),
    )
    t.route_web_socket("**/*", lambda ws: None)
    t.set_default_timeout(15000)
    err = []
    t.on("pageerror", lambda e: err.append(str(e)[:150]))
    t.on(
        "console",
        lambda m: (
            err.append(m.text.splitlines()[0][:120])
            if "ReferenceError" in m.text or "Uncaught error" in m.text
            else None
        ),
    )
    if role != "guest":
        t.goto(base + "/dang-nhap", wait_until="domcontentloaded")
        t.get_by_text(
            dict(owner="Chủ trọ", renter="Người thuê", admin="Admin")[role], exact=True
        ).first.click()
        t.wait_for_timeout(2400)
        assert "/dang-nhap" not in t.url
    for x in paths + (["/khong-ton-tai-e2e"] if role == "guest" else []):

        if x in paths and assign(x) != role:
            continue
        path = re.sub(r":\w+", "c0000000-0000-0000-0000-000000000001", x).replace(
            "*", "rooms"
        )
        err.clear()
        try:
            t.set_viewport_size(dict(width=sizes[0], height=900))
            t.goto(base + path, wait_until="domcontentloaded")
            t.wait_for_timeout(750)
            widths = []
            for w in sizes:
                t.set_viewport_size(dict(width=w, height=800))
                t.wait_for_timeout(150)
                widths.append(t.evaluate("document.documentElement.scrollWidth"))
            s = t.locator("body").inner_text()
            if (
                err
                or "Đã xảy ra sự cố" in s
                or not s.strip()
                or any(actual > limit for actual,limit in zip(widths,sizes))
            ):
                failed.append(x)
            print(
                json.dumps(
                    [
                        role,
                        x,
                        t.url[len(base) :],
                        *widths,
                        len(s),
                        "Đã xảy ra sự cố" in s,
                        list(set(err)),
                    ],
                    ensure_ascii=False,
                )
            )
        except Exception as e:
            failed.append(x)
            print(json.dumps([role, x, "timeout", 0, 0, 0, False, [str(e)[:65]]]))

    b.close()
if failed:
    raise SystemExit(str(failed))
