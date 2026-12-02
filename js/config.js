/* Cluckwise — settings shared by the Manager app (index.html) and the Crew app (crew.html). */
window.CW_CONFIG = {
  // The Cluckwise sync server (worker/cluckwise-sync.js on Cloudflare). It keeps a farm's data in step
  // across devices and holds problem-report photos. A farm only uses it once "Share with other devices"
  // is turned on in Settings › Farm; until then everything stays on the device.
  SYNC_URL: 'https://cluckwise-sync.vonrmangaron.workers.dev',
  // Every name Cluckwise saves on a device starts with this, so it never mixes with another app
  // on the same web address (see js/store.js).
  STORAGE_PREFIX: 'cluckwise_app_'
};
