from playwright.sync_api import sync_playwright,expect
import os,re
base=os.getenv('BASE','http://127.0.0.1:4173')
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 p=b.new_page(service_workers='block',viewport={'width':1366,'height':900})
 p.set_default_timeout(45000)
 p.on('pageerror',lambda e:print('ERROR',str(e)[:100]))
 def route(r):
  q=r.request
  if q.method not in ('GET','HEAD','OPTIONS') and '/rpc/get_' not in q.url and '/rpc/occupied_viewing_slots' not in q.url:
   print('BLOCK',q.url.split('?')[0].split('/')[-1]);r.abort()
  else:r.continue_()
 p.route('**/rest/v1/**',route)
 def go(path):p.goto(base+path,wait_until='domcontentloaded')
 def see(text):expect(p.locator('body')).to_contain_text(text,timeout=45000)
 def tap(text):p.get_by_text(text,exact=True).first.click()
 def sign(role):
  go('/dang-nhap');tap(role);p.wait_for_url(lambda u:'/dang-nhap' not in u,wait_until='domcontentloaded')
  see('DEMO');print('login',role)
 def logout():
  tap('Đăng xuất');p.wait_for_url(base+'/',wait_until='domcontentloaded');p.wait_for_timeout(1200)
 go('/tim-kiem');see('Tìm phòng')
 go('/admin');see('Tài khoản thử nghiệm nhanh');print('PASS guest')
 sign('Chủ trọ');go('/admin');see('Không có quyền truy cập')
 go('/chu-tro/lich-hen');tap('Danh sách');see('Nguyễn Văn An')
 p.get_by_text('Chi tiết & Xử lý →',exact=True).first.click();tap('Xác nhận đón khách');p.wait_for_timeout(900)
 p.reload(wait_until='domcontentloaded');tap('Danh sách');see('Đã xác nhận');print('PASS owner confirmed reload')
 logout();sign('Admin');go('/admin/lich-hen');see('Nguyễn Văn An');see('Đã xác nhận');print('PASS admin readback')
 logout();sign('Người thuê');go('/admin');see('Không có quyền truy cập')
 if os.getenv('SIMULATE_FAILURE'): p.route('**/rest/v1/viewing_requests*',lambda r:r.abort())
 go('/lich-hen');see('DEMO •');see('Đã xác nhận');print('PASS renter readback')
 p.reload(wait_until='domcontentloaded');see('DEMO •');see('Đã xác nhận');print('PASS reload')
 b.close()
