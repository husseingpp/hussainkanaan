// Notifications on this device. The browser's push address is saved in Supabase, readable by the owner only.
import { load } from './auth.js';
export const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const current = async () => (await (await navigator.serviceWorker.ready).pushManager.getSubscription());

async function register(sub) {
  const { endpoint, keys } = sub.toJSON();
  await load('push_devices', { method: 'POST', prefer: 'resolution=ignore-duplicates', body: { endpoint, p256dh: keys.p256dh, auth: keys.auth } });
}
// True when this device gets alerts. Also saves its address again, in case the server dropped it.
export async function isOn() {
  if (!supported || Notification.permission !== 'granted') return false;
  const sub = await current();
  if (sub) await register(sub);
  return !!sub;
}
export async function turnOn(publicKey) {
  if (await Notification.requestPermission() !== 'granted') {
    throw new Error('Notifications are blocked. Allow them for Toolbox in your phone settings, then try again.');
  }
  const reg = await navigator.serviceWorker.ready;
  let sub;
  try { sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey }); }
  catch { throw new Error('This browser could not set up notifications. Try again, or use Chrome.'); }
  try { await register(sub); } catch (e) { await sub.unsubscribe(); throw e; }
}
export async function turnOff() {
  if (!supported || !(await navigator.serviceWorker.getRegistration())) return;
  const sub = await current();
  if (!sub) return;
  await sub.unsubscribe(); // from here on nothing can arrive, even if the next line fails
  await load('push_devices?endpoint=eq.' + encodeURIComponent(sub.endpoint), { method: 'DELETE' });
}
