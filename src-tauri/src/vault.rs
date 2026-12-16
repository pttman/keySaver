use aes_gcm::{aead::Aead, Aes256Gcm, KeyInit, Nonce};
use base64::{engine::general_purpose::STANDARD, Engine};
use serde_json::{json, Value};
use std::{
    fs::{self, File},
    io::{Read, Write},
    path::{Path, PathBuf},
    sync::Mutex,
};
use tempfile::NamedTempFile;
use zeroize::Zeroizing;

const MAX_SIZE: usize = 15_000_000;
const BAD_FILE: &str = "加密文件格式有误";
const BAD_PASSWORD: &str = "主密码错误或文件已损坏";
const WRITE_FAILED: &str = "无法写入文件，请检查磁盘空间和目录权限";

pub struct Vault(pub Mutex<PathBuf>);

pub fn read(path: &Path) -> Result<Option<String>, String> {
    let file = match File::open(path) {
        Ok(file) => file,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(_) => return Err("无法读取保险库文件".into()),
    };
    let mut bytes = Vec::new();
    file.take(MAX_SIZE as u64 + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| "读取文件失败")?;
    if bytes.len() > MAX_SIZE {
        return Err("文件大小不能超过 15 MB".into());
    }
    String::from_utf8(bytes)
        .map(Some)
        .map_err(|_| BAD_FILE.into())
}

fn decode(value: &Value, size: usize) -> Result<Vec<u8>, String> {
    let bytes = STANDARD
        .decode(value.as_str().ok_or(BAD_FILE)?)
        .map_err(|_| BAD_FILE)?;
    if bytes.len() != size {
        return Err(BAD_FILE.into());
    }
    Ok(bytes)
}

pub fn validate(text: &str) -> Result<(), String> {
    if text.len() > MAX_SIZE {
        return Err("文件大小不能超过 15 MB".into());
    }
    let v: Value = serde_json::from_str(text).map_err(|_| BAD_FILE)?;
    let data = v["ciphertext"].as_str().ok_or(BAD_FILE)?;
    if v["format"] != "keysaver"
        || v["version"] != 1
        || v["kdf"] != "PBKDF2-SHA256"
        || !matches!(v["iterations"].as_u64(), Some(100_000..=1_000_000))
        || data.len() > 14_000_000
        || STANDARD.decode(data).map_err(|_| BAD_FILE)?.len() < 16
    {
        return Err(BAD_FILE.into());
    }
    decode(&v["salt"], 16)?;
    decode(&v["iv"], 12)?;
    Ok(())
}

fn stage(path: &Path, text: &str) -> Result<NamedTempFile, String> {
    let dir = path.parent().ok_or(WRITE_FAILED)?;
    fs::create_dir_all(dir).map_err(|_| WRITE_FAILED)?;
    let mut temp = NamedTempFile::new_in(dir).map_err(|_| WRITE_FAILED)?;
    temp.write_all(text.as_bytes()).map_err(|_| WRITE_FAILED)?;
    temp.as_file().sync_all().map_err(|_| WRITE_FAILED)?;
    Ok(temp)
}

pub fn replace(path: &Path, text: &str) -> Result<(), String> {
    stage(path, text)?.persist(path).map_err(|_| WRITE_FAILED)?;
    Ok(())
}

pub fn write(path: &Path, original: Option<&str>, next: &str) -> Result<(), String> {
    validate(next)?;
    let tmp = stage(path, next)?;
    // Compare the exact bytes we read, including whitespace in older JSON files.
    if read(path)?.as_deref() != original {
        return Err("保险库文件已更改，请重新打开软件后解锁".into());
    }
    if let Some(previous) = original {
        let legacy = path.with_extension("json.legacy.bak");
        if serde_json::from_str::<Value>(previous).is_ok_and(|v| v["app"] == "keySaver")
            && !legacy.try_exists().map_err(|_| WRITE_FAILED)?
        {
            stage(&legacy, previous)?
                .persist_noclobber(legacy)
                .map_err(|_| WRITE_FAILED)?;
        }
        replace(&path.with_extension("json.bak"), previous)?;
    }
    tmp.persist(path).map_err(|_| WRITE_FAILED)?;
    Ok(())
}

pub fn decrypt(envelope: Value, password: String) -> Result<Value, String> {
    let password = Zeroizing::new(password);
    let data = envelope["data"].as_str().ok_or(BAD_FILE)?;
    if envelope["app"] != "keySaver"
        || envelope["version"] != 1
        || envelope["kdf"] != "scrypt"
        || password.len() > 1024
        || data.len() > 14_000_000
    {
        return Err(BAD_FILE.into());
    }
    let salt = decode(&envelope["salt"], 16)?;
    let iv = decode(&envelope["iv"], 12)?;
    let mut ciphertext = STANDARD.decode(data).map_err(|_| BAD_FILE)?;
    ciphertext.extend(decode(&envelope["tag"], 16)?);
    let params = scrypt::Params::new(15, 8, 1, 32).map_err(|_| BAD_FILE)?;
    let mut key = Zeroizing::new([0u8; 32]);
    scrypt::scrypt(password.as_bytes(), &salt, &params, key.as_mut()).map_err(|_| BAD_FILE)?;
    let cipher = Aes256Gcm::new_from_slice(key.as_ref()).map_err(|_| BAD_FILE)?;
    let plain = Zeroizing::new(
        cipher
            .decrypt(Nonce::from_slice(&iv), ciphertext.as_ref())
            .map_err(|_| BAD_PASSWORD)?,
    );
    let mut records: Value = serde_json::from_slice(&plain).map_err(|_| BAD_PASSWORD)?;
    for record in records.as_array_mut().ok_or(BAD_PASSWORD)? {
        let obj = record.as_object_mut().ok_or(BAD_PASSWORD)?;
        let single = obj.remove("key");
        if obj.get("keys").is_none_or(Value::is_null) {
            let keys = match single {
                Some(Value::String(key)) if !key.is_empty() => json!([{"label":"", "value":key}]),
                _ => json!([]),
            };
            obj.insert("keys".into(), keys);
        }
    }
    Ok(records)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn sample(n: u8) -> String {
        json!({"format":"keysaver","version":1,"kdf":"PBKDF2-SHA256","iterations":600000,
          "salt": STANDARD.encode([0;16]), "iv": STANDARD.encode([n;12]),
          "ciphertext": STANDARD.encode([n;32])})
        .to_string()
    }

    #[test]
    fn rejects_invalid_or_stale_writes() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("vault.json");
        let v1 = sample(1);
        assert_eq!(read(&path).unwrap(), None);
        write(&path, None, &v1).unwrap();
        assert!(write(&path, None, &sample(2)).is_err());
        assert!(write(&path, Some("changed"), &sample(2)).is_err());
        assert!(write(&path, Some(&v1), "{}").is_err());
        assert_eq!(read(&path).unwrap(), Some(v1));
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    #[test]
    fn backups_retain_original_bytes() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("vault.json");
        let old = "{ \"app\": \"keySaver\", \"kdf\": \"scrypt\" }\n";
        fs::write(&path, old).unwrap();
        let v1 = sample(1);
        write(&path, Some(old), &v1).unwrap();
        assert_eq!(
            fs::read_to_string(dir.path().join("vault.json.bak")).unwrap(),
            old
        );
        write(&path, Some(&v1), &sample(2)).unwrap();
        assert_eq!(
            fs::read_to_string(dir.path().join("vault.json.bak")).unwrap(),
            v1
        );
        assert_eq!(
            fs::read_to_string(dir.path().join("vault.json.legacy.bak")).unwrap(),
            old
        );
    }
}
