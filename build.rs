use std::process::Command;

fn resolve_build_sha() -> String {
    if let Ok(sha) = std::env::var("GITHUB_SHA") {
        let short: String = sha.trim().chars().take(7).collect();
        if short.len() >= 7 {
            return short;
        }
    }
    Command::new("git")
        .args(["rev-parse", "--short=7", "HEAD"])
        .output()
        .ok()
        .filter(|o| o.status.success())
        .and_then(|o| String::from_utf8(o.stdout).ok())
        .map(|s| s.trim().chars().take(7).collect())
        .unwrap_or_default()
}

fn emit_git_rerun_hints() {
    println!("cargo:rerun-if-env-changed=GITHUB_SHA");
    println!("cargo:rerun-if-changed=.git/HEAD");
    if let Ok(head) = std::fs::read_to_string(".git/HEAD") {
        if let Some(rel_ref) = head.trim().strip_prefix("ref: ") {
            let ref_path = format!(".git/{rel_ref}");
            if std::path::Path::new(&ref_path).exists() {
                println!("cargo:rerun-if-changed={ref_path}");
            }
        }
    }
}

fn main() {
    emit_git_rerun_hints();
    let build_sha = resolve_build_sha();
    println!("cargo:rustc-env=BUILD_COMMIT_SHA={build_sha}");

    #[cfg(target_os = "windows")]
    {
        let mut res = winres::WindowsResource::new();
        res.set_icon("assets/app.ico");
        res.set("ProductName", "NoLineLimit");
        res.set("FileDescription", "NoLineLimit Drawing Overlay for TradingView");
        res.set_manifest(
            r#"<assembly xmlns="urn:schemas-microsoft-com:asm.v1" manifestVersion="1.0">
  <trustInfo xmlns="urn:schemas-microsoft-com:asm.v3">
    <security>
      <requestedPrivileges>
        <requestedExecutionLevel level="asInvoker" uiAccess="false"/>
      </requestedPrivileges>
    </security>
  </trustInfo>
</assembly>"#,
        );
        let _ = res.compile();
    }
}
