// The Alerts card: this device's switch, what to be told about, and the data limit.
import { load } from '../../auth.js';
import { supported, isOn, turnOn, turnOff } from '../../push.js';
const $ = id => document.getElementById(id);
let settings = null, on = false;
const say = (text, bad) => { $('am').textContent = text; $('am').className = bad ? 'err' : ''; };
function draw() {
  $('apush').textContent = on ? 'Turn off on this device' : 'Turn on alerts on this device';
  $('apush').className = on ? 'wide' : 'wide go'; $('apush').hidden = !supported; $('atest').hidden = !on;
}
async function busy(button, work) {
  button.disabled = true; say('');
  try { await work(); } catch (e) { say(e.message, true); }
  button.disabled = false; draw();
}
export async function setup(changed) {
  [settings] = await load('alert_settings?select=offline,disk,data,budget,data_limit_gb,push_public_key');
  if (!settings) return null; // not the owner
  for (const k of ['offline', 'disk', 'data', 'budget']) {
    $('a-' + k).checked = settings[k];
    $('a-' + k).onchange = async e => {
      try { await change({ [k]: e.target.checked }); say(''); } catch (err) { e.target.checked = !e.target.checked; say(err.message, true); }
    };
  }
  $('limit').value = settings.data_limit_gb ?? '';
  $('lform').onsubmit = e => {
    e.preventDefault();
    busy($('lsave'), async () => {
      await change({ data_limit_gb: $('limit').value ? Number($('limit').value) : null });
      changed(settings); say($('limit').value ? 'Data limit saved.' : 'Data limit removed.');
    });
  };
  $('apush').onclick = () => busy($('apush'), async () => {
    if (on) { await turnOff(); on = false; say('Alerts are off on this device.'); }
    else { await turnOn(settings.push_public_key); on = true; say('Alerts are on. Send a test to check.'); }
  });
  $('atest').onclick = () => busy($('atest'), async () => { await load('rpc/alert_test', { method: 'POST', body: {} }); say('Test sent. It should arrive within a few seconds.'); });
  if (!supported) say('This browser cannot show notifications.');
  $('alerts').hidden = false; draw();
  isOn().then(v => { on = v; draw(); }).catch(() => {});
  return settings;
}
async function change(values) { await load('alert_settings?id=eq.1', { method: 'PATCH', body: values }); Object.assign(settings, values); }
