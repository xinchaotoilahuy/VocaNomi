use std::{env, process::Command};
fn main() {
    for path in [
        "catalog.cjs",
        "mascot.cjs",
        "../index.html",
        "../img",
        "../desktop-release.json",
        "../app-icon-192.png",
    ] {
        println!("cargo:rerun-if-changed={path}");
    }
    for key in ["VOCANOMI_VERSION", "GITHUB_REPOSITORY"] {
        println!("cargo:rerun-if-env-changed={key}");
    }
    let result = Command::new("node")
        .arg("catalog.cjs")
        .arg(env::var_os("OUT_DIR").unwrap())
        .status()
        .expect("Node.js is required at build time");
    assert!(result.success(), "Cannot prepare offline curriculum");

    use resvg::{tiny_skia, usvg};
    let dir = std::path::PathBuf::from(env::var_os("OUT_DIR").unwrap());
    let mut pixels = Vec::new();
    for i in 0..13 {
        let tree = usvg::Tree::from_data(
            &std::fs::read(dir.join(format!("{i}.svg"))).unwrap(),
            &usvg::Options::default(),
        )
        .unwrap();
        let size = if i == 12 { 320 } else { 64 };
        let mut pixmap = tiny_skia::Pixmap::new(size, size).unwrap();
        let scale = size as f32 / tree.size().width();
        resvg::render(
            &tree,
            tiny_skia::Transform::from_scale(scale, scale),
            &mut pixmap.as_mut(),
        );
        pixels.extend_from_slice(pixmap.data());
    }
    std::fs::write(dir.join("icons.rgba"), pixels).unwrap();
}
