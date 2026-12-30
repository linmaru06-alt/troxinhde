import 'leaflet/dist/leaflet.css';
import './fonts/index.css';
import './index.css';
import './mobile.css';
import './mobileViewport';

// On small screens let the native search form paint before evaluating the SPA.
// Skip the paint barrier in hidden tabs where animation frames may be suspended.
let started = false;
function start() {
  if (started) return;
  started = true;
  document.removeEventListener('visibilitychange', start);
  import('./main').catch(error => {
    console.error('Không thể tải ứng dụng', error);
    const retry = document.createElement('button');
    retry.textContent = 'Tải lại Trọ Xinh';
    retry.className = 'block mx-auto p-4 font-bold text-emerald-800';
    retry.onclick = () => location.reload();
    document.getElementById('root')?.prepend(retry);
  });
}
if (document.getElementById('first-search') && !document.hidden) {
  document.addEventListener('visibilitychange', start, { once: true });
  requestAnimationFrame(() => requestAnimationFrame(start));
} else {
  start();
}
