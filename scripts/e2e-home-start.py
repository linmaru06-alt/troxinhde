"""Exercise native search before the SPA downloads and after React takes over."""
from playwright.sync_api import sync_playwright, expect
import os
from urllib.parse import urlsplit, parse_qs

base = os.getenv('LOCAL_FLOW_URL','http://127.0.0.1:4173')
assert urlsplit(base).hostname in ('localhost','127.0.0.1')
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'))
    for native in (True,False):
        t=browser.new_page(service_workers='block', is_mobile=True, viewport=dict(width=360,height=800))
        pending=[]
        t.route('**/*', lambda r: r.continue_() if r.request.url.startswith(base+'/') else r.abort())
        t.route('**/assets/index-*.js', lambda r: pending.append(r))
        t.goto(base+'/',wait_until='commit')
        keyword=t.get_by_label('Từ khóa tìm phòng')
        district=t.get_by_label('Khu vực tìm phòng')
        district.select_option(label="Quận Cầu Giấy")
        keyword.fill('CCMN')
        if not native:
            assert pending
            t.unroute('**/assets/index-*.js')
            for r in pending: r.continue_()
            expect(t.locator('#first-search')).to_have_count(0)
            expect(keyword).to_have_value('CCMN')
            expect(keyword).to_be_focused()
            expect(district).to_have_value('Quận Cầu Giấy')
        t.locator('.home-feed form button[type=submit]').click(no_wait_after=True)
        t.wait_for_url('**/tim-kiem?*',wait_until='commit')
        assert parse_qs(urlsplit(t.url).query)==dict(q=['CCMN'],khuVuc=['Quận Cầu Giấy'])
        print('PASS','native' if native else 'handoff')
        if native:
            for r in pending: r.abort()
        t.close()
    browser.close()
