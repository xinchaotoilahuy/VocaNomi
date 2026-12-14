use crate::model::Marks;
use base64::{
    Engine,
    engine::general_purpose::{STANDARD, URL_SAFE_NO_PAD},
};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{
    io::{Read, Write},
    path::PathBuf,
    process::{Child, Command, Stdio},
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
// Apps Script may wrap the response in an iframe. Decode the data envelope only, never execute HTML/JS.
fn envelope(body: &str, id: &str) -> Reply {
    let body = body.replace(r"\x22", "\"");
    for part in body.split(|c: char| !c.is_ascii_alphanumeric() && c != '-' && c != '_') {
        if !part.starts_with("eyJ") {
            continue;
        }
        if let Ok(bytes) = URL_SAFE_NO_PAD.decode(part)
            && let Ok(mut v) = serde_json::from_slice::<Value>(&bytes)
        {
            if v["vhRequest"] != id {
                continue;
            }
            return if v["ok"] == true {
                Ok(v["data"].take())
            } else {
                Err(v["error"].as_str().unwrap_or("Yêu cầu thất bại").to_owned())
            };
        }
    }
    Err("Máy chủ trả về dữ liệu không hợp lệ.".into())
}
pub fn call(url: &str, action: &str, data: Value) -> Reply {
    let id = format!("{:020}", rand::random::<u64>());
    let payload = json!({"id":id,"action":action,"origin":"null","data":data}).to_string();
    let body = agent(if action == "ai_complete" { 260 } else { 45 })
        .post(url)
        .send_form([("payload", payload)])
        .and_then(|mut res| {
            res.body_mut()
                .with_config()
                .limit(16_000_000)
                .read_to_string()
        })
        .map_err(|_| "Chưa kết nối được máy chủ. Kiểm tra mạng và thử lại.")?;
    envelope(&body, &id)
}

pub fn sync(url: &str, token: &str, prefix: &str, local: &Marks) -> Result<Marks, String> {
    for _ in 0..2 {
        let mut profile = call(url, "profile_load", json!({"token":token}))?;
        let p = &mut profile["progress"];
        if !p["revision"].is_u64() || !p["summary"].is_object() {
            return Err("Phiên bản dữ liệu không phù hợp".into());
        }
        let merged = local.patch(p, prefix)?;
        if !local.dirty() {
            return Ok(merged);
        }
        let result = call(
            url,
            "profile_save",
            json!({"token":token,"revision":p["revision"],"data":p["data"],"summary":p["summary"],"writeId":format!("{:032x}",rand::random::<u128>())}),
        )?;
        if result["conflict"] == false && result["revision"].is_u64() {
            return Ok(merged);
        }
        if result["conflict"] != true {
            break;
        }
    }
    Err("Tiến độ trên thiết bị khác vừa đổi. Hãy thử đồng bộ lại.".into())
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
pub fn speak(text: &str, slow: bool, voice: crate::model::Voice) -> std::io::Result<Child> {
    let rate = if slow {
        voice.slow.clamp(40, 90)
    } else {
        voice.rate.clamp(60, 130)
    };
    #[cfg(unix)]
    let speed = (180 * rate / 100).to_string();
    #[cfg(target_os = "macos")]
    let mut cmd = {
        let mut c = Command::new("/usr/bin/say");
        c.args([
            "-v",
            if voice.british { "Daniel" } else { "Samantha" },
            "-r",
            &speed,
        ]);
        c
    };
    #[cfg(target_os = "linux")]
    let mut cmd = {
        let mut c = Command::new("espeak-ng");
        c.args([
            "-v",
            if voice.british { "en-gb" } else { "en-us" },
            "-s",
            &speed,
            "--stdin",
        ]);
        c
    };
    #[cfg(target_os = "windows")]
    let mut cmd = {
        use std::os::windows::process::CommandExt;
        let mut c = Command::new("powershell.exe");
        c.creation_flags(0x08000000)
            .env("VOCANOMI_RATE",((rate as i32-100)/10).to_string())
            .env("VOCANOMI_LOCALE", if voice.british {"en-GB"} else {"en-US"})
            .args(["-NoProfile","-NonInteractive","-Command",r#"
[Console]::InputEncoding=[Text.Encoding]::UTF8
Add-Type -AssemblyName System.Speech
$s=New-Object System.Speech.Synthesis.SpeechSynthesizer
$voice=$s.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -eq $env:VOCANOMI_LOCALE } | Select-Object -First 1
if ($voice) { $s.SelectVoice($voice.VoiceInfo.Name) }
$s.Rate=[int]$env:VOCANOMI_RATE
$s.Speak([Console]::In.ReadToEnd())
"#]);
        c
    };
    let mut child = cmd.stdin(Stdio::piped()).stdout(Stdio::null()).spawn()?;
    child.stdin.take().unwrap().write_all(text.as_bytes())?;
    Ok(child)
}
pub fn picture(url: &str, src: &str) -> Option<eframe::egui::ColorImage> {
    static ART: &[u8] = include_bytes!(concat!(env!("OUT_DIR"), "/art.bin"));
    let bytes;
    let input = if let Some(id) = src.strip_prefix("vhimg:") {
        let cached = dirs::cache_dir()?
            .join("VocaNomiNative")
            .join(format!("{:x}", Sha256::digest(id.as_bytes())));
        bytes = if let Ok(b) = std::fs::read(&cached) {
            b
        } else {
            let data = call(url, "curriculum_image_get", json!({"id":id})).ok()?;
            let b = STANDARD
                .decode(data["image"].as_str()?.split_once(',')?.1)
                .ok()?;
            crate::model::atomic(&cached, &b).ok();
            b
        };
        &bytes[..]
    } else if src.starts_with("data:image/") {
        bytes = STANDARD.decode(src.split_once(',')?.1).ok()?;
        &bytes[..]
    } else {
        let (start, len) = src.split_once('-')?;
        let offset: usize = start.parse().ok()?;
        ART.get(offset..offset.checked_add(len.parse().ok()?)?)?
    };
    let mut reader = image::ImageReader::new(std::io::Cursor::new(input))
        .with_guessed_format()
        .ok()?;
    let mut limits = image::Limits::default();
    limits.max_image_width = Some(5000);
    limits.max_image_height = Some(5000);
    limits.max_alloc = Some(100_000_000);
    reader.limits(limits);
    let img = reader.decode().ok()?;
    let img = if img.width() > 640 || img.height() > 640 {
        img.thumbnail(640, 640)
    } else {
        img
    };
    let rgba = img.into_rgba8();
    Some(eframe::egui::ColorImage::from_rgba_unmultiplied(
        [rgba.width() as _, rgba.height() as _],
        &rgba,
    ))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn parses_existing_backend() {
        let data = json!({"vhRequest":"123","ok":true,"data":{"answer":"Tiếng Anh"}});
        let body = format!("var s=\"{}\";", URL_SAFE_NO_PAD.encode(data.to_string()));
        assert_eq!(envelope(&body, "123").unwrap()["answer"], "Tiếng Anh");
        assert!(envelope(&body, "124").is_err());
        assert!(envelope(&body.replace('"', r"\x22"), "123").is_ok());
    }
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
    #[test]
    fn image() {
        let c = crate::model::catalog();
        let src = c
            .courses
            .iter()
            .flat_map(|c| &c.units)
            .flat_map(|u| &u.words)
            .map(|w| &w.image)
            .find(|s| !s.is_empty() && !s.starts_with("vhimg:"))
            .unwrap();
        assert!(picture("", src).is_some());
    }
}

#[cfg(test)]
#[test]
#[ignore = "requires the deployed Apps Script service"]
fn live_ping() {
    let url = crate::model::catalog().backend;
    assert_eq!(
        call(&url, "ping", json!({})).unwrap()["service"],
        "VocaNomi"
    );
}
