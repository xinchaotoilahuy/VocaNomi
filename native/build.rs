fn main() {
    for k in ["VOCANOMI_VERSION", "GITHUB_REPOSITORY"] {
        println!("cargo:rerun-if-env-changed={k}");
    }
    println!("cargo:rerun-if-changed=prepare.cjs");
    assert!(
        std::process::Command::new("node")
            .arg("prepare.cjs")
            .status()
            .unwrap()
            .success()
    );
    tauri_build::build()
}
