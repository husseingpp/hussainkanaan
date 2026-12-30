// Android keeps an installed app open for days, so it would keep showing an old version.
// Coming back after 10 minutes away reloads the page, unless something is being typed.
let left = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { left = Date.now(); return; }
  const typing = document.querySelector('dialog[open]') || document.getElementById('amount')?.value || document.activeElement?.matches('input');
  if (left && Date.now() - left > 10 * 60e3 && navigator.onLine && !typing) location.reload();
});
