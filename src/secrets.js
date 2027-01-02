// Files that hold passwords or keys, by their name. The one place for everyone who asks: the memory, the readers, and the file tools of every AI.
// Code about secrets, such as secrets.js, is not a secret. native/src/read.rs has HIDDEN too; test/native.test.js compares them.
const path = require('node:path');
const HIDDEN = /^(.*\.(pem|key|p12|pfx|jks|keystore|kdbx?|ppk|ovpn|gpg|asc|der|crt|cer|env|tfvars)|id_(rsa|dsa|ecdsa|ed25519)\b.*|(?:.*[^a-z0-9])?(credentials?|secrets?|passwords?|passwd|api[-_ ]?keys?|tokens?|recovery[-_ ]codes?|seed[-_ ]phrase|contraseña|mot de passe|passwort|kennwort|kata (?:laluan|sandi)|senha|wachtwoord|parola|şifre|hasło|mật khẩu|пароль|पासवर्ड|密码|密碼|口令|パスワード|暗証番号|비밀번호|암호|รหัสผ่าน|كلمة (?:المرور|السر))(\.(json|txt|ya?ml|toml|ini|csv|xml|cfg|conf|properties|md|docx?|xlsx?|pdf|rtf|html?))?|(service[-_]?account|client[-_]secret).*\.json|_?netrc|htpasswd)$/i;
const KEYS = /(^|[\\/])(\.env(?!\.(example|sample|template)$)[^\\/]*|\.env[\\/].*|[^\\/]+\.env\.(?!(example|sample|template)$)[^\\/]*|id_(rsa|dsa|ecdsa|ed25519)[^\\/]*|\.npmrc|\.netrc|\.git-credentials|\.?(credentials?|secrets?|passwords?))$/i;
const LOOSE = /(^|[^a-z])(credentials?|secrets?|passwords?|passwd|api[-_ ]?keys?|recovery[-_ ]?codes?|seed[-_ ]?phrase)([^a-z]|$)/i;
const secret = file => { const f = String(file).replace(/[\\/. ]+$/, ''); return KEYS.test(f) || HIDDEN.test(path.win32.basename(f)); };
// For files that Plait picks by itself to hand on: here a name that only hints at it is enough.
const suspect = file => secret(file) || LOOSE.test(path.win32.basename(String(file)));
// The same for a program that takes only patterns. what: 'ask' or 'deny'.
const DATA = ['', '.json', '.txt', '.y*ml', '.toml', '.ini', '.xml', '.cfg', '.conf', '.properties', '.csv', '.md', '.docx', '.xlsx', '.pdf'];
const NAMES = ['*.env', '*.env.*', ...['pem', 'key', 'p12', 'pfx', 'jks', 'keystore', 'kdb', 'kdbx', 'ppk', 'ovpn', 'gpg', 'tfvars', 'npmrc', 'netrc', 'git-credentials'].map(x => '*.' + x), ...['rsa', 'dsa', 'ecdsa', 'ed25519'].map(x => `*id_${x}*`),
  ...['credential', 'credentials', 'secret', 'secrets', 'password', 'passwords', 'passwd'].flatMap(w => DATA.map(x => '*' + w + x))];
const patterns = what => Object.fromEntries(NAMES.map(p => [p, what]));
module.exports = { HIDDEN, secret, suspect, patterns };
