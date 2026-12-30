import { spawnSync } from 'node:child_process';

// Only suites that can run without credentials or external writes.
const suites = [
  'test-owner-portfolio.mjs',
  'test-private-058.mjs',
  'test-stabilization-db.mjs',
  'test-stabilization-db.mjs --056',
  'test-admin-reports.mjs',
  'test-finance62.mjs',
  'test-room-review066.mjs',
  'test-auto-approve-listings.mjs',
  'test-chat-inbox-system.mjs',
  'test-marketplace-chat067.mjs',
  'test-clickjacking-defense.mjs',
  'test-debounce-throttle.mjs',
  'test-demo-token.mjs',
  'test-email-logout.mjs',
  'test-find-or-create-conversation.mjs',
  'test-geo-map.mjs',
  'test-hover-prefetch.mjs',
  'test-k23-billing-engine.mjs',
  'test-k23-operations.mjs',
  'test-sign060.mjs',
  'test-rental069.mjs',
  'test-marketplace-filter.mjs',
  'test-marketplace-status.mjs',
  'test-mobile-responsive-flow.mjs',
  'test-monetization-pricing.mjs',
  'test-optimistic-ui.mjs',
  'test-payos-integration.mjs',
  'test-profile-identity.mjs',
  'test-report-rules.mjs',
  'test-role-system.mjs',
  'test-routing-parity.mjs',
  'test-skeleton-parity.mjs',
  'test-stream-upload.mjs',
  'test-user-blocks-and-hidden-items.mjs',
  'test-v8-cleanup.mjs',
  'test-wallet-topup-3step.mjs',
  'test-xss-zerotrust.mjs',
];
const failed = [];
for (const name of suites) {
  const result = spawnSync(process.execPath, ('scripts/'+name).split(' '), {stdio:'inherit', timeout:60000});
  if (result.status !== 0) failed.push(name);
}
console.log('Local suites', suites.length - failed.length, '/', suites.length);
if (failed.length) {
  console.error('Failed', failed);
  process.exitCode = 1;
}
