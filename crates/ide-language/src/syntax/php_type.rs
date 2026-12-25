use crate::{LanguageId, Syntax};
use tree_sitter::Node;

#[derive(Clone, Copy, Debug, PartialEq, Eq, serde::Serialize, serde::Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub enum PhpTypeKind {
    Class,
    AbstractClass,
    Interface,
    Enum,
    Trait,
}

impl Syntax {
    /// Prefer the file's namesake, or the only top-level type in a differently named file.
    pub fn php_type_kind(&self, stem: &str, text: &str) -> Option<PhpTypeKind> {
        self.analyze(&LanguageId::new("php"), text, |_, tree, source| {
            let mut types = Vec::new();
            declarations(tree.root_node(), source, &mut types);
            match types.as_slice() {
                [(_, kind)] => Some(*kind),
                _ => types.into_iter().find(|(name, _)| *name == stem).map(|(_, kind)| kind),
            }
        })
    }
}

fn declarations<'a>(parent: Node<'_>, source: &'a str, types: &mut Vec<(&'a str, PhpTypeKind)>) {
    for node in parent.named_children(&mut parent.walk()) {
        let kind = match node.kind() {
            "namespace_definition" => {
                if let Some(body) = node.child_by_field_name("body") {
                    declarations(body, source, types);
                }
                continue;
            }
            "class_declaration" => {
                if node.named_children(&mut node.walk()).any(|child| child.kind() == "abstract_modifier") {
                    PhpTypeKind::AbstractClass
                } else {
                    PhpTypeKind::Class
                }
            }
            "interface_declaration" => PhpTypeKind::Interface,
            "enum_declaration" => PhpTypeKind::Enum,
            "trait_declaration" => PhpTypeKind::Trait,
            _ => continue,
        };
        if let Some(name) = node.child_by_field_name("name").filter(|name| !name.is_missing()) {
            types.push((&source[name.byte_range()], kind));
        }
    }
}

#[test]
fn php_file_types() {
    use PhpTypeKind::*;
    let syntax = Syntax::new();
    for (src, expected) in [
        ("#[Demo] final readonly class Foo {}", Some(Class)),
        ("namespace App { abstract class Foo {} }", Some(AbstractClass)),
        ("namespace App; interface Foo {}", Some(Interface)),
        ("enum Foo: string {}", Some(Enum)),
        ("trait Other {}", Some(Trait)),
        ("class Other {} interface Foo {}", Some(Interface)),
        ("class Bar {} trait Other {}", None),
        ("/* trait Foo {} */ return 'class Foo {}';", None),
        ("return new class {};", None),
    ] {
        assert_eq!(syntax.php_type_kind("Foo", &format!("<?php {src}")), expected, "{src}");
    }
}
