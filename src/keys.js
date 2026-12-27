// Keys for the AIs you add. Encrypted by Windows for your account, in a file of their own.
const fs = require('node:fs');
function createKeys(file, safe) {
  let all = {}; try { all = JSON.parse(fs.readFileSync(file, 'utf8')) || {}; } catch { /* none yet */ }
  return {
    // A key is only given back for the address it was typed for.
    get({ id, url }) { const k = all[id]; if (!k || k.url !== url) return ''; try { return safe.decryptString(Buffer.from(k.key, 'base64')); } catch { return ''; } },
    set({ id, url }, key) {
      if (key && !safe.isEncryptionAvailable()) throw new Error('Windows cannot encrypt the key right now, so it was not saved.');
      if (key) all[id] = { url, key: safe.encryptString(key).toString('base64') }; else delete all[id];
      fs.writeFileSync(file + '.new', JSON.stringify(all), { mode: 0o600 }); fs.renameSync(file + '.new', file); // whole or not at all
    },
  };
}
module.exports = { createKeys };
