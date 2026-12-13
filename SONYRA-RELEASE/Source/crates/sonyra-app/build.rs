fn main() {
    slint_build::compile("ui/app.slint").expect("Failed to compile SONYRA Slint UI");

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
