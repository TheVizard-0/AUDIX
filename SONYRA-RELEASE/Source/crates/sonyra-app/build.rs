fn main() {
    slint_build::compile("ui/app.slint").expect("Failed to compile SONYRA Slint UI");

    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("android") {
        // Ensure libsonyra_app.so consistently records DT_NEEDED: libc++_shared.so
        // to match the NDK C++ shared runtime used by Slint/Skia and Oboe.
        println!("cargo:rustc-link-lib=dylib=c++_shared");
    }

    #[cfg(target_os = "windows")]
    {
        let mut res = winres::WindowsResource::new();
        res.set("ProductName", "SONYRA");
        res.set(
            "FileDescription",
            "SONYRA — Feel Every Beat. Premium Offline Music & Professional Video Player",
        );
        res.set("CompanyName", "SONYRA");
        let icon_path = "../../platforms/windows/Assets/SONYRA.ico";
        if std::path::Path::new(icon_path).exists() {
            res.set_icon(icon_path);
        }
        let _ = res.compile();
    }
}
