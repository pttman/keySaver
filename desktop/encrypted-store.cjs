const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const MAX_SIZE = 15_000_000;
function readEncrypted(file) {
  if (!fs.existsSync(file)) return null;
  if (fs.statSync(file).size > MAX_SIZE) throw new Error('保险库文件超过 15 MB');
  const text = fs.readFileSync(file, 'utf8');
  try { return JSON.stringify(JSON.parse(text)); } catch { return text; }
}
function bytes(value, size) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9+/]*={0,2}$/.test(value)) throw new Error('加密文件格式有误');
  const result = Buffer.from(value, 'base64');
  if (result.length !== size) throw new Error('加密文件格式有误');
  return result;
}
function validateEncrypted(text) {
  if (typeof text !== 'string' || Buffer.byteLength(text) > MAX_SIZE) throw new Error('加密文件大小有误');
  const value = JSON.parse(text);
  if (!value || value.format !== 'keysaver' || value.version !== 1 || value.kdf !== 'PBKDF2-SHA256' ||
    !Number.isInteger(value.iterations) || value.iterations < 100000 || value.iterations > 1000000 ||
    typeof value.ciphertext !== 'string' || value.ciphertext.length > 14000000 || Buffer.from(value.ciphertext, 'base64').length < 16) throw new Error('加密文件格式有误');
  bytes(value.salt, 16); bytes(value.iv, 12);
  return JSON.stringify(value);
}
function writeEncrypted(file, { original, next }) {
  const sealed = validateEncrypted(next);
  if (readEncrypted(file) !== original) throw new Error('保险库文件已更改，请重新打开软件后解锁');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${crypto.randomUUID()}.tmp`;
  try {
    const fd = fs.openSync(temp, 'wx');
    try { fs.writeFileSync(fd, sealed, 'utf8'); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    if (fs.existsSync(file)) {
      // Keep the original scrypt vault once, in addition to the rolling backup.
      let legacy = false;
      try { legacy = JSON.parse(original)?.app === 'keySaver'; } catch {}
      if (legacy && !fs.existsSync(`${file}.legacy.bak`)) fs.copyFileSync(file, `${file}.legacy.bak`, fs.constants.COPYFILE_EXCL);
      fs.copyFileSync(file, `${file}.bak`);
    }
    fs.renameSync(temp, file);
  } finally { if (fs.existsSync(temp)) fs.unlinkSync(temp); }
}
function decryptLegacy({ envelope, password }) {
  if (!envelope || envelope.app !== 'keySaver' || envelope.version !== 1 || envelope.kdf !== 'scrypt' ||
    typeof password !== 'string' || password.length > 256 || typeof envelope.data !== 'string' || envelope.data.length > 14000000) throw new Error('旧版加密文件格式有误');
  const salt = bytes(envelope.salt, 16), iv = bytes(envelope.iv, 12), tag = bytes(envelope.tag, 16);
  const key = crypto.scryptSync(password, salt, 32, { N: 1 << 15, r: 8, p: 1, maxmem: 128 * 1024 * 1024 });
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(Buffer.from(envelope.data, 'base64')), decipher.final()]);
    const records = JSON.parse(plain.toString('utf8'));
    if (!Array.isArray(records)) throw new Error();
    return records.map(record => {
      if (!record || typeof record !== 'object') throw new Error();
      const { key: oldKey, ...rest } = record;
      return { ...rest, keys: rest.keys || (oldKey ? [{ label: '', value: oldKey }] : []) };
    });
  } catch { throw new Error('主密码错误或文件已损坏'); }
  finally { key.fill(0); }
}
module.exports = { readEncrypted, writeEncrypted, decryptLegacy, validateEncrypted, MAX_SIZE };
