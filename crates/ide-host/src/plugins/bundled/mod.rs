//! Signed packages shipped with OpenPHP. Seed each once so uninstalling sticks.
use super::{Consent, PluginHost};
use ide_core::{IdeError, IdeResult};
use std::fs;

struct Bundle {
    id: &'static str,
    permissions: &'static [&'static str],
    files: &'static [(&'static str, &'static [u8])],
}

macro_rules! bundle {
    ($id:literal, $permissions:expr, $($file:literal),+ $(,)?) => {
        Bundle {
            id: $id,
            permissions: $permissions,
            files: &[$(($file, include_bytes!(concat!($id, "/", $file)))),+],
        }
    };
}

const BUNDLES: &[Bundle] = &[
    bundle!(
        "myrrr.atom-one-themes",
        &[],
        "LICENSE",
        "NOTICE.md",
        "README.md",
        "SIGNATURE.json",
        "icon.svg",
        "plugin.toml",
        "themes/atom-one-dark.scheme.json",
        "themes/atom-one-dark.theme.json",
        "themes/atom-one-light.scheme.json",
        "themes/atom-one-light.theme.json",
    ),
    bundle!(
        "wildcatdownstairs.minimap",
        &["editor.read"],
        "LICENSE",
        "README.md",
        "SIGNATURE.json",
        "icons/minimap.svg",
        "icons/minimap_dark.svg",
        "plugin.toml",
        "web/index.html",
        "web/assets/index-BCvD2oV_.js",
    ),
];

pub(super) fn install_defaults(host: &PluginHost) {
    for bundle in BUNDLES {
        if let Err(error) = seed(host, bundle) {
            tracing::warn!(plugin = bundle.id, %error, "could not install bundled plugin");
        }
    }
}

fn seed(host: &PluginHost, bundle: &Bundle) -> IdeResult<()> {
    let root = host.plugins_dir();
    let marker = root.join(format!(".seeded-{}", bundle.id));
    if marker.try_exists()? {
        return Ok(());
    }
    if !root.join(bundle.id).try_exists()? {
        let temp = tempfile::tempdir()?;
        for (name, bytes) in bundle.files {
            let path = temp.path().join(name);
            fs::create_dir_all(path.parent().unwrap())?;
            fs::write(path, bytes)?;
        }
        let preview = host.preview_install(temp.path())?;
        if preview.id != bundle.id || preview.capabilities.iter().any(|c| !bundle.permissions.contains(&c.id.as_str()))
        {
            return Err(IdeError::invalid("unexpected bundled plugin identity or permissions"));
        }
        host.install_from_dir(temp.path(), &Consent { optional: vec![], signer_change: false })?;
    }
    fs::write(marker, b"")?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::plugins::PluginEvent;
    use std::sync::Arc;

    #[test]
    fn bundled_plugins_install_once_and_respect_uninstall() {
        let dir = tempfile::tempdir().unwrap();
        let host =
            PluginHost::new(dir.path().to_owned(), Arc::new(|_: Option<&str>, _: PluginEvent| {}), Default::default())
                .unwrap();
        for bundle in BUNDLES {
            seed(&host, bundle).unwrap();
            assert!(host.get(bundle.id).is_ok());
            host.uninstall(bundle.id).unwrap();
            seed(&host, bundle).unwrap();
            assert!(host.get(bundle.id).is_err());
        }
    }
}
