import assert from 'node:assert/strict';
import { isPermittedAdmin, isAdminIdentifier } from '../src/lib/security/sessionIntegrity.ts';
import { safeReturnUrl } from '../src/lib/returnUrl.ts';

for (const user of [null, {role:'user'}, {role:'owner'}, {role:'renter', id:'test-admin-name'}]) {
  assert.equal(isPermittedAdmin(user), false);
}
assert.equal(isPermittedAdmin({role:'admin',isDemoAccount:true,id:'demo_admin_troxinh'}),true);
assert.equal(isAdminIdentifier('quan66934@example.invalid'),false);
assert.equal(safeReturnUrl('/chu-tro/hop-dong?room=1#info'),'/chu-tro/hop-dong?room=1#info');
for(const url of [null,'//example.invalid','https://example.invalid','/dang-nhap','/dang-ky','/xac-thuc-otp','/../dang-nhap']) {
  assert.equal(safeReturnUrl(url),null);
}
console.log('Role and redirect checks passed');
