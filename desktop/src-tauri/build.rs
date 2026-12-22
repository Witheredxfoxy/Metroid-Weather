// Reads the Android version (app/build.gradle) so both apps always share one version number.
fn main() {
    let gradle = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../app/build.gradle");
    println!("cargo:rerun-if-changed={}", gradle.display());
    let txt = std::fs::read_to_string(&gradle).unwrap_or_default();
    let code = txt
        .lines()
        .find_map(|l| l.trim().strip_prefix("versionCode "))
        .map(|s| s.trim().to_string())
        .unwrap_or_else(|| "0".into());
    let name = txt
        .lines()
        .find_map(|l| l.trim().strip_prefix("versionName "))
        .map(|s| s.trim().trim_matches(|c| c == '\'' || c == '"').to_string())
        .unwrap_or_else(|| "0".into());
    println!("cargo:rustc-env=MW_VCODE={}", code);
    println!("cargo:rustc-env=MW_VNAME={}", name);
    tauri_build::build()
}
