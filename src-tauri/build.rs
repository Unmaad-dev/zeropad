fn main() {
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
        cc::Build::new()
            .cpp(true)
            // Keep the C++ standard library in the bridge; no MSVCP140 install.
            .static_crt(true)
            .file("native/gameinput_bridge.cpp")
            .flag_if_supported("/std:c++17")
            .flag_if_supported("/EHsc")
            .warnings(true)
            .compile("zeropad_gameinput");
        println!("cargo:rustc-link-lib=setupapi");
        println!("cargo:rustc-link-lib=cfgmgr32");
        println!("cargo:rerun-if-changed=native/gameinput_bridge.cpp");
    }
    tauri_build::build()
}
