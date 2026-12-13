use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum ThemeId {
    SoftNeumorphism,
    RoyalPurple,
    AmoledBlack,
    RoseGold,
    SkyBlue,
    DualNeumorphism,
    IvoryCream,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum AppearanceMode {
    System,
    Light,
    Dark,
}

#[derive(Debug, Clone, Copy)]
pub struct ThemePalette {
    pub bg_canvas: &'static str,
    pub bg_surface: &'static str,
    pub bg_elevated: &'static str,
    pub bg_inset: &'static str,
    pub text_primary: &'static str,
    pub text_secondary: &'static str,
    pub text_muted: &'static str,
    pub accent: &'static str,
    pub accent_contrast: &'static str,
    pub accent_secondary: &'static str,
    pub slider_track: &'static str,
}

#[derive(Debug, Clone, Copy)]
pub struct ThemeDefinition {
    pub id: ThemeId,
    pub name: &'static str,
    pub light: ThemePalette,
    pub dark: ThemePalette,
}

pub const THEMES: [ThemeDefinition; 7] = [
    ThemeDefinition {
        id: ThemeId::SoftNeumorphism,
        name: "Soft Neumorphism",
        light: ThemePalette {
            bg_canvas: "#E8ECF2",
            bg_surface: "#EEF2F7",
            bg_elevated: "#F4F7FB",
            bg_inset: "#DDE3EC",
            text_primary: "#1A202C",
            text_secondary: "#475569",
            text_muted: "#64748B",
            accent: "#4F6DF5",
            accent_contrast: "#FFFFFF",
            accent_secondary: "#3B5BDB",
            slider_track: "#D3DBE6",
        },
        dark: ThemePalette {
            bg_canvas: "#1C1F26",
            bg_surface: "#232730",
            bg_elevated: "#2A2F3A",
            bg_inset: "#171A20",
            text_primary: "#F1F5F9",
            text_secondary: "#B8C4D4",
            text_muted: "#8B98AB",
            accent: "#7B93FF",
            accent_contrast: "#0F172A",
            accent_secondary: "#5C7CFA",
            slider_track: "#15181E",
        },
    },
    ThemeDefinition {
        id: ThemeId::RoyalPurple,
        name: "Royal Purple",
        light: ThemePalette {
            bg_canvas: "#F1EEF9",
            bg_surface: "#F7F5FC",
            bg_elevated: "#FCFBFD",
            bg_inset: "#E4DEF3",
            text_primary: "#1E1535",
            text_secondary: "#4F4270",
            text_muted: "#6F6291",
            accent: "#6D3DF2",
            accent_contrast: "#FFFFFF",
            accent_secondary: "#8B5CF6",
            slider_track: "#DDD6F1",
        },
        dark: ThemePalette {
            bg_canvas: "#130F1F",
            bg_surface: "#1B152C",
            bg_elevated: "#231C38",
            bg_inset: "#0E0B18",
            text_primary: "#F5F3FF",
            text_secondary: "#C8BFE6",
            text_muted: "#988DBB",
            accent: "#A78BFA",
            accent_contrast: "#130F1F",
            accent_secondary: "#C084FC",
            slider_track: "#0C0915",
        },
    },
    ThemeDefinition {
        id: ThemeId::AmoledBlack,
        name: "AMOLED Black",
        light: ThemePalette {
            bg_canvas: "#F4F5F7",
            bg_surface: "#FFFFFF",
            bg_elevated: "#FFFFFF",
            bg_inset: "#E6E8ED",
            text_primary: "#0B0E14",
            text_secondary: "#3F4756",
            text_muted: "#656F82",
            accent: "#0F172A",
            accent_contrast: "#FFFFFF",
            accent_secondary: "#0284C7",
            slider_track: "#DCE0E8",
        },
        dark: ThemePalette {
            bg_canvas: "#000000",
            bg_surface: "#0B0C0F",
            bg_elevated: "#13151A",
            bg_inset: "#050608",
            text_primary: "#F8FAFC",
            text_secondary: "#B4BECA",
            text_muted: "#7E8A9B",
            accent: "#38BDF8",
            accent_contrast: "#020617",
            accent_secondary: "#7DD3FC",
            slider_track: "#161920",
        },
    },
    ThemeDefinition {
        id: ThemeId::RoseGold,
        name: "Rose Gold",
        light: ThemePalette {
            bg_canvas: "#F6EFEC",
            bg_surface: "#FBF7F5",
            bg_elevated: "#FFFDFC",
            bg_inset: "#EADED9",
            text_primary: "#281C1B",
            text_secondary: "#5F4946",
            text_muted: "#826A66",
            accent: "#B85D56",
            accent_contrast: "#FFFFFF",
            accent_secondary: "#D48A7E",
            slider_track: "#E3D3CD",
        },
        dark: ThemePalette {
            bg_canvas: "#1B1415",
            bg_surface: "#241B1D",
            bg_elevated: "#2E2325",
            bg_inset: "#140F10",
            text_primary: "#FBF4F3",
            text_secondary: "#D6BEBB",
            text_muted: "#A88E8A",
            accent: "#E59A92",
            accent_contrast: "#1B1415",
            accent_secondary: "#F0B6A8",
            slider_track: "#120C0D",
        },
    },
    ThemeDefinition {
        id: ThemeId::SkyBlue,
        name: "Sky Blue",
        light: ThemePalette {
            bg_canvas: "#E9F2F9",
            bg_surface: "#F1F7FC",
            bg_elevated: "#F9FCFF",
            bg_inset: "#D9E7F2",
            text_primary: "#0F2233",
            text_secondary: "#3E5970",
            text_muted: "#5D7A94",
            accent: "#0284C7",
            accent_contrast: "#FFFFFF",
            accent_secondary: "#0EA5E9",
            slider_track: "#CEE0EE",
        },
        dark: ThemePalette {
            bg_canvas: "#0E1721",
            bg_surface: "#14212F",
            bg_elevated: "#1C2C3D",
            bg_inset: "#0A1119",
            text_primary: "#F0F7FF",
            text_secondary: "#B6CCE0",
            text_muted: "#83A0BA",
            accent: "#38BDF8",
            accent_contrast: "#07131E",
            accent_secondary: "#60A5FA",
            slider_track: "#090F16",
        },
    },
    ThemeDefinition {
        id: ThemeId::DualNeumorphism,
        name: "Dual Neumorphism",
        light: ThemePalette {
            bg_canvas: "#E6E9EE",
            bg_surface: "#F3F5F8",
            bg_elevated: "#FFFFFF",
            bg_inset: "#D6DBE3",
            text_primary: "#111827",
            text_secondary: "#414C5E",
            text_muted: "#647084",
            accent: "#2563EB",
            accent_contrast: "#FFFFFF",
            accent_secondary: "#0D9488",
            slider_track: "#CCD3DE",
        },
        dark: ThemePalette {
            bg_canvas: "#14171D",
            bg_surface: "#1D212A",
            bg_elevated: "#262B37",
            bg_inset: "#0E1015",
            text_primary: "#F8FAFC",
            text_secondary: "#BAC4D4",
            text_muted: "#8894A8",
            accent: "#60A5FA",
            accent_contrast: "#0F172A",
            accent_secondary: "#2DD4BF",
            slider_track: "#0C0E13",
        },
    },
    ThemeDefinition {
        id: ThemeId::IvoryCream,
        name: "Ivory Cream",
        light: ThemePalette {
            bg_canvas: "#F3EEE4",
            bg_surface: "#FAF6EE",
            bg_elevated: "#FFFDF9",
            bg_inset: "#E6DEC9",
            text_primary: "#241E17",
            text_secondary: "#594E40",
            text_muted: "#7C6F5F",
            accent: "#9A5B2F",
            accent_contrast: "#FFFFFF",
            accent_secondary: "#B87643",
            slider_track: "#DFD6C3",
        },
        dark: ThemePalette {
            bg_canvas: "#1A1713",
            bg_surface: "#24201A",
            bg_elevated: "#2E2921",
            bg_inset: "#13110E",
            text_primary: "#FAF5EC",
            text_secondary: "#D4C9B8",
            text_muted: "#A19583",
            accent: "#DDA16A",
            accent_contrast: "#1A1713",
            accent_secondary: "#E7B98A",
            slider_track: "#110F0C",
        },
    },
];

pub fn all_themes() -> &'static [ThemeDefinition; 7] {
    &THEMES
}

pub fn resolve_palette(id: ThemeId, is_dark: bool) -> ThemePalette {
    let def = THEMES
        .iter()
        .find(|t| t.id == id)
        .unwrap_or(&THEMES[0]);
    if is_dark {
        def.dark
    } else {
        def.light
    }
}
