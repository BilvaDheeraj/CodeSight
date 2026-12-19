"""Multi-language Tree-sitter structural analysis (Python + JS/TS)."""
from __future__ import annotations

import re
from dataclasses import dataclass
from functools import lru_cache
from typing import Any

_PY_DEF_TYPES = {"function_definition", "class_definition"}
_JS_DEF_TYPES = {
    "function_declaration",
    "class_declaration",
    "method_definition",
    "arrow_function",
}


@dataclass
class Symbol:
    name: str
    kind: str
    start_line: int
    end_line: int
    parent: str | None = None

    @property
    def qualified_name(self) -> str:
        return f"{self.parent}.{self.name}" if self.parent else self.name


def detect_language(path: str) -> str | None:
    lower = path.lower()
    if lower.endswith(".py"):
        return "python"
    if lower.endswith((".ts", ".tsx")):
        return "typescript"
    if lower.endswith((".js", ".jsx", ".mjs")):
        return "javascript"
    return None


@lru_cache(maxsize=4)
def _get_parser(language_name: str = "python") -> Any | None:
    try:
        from tree_sitter import Language, Parser

        if language_name == "python":
            import tree_sitter_python as mod

            lang = Language(mod.language())
        elif language_name == "typescript":
            import tree_sitter_typescript as mod

            lang = Language(mod.language_typescript())
        elif language_name == "javascript":
            import tree_sitter_javascript as mod

            lang = Language(mod.language())
        else:
            return None
        try:
            return Parser(lang)
        except TypeError:
            parser = Parser()
            parser.language = lang
            return parser
    except Exception:
        return None


def _node_text(node: Any, source_bytes: bytes) -> str:
    return source_bytes[node.start_byte : node.end_byte].decode("utf-8", "replace")


def _py_def_node(node: Any) -> Any | None:
    if node.type in _PY_DEF_TYPES:
        return node
    if node.type == "decorated_definition":
        return next((c for c in node.children if c.type in _PY_DEF_TYPES), None)
    return None


def parse_symbols(source: str, language: str = "python") -> list[Symbol]:
    parser = _get_parser(language)
    if parser is None:
        return _regex_fallback_symbols(source)

    source_bytes = source.encode("utf-8")
    tree = parser.parse(source_bytes)
    symbols: list[Symbol] = []

    if language == "python":
        def visit_py(node: Any, class_parent: str | None) -> None:
            for child in node.children:
                defn = _py_def_node(child)
                if defn is not None:
                    name_node = defn.child_by_field_name("name")
                    name = _node_text(name_node, source_bytes) if name_node else "<anonymous>"
                    start_line = child.start_point[0] + 1
                    end_line = child.end_point[0] + 1
                    if defn.type == "class_definition":
                        symbols.append(Symbol(name, "class", start_line, end_line, class_parent))
                        body = defn.child_by_field_name("body")
                        if body is not None:
                            visit_py(body, name)
                    else:
                        kind = "method" if class_parent else "function"
                        symbols.append(Symbol(name, kind, start_line, end_line, class_parent))
                        body = defn.child_by_field_name("body")
                        if body is not None:
                            visit_py(body, class_parent)
                else:
                    visit_py(child, class_parent)

        visit_py(tree.root_node, None)
        return symbols

    # JS / TS traversal
    def visit_js(node: Any, class_parent: str | None) -> None:
        for child in node.children:
            if child.type in ("function_declaration", "class_declaration", "method_definition"):
                name_node = child.child_by_field_name("name")
                name = _node_text(name_node, source_bytes) if name_node else "<anonymous>"
                start_line = child.start_point[0] + 1
                end_line = child.end_point[0] + 1
                if child.type == "class_declaration":
                    symbols.append(Symbol(name, "class", start_line, end_line, class_parent))
                    body = child.child_by_field_name("body")
                    if body is not None:
                        visit_js(body, name)
                elif child.type == "method_definition":
                    symbols.append(Symbol(name, "method", start_line, end_line, class_parent))
                else:
                    symbols.append(Symbol(name, "function", start_line, end_line, class_parent))
            elif child.type in ("export_statement", "lexical_declaration", "variable_declarator", "class_body"):
                visit_js(child, class_parent)
            else:
                visit_js(child, class_parent)

    visit_js(tree.root_node, None)
    return symbols


def _regex_fallback_symbols(source: str) -> list[Symbol]:
    lines = source.splitlines()
    symbols: list[Symbol] = []
    pat = re.compile(r"^\s*(?:export\s+)?(?:async\s+)?(?:def|class|function)\s+([A-Za-z_][A-Za-z0-9_]*)")
    for idx, line in enumerate(lines, start=1):
        m = pat.match(line)
        if m:
            kind = "class" if "class " in line else "function"
            symbols.append(Symbol(m.group(1), kind, idx, min(len(lines), idx + 20)))
    return symbols


def top_level_symbols(source: str, language: str = "python") -> list[Symbol]:
    return [s for s in parse_symbols(source, language) if s.parent is None]


def class_method_symbols(source: str, class_name: str, language: str = "python") -> list[Symbol]:
    return [
        s
        for s in parse_symbols(source, language)
        if s.parent == class_name and s.kind == "method"
    ]


def enclosing_symbols(
    source: str, changed_ranges: list[tuple[int, int]], language: str = "python"
) -> list[Symbol]:
    if not changed_ranges:
        return []
    return [
        sym
        for sym in parse_symbols(source, language)
        if any(not (sym.end_line < s or sym.start_line > e) for s, e in changed_ranges)
    ]


def called_names_in_symbol(
    source: str, symbol: Symbol, language: str = "python"
) -> set[str]:
    lines = source.splitlines()
    snippet = "\n".join(lines[max(0, symbol.start_line - 1) : symbol.end_line])
    calls = set(re.findall(r"\b([A-Za-z_][A-Za-z0-9_]*)\s*\(", snippet))
    calls.discard(symbol.name)
    calls.discard("if")
    calls.discard("for")
    calls.discard("while")
    return calls
