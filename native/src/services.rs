use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{
    io::{Read, Write},
    path::PathBuf,
    time::Duration,
};
pub type Reply = Result<Value, String>;
pub const VERSION: &str = match option_env!("VOCANOMI_VERSION") {
    Some(v) => v,
    None => env!("CARGO_PKG_VERSION"),
};

fn agent(seconds: u64) -> ureq::Agent {
    ureq::Agent::config_builder()
        .https_only(true)
        .timeout_global(Some(Duration::from_secs(seconds)))
        .user_agent("VocaNomi-Native")
        .build()
        .into()
}
fn version(v: &str) -> Option<[u32; 3]> {
    let mut it = v.split('.');
    let parts = [
        it.next()?.parse().ok()?,
        it.next()?.parse().ok()?,
        it.next()?.parse().ok()?,
    ];
    it.next().is_none().then_some(parts)
}
pub fn platform() -> (&'static str, &'static str, &'static str) {
    let arch = if cfg!(target_arch = "aarch64") {
        "arm64"
    } else {
        "x64"
    };
    if cfg!(target_os = "windows") {
        ("win", arch, "exe")
    } else if cfg!(target_os = "macos") {
        ("mac", arch, "dmg")
    } else {
        ("linux", arch, "tar.gz")
    }
}
fn select(releases: &Value, repo: &str) -> Reply {
    let (os, arch, ext) = platform();
    let mut newest = version(VERSION).ok_or("Sai phiên bản")?;
    let mut found = Value::Null;
    for r in releases.as_array().ok_or("Chưa tìm được phiên bản")? {
        if r["prerelease"] == true || r["draft"] == true {
            continue;
        }
        let Some(v) = r["tag_name"].as_str().and_then(|s| s.strip_prefix('v')) else {
            continue;
        };
        let Some(parts) = version(v) else { continue };
        if parts <= newest {
            continue;
        }
        let name = format!("VocaNomi-Native-{v}-{os}-{arch}.{ext}");
        let url = format!("https://github.com/{repo}/releases/download/v{v}/{name}");
        for a in r["assets"].as_array().into_iter().flatten() {
            let Some(digest) = a["digest"].as_str().and_then(|s| s.strip_prefix("sha256:")) else {
                continue;
            };
            if a["name"] == name
                && a["browser_download_url"] == url
                && a["state"] == "uploaded"
                && digest.len() == 64
                && digest.bytes().all(|b| b.is_ascii_hexdigit())
            {
                newest = parts;
                found = json!({"name":name,"url":url,"version":v,"digest":digest,"size":a["size"]});
            }
        }
    }
    Ok(found)
}
pub fn check(repo: &str) -> Reply {
    let body = agent(20)
        .get(format!(
            "https://api.github.com/repos/{repo}/releases?per_page=30"
        ))
        .call()
        .and_then(|mut r| r.body_mut().with_config().limit(8_000_000).read_to_string())
        .map_err(|_| "Không thể kiểm tra cập nhật.")?;
    select(
        &serde_json::from_str(&body).map_err(|_| "Danh sách phát hành không hợp lệ")?,
        repo,
    )
}
pub fn download(asset: &Value, mut progress: impl FnMut(u64)) -> Result<PathBuf, String> {
    let size = asset["size"]
        .as_u64()
        .filter(|s| *s > 0 && *s < 250_000_000)
        .ok_or("Kích thước không hợp lệ")?;
    let dir = dirs::cache_dir()
        .ok_or("Không tìm thấy bộ nhớ đệm")?
        .join("VocaNomiNative/updates");
    std::fs::create_dir_all(&dir).map_err(|_| "Không tạo được thư mục cập nhật")?;
    let path = dir.join(asset["name"].as_str().ok_or("Thiếu tên tệp")?);
    let mut file = tempfile::NamedTempFile::new_in(dir).map_err(|_| "Không ghi được tệp")?;
    let mut r = agent(300)
        .get(asset["url"].as_str().ok_or("Thiếu đường dẫn")?)
        .call()
        .map_err(|_| "Không tải được bản mới")?;
    let mut reader = r.body_mut().as_reader().take(size + 1);
    let mut hash = Sha256::new();
    let mut buf = [0; 65536];
    let mut received = 0;
    let mut last = 0;
    loop {
        let n = reader.read(&mut buf).map_err(|_| "Tải bị gián đoạn")?;
        if n == 0 {
            break;
        }
        hash.update(&buf[..n]);
        received += n as u64;
        let percent = (received * 100 / size).min(99);
        if percent != last {
            progress(percent);
            last = percent
        }
        file.write_all(&buf[..n])
            .map_err(|_| "Không lưu được bản mới")?;
    }
    if received != size || asset["digest"] != format!("{:x}", hash.finalize()) {
        return Err("Bản tải về không khớp mã SHA-256.".into());
    }
    file.persist(&path).map_err(|_| "Không lưu được bản mới")?;
    Ok(path)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn native_only() {
        let (os, arch, ext) = platform();
        let n = format!("VocaNomi-Native-99.0.2-{os}-{arch}.{ext}");
        let mut releases = json!([{"tag_name":"v99.0.2","assets":[{"name":n,"browser_download_url":format!("https://github.com/x/y/releases/download/v99.0.2/{n}"),"state":"uploaded","digest":format!("sha256:{}","a".repeat(64))}]}]);
        assert_eq!(select(&releases, "x/y").unwrap()["version"], "99.0.2");
        assert!(select(&releases, "x/z").unwrap().is_null());
        releases[0]["draft"] = json!(true);
        assert!(select(&releases, "x/y").unwrap().is_null());
    }
    #[test]
    fn skip_incompatible_release() {
        let (os, arch, ext) = platform();
        let release = |version: &str, cpu: &str| {
            let name = format!("VocaNomi-Native-{version}-{os}-{cpu}.{ext}");
            json!({"tag_name":format!("v{version}"), "assets":[{
                "name": name, "state":"uploaded","size":55,
                "browser_download_url":format!("https://github.com/x/y/releases/download/v{version}/{name}"),
                "digest":format!("sha256:{}", "a".repeat(64))
            }]})
        };
        let mut preview = release("99.0.12", arch);
        preview["prerelease"] = json!(true);
        let list = json!([
            release("99.0.13", "other"),
            preview,
            release("99.0.10", arch),
            release("99.0.9", arch)
        ]);
        assert_eq!(select(&list, "x/y").unwrap()["version"], "99.0.10");
        assert!(
            select(&json!([release(VERSION, arch)]), "x/y")
                .unwrap()
                .is_null()
        );
    }
}
