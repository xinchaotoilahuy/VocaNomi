// Stage a verified replacement beside the running app. No administrator rights required.
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::{self, Read},
    path::{Path, PathBuf},
    process::{Command, Stdio},
};

fn verify(path: &Path, asset: &Value) -> io::Result<()> {
    let mut f = fs::File::open(path)?;
    let mut h = Sha256::new();
    let mut buf = [0; 65536];
    loop {
        let n = f.read(&mut buf)?;
        if n == 0 {
            break;
        }
        h.update(&buf[..n]);
    }
    if asset["digest"] != format!("{:x}", h.finalize()) || asset["size"] != f.metadata()?.len() {
        return Err(io::Error::other("Tệp cập nhật đã thay đổi."));
    }
    Ok(())
}
#[cfg(unix)]
fn run(cmd: &mut Command) -> io::Result<()> {
    let status = cmd.status()?;
    if !status.success() {
        return Err(io::Error::other(
            "Không thể kiểm tra hoặc giải nén gói cập nhật.",
        ));
    }
    Ok(())
}
#[cfg(target_os = "macos")]
fn validate_mac(app: &Path, version: &str) -> io::Result<()> {
    let plist = app.join("Contents/Info.plist");
    for (k, v) in [
        ("CFBundleIdentifier", "com.vocanomi.native"),
        ("CFBundleShortVersionString", version),
    ] {
        let output = Command::new("/usr/libexec/PlistBuddy")
            .args(["-c", &format!("Print :{k}")])
            .arg(&plist)
            .output()?;
        if !output.status.success() || String::from_utf8_lossy(&output.stdout).trim() != v {
            return Err(io::Error::other("Sai ứng dụng hoặc phiên bản."));
        }
    }
    run(Command::new("/usr/bin/codesign")
        .args(["--verify", "--deep", "--strict"])
        .arg(app))
}
#[cfg(target_os = "macos")]
fn target() -> io::Result<PathBuf> {
    let exe = std::env::current_exe()?;
    let app = exe
        .ancestors()
        .nth(3)
        .ok_or(io::Error::other("Chưa cài ứng dụng."))?;
    if app.extension().and_then(|s| s.to_str()) != Some("app")
        || app.starts_with("/Volumes")
        || app.to_string_lossy().contains("/AppTranslocation/")
    {
        return Err(io::Error::other(
            "Mở Voc Hub đã cài trong Applications.",
        ));
    }
    validate_mac(app, crate::services::VERSION)?;
    Ok(app.into())
}
#[cfg(not(target_os = "macos"))]
fn target() -> io::Result<PathBuf> {
    std::env::current_exe()?.canonicalize()
}
fn prepare(source: &Path, asset: &Value) -> io::Result<(tempfile::TempDir, PathBuf, PathBuf)> {
    let old = target()?;
    let stage = tempfile::Builder::new()
        .prefix(".vocanomi-native-")
        .tempdir_in(
            old.parent()
                .ok_or(io::Error::other("Thiếu thư mục cài đặt"))?,
        )?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(stage.path(), fs::Permissions::from_mode(0o700))?;
    }
    let input = stage.path().join(
        source
            .file_name()
            .ok_or(io::Error::other("Thiếu tên tệp"))?,
    );
    fs::copy(source, &input)?;
    verify(&input, asset)?;
    #[cfg(target_os = "macos")]
    let next = {
        let mount = stage.path().join("volume");
        fs::create_dir(&mount)?;
        run(Command::new("/usr/bin/hdiutil")
            .args(["attach", "-readonly", "-nobrowse", "-mountpoint"])
            .arg(&mount)
            .arg(&input))?;
        let next = stage.path().join("next.app");
        let bundle = mount.join("Voc Hub.app");
        let bundle = if bundle.is_dir() {
            bundle
        } else {
            mount.join("VocaNomi.app")
        };
        let result = run(Command::new("/usr/bin/ditto")
            .arg(bundle)
            .arg(&next));
        run(Command::new("/usr/bin/hdiutil").arg("detach").arg(&mount))?;
        result?;
        validate_mac(&next, asset["version"].as_str().unwrap_or_default())?;
        next
    };
    #[cfg(target_os = "linux")]
    let next = {
        use std::os::unix::fs::PermissionsExt;
        let next = stage.path().join("next");
        run(Command::new("tar")
            .arg("-xOzf")
            .arg(&input)
            .arg("VocaNomi")
            .stdout(fs::File::create(&next)?))?;
        if next.metadata()?.len() == 0 {
            return Err(io::Error::other("Bản tải về bị trống"));
        }
        fs::set_permissions(&next, fs::Permissions::from_mode(0o755))?;
        next
    };
    #[cfg(target_os = "windows")]
    let next = input;
    Ok((stage, old, next))
}
pub fn launch(source: &Path, asset: &Value) -> io::Result<()> {
    let (stage, old, next) = prepare(source, asset)?;
    let pid = std::process::id().to_string();
    #[cfg(unix)]
    let mut cmd = {
        let mut c = Command::new("/bin/sh");
        c.args(["-c", include_str!("install.sh"), "vocanomi-update", &pid])
            .arg(&old)
            .arg(stage.path())
            .arg(&next);
        c
    };
    #[cfg(windows)]
    let mut cmd = {
        use std::os::windows::process::CommandExt;
        let mut c = Command::new("powershell.exe");
        c.creation_flags(0x08000000);
        c.args([
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            include_str!("install.ps1"),
        ])
        .env("VN_PID", &pid)
        .env("VN_APP", &old)
        .env("VN_STAGE", stage.path())
        .env("VN_NEXT", &next);
        c
    };
    cmd.stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .current_dir(stage.path())
        .spawn()?;
    let _ = stage.keep();
    Ok(())
}
// Acknowledge only after creating the native window and laying out the first frame.
pub fn acknowledge() {
    let mut args = std::env::args_os().skip(1);
    if args.next().as_deref() != Some(std::ffi::OsStr::new("--native-ready")) {
        return;
    }
    let (Some(name), Ok(target)) = (args.next(), target()) else {
        return;
    };
    let Ok(stage) = PathBuf::from(name).canonicalize() else {
        return;
    };
    if stage.parent() != target.parent()
        || !stage
            .file_name()
            .is_some_and(|n| n.to_string_lossy().starts_with(".vocanomi-native-"))
    {
        return;
    }
    let _ = fs::File::create_new(stage.join("healthy"));
}
#[cfg(test)]
mod tests {
    #[test]
    fn refuses_changed_asset() {
        let dir = tempfile::tempdir().unwrap();
        let f = dir.path().join("test");
        std::fs::write(&f, b"abc").unwrap();
        let a = serde_json::json!({"size":3,"digest":"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"});
        super::verify(&f, &a).unwrap();
        std::fs::write(&f, b"xyz").unwrap();
        assert!(super::verify(&f, &a).is_err());
    }
}

#[cfg(all(unix, test))]
#[test]
fn installer_swaps_and_rolls_back() {
    use std::os::unix::fs::PermissionsExt;
    for healthy in [true, false] {
        let tmp = tempfile::tempdir().unwrap();
        let root = tmp.path().canonicalize().unwrap();
        let stage = root.join(".vocanomi-native-test");
        fs::create_dir(&stage).unwrap();
        let app = root.join("VocaNomi Test");
        let next = stage.join("next");
        let old = "#!/bin/sh\nexit 0\n";
        let new = if healthy {
            "#!/bin/sh\ntouch \"$2/healthy\"\n"
        } else {
            "#!/bin/sh\nexit 1\n"
        };
        for (path, body) in [(&app, old), (&next, new)] {
            fs::write(path, body).unwrap();
            fs::set_permissions(path, fs::Permissions::from_mode(0o700)).unwrap();
        }
        let status = Command::new("/bin/sh")
            .args(["-c", include_str!("install.sh"), "test", "2147483646"])
            .arg(&app)
            .arg(&stage)
            .arg(&next)
            .status()
            .unwrap();
        assert_eq!(status.success(), healthy);
        assert_eq!(
            fs::read_to_string(app).unwrap(),
            if healthy { new } else { old }
        );
    }
}
