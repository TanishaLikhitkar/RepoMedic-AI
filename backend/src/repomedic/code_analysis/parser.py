import tree_sitter_python
from tree_sitter import Language, Parser

parser = Parser(Language(tree_sitter_python.language()))

IMPORTS = {"import_statement", "import_from_statement", "future_import_statement"}
DEFINITIONS = {"function_definition", "class_definition"}


def parse_file(path: str, text: str) -> dict:
    """Split one Python file into chunks with real line numbers."""
    root = parser.parse(text.encode("utf-8")).root_node
    lines = text.split("\n")
    chunks, imports = [], []

    def add(kind, symbol, start, end):
        chunks.append({
            "file_path": path, "symbol": symbol, "kind": kind,
            "start_line": start, "end_line": end,
            "code": "\n".join(lines[start - 1:end]),
        })

    # Functions, classes, methods and imports
    stack = [(root, "", False)]
    while stack:
        node, prefix, in_class = stack.pop()
        if node.type in IMPORTS:
            imports.append(node.text.decode("utf-8"))
            continue
        name_node = node.child_by_field_name("name")
        if node.type in DEFINITIONS and name_node:
            name = prefix + name_node.text.decode("utf-8")
            outer = node
            if node.parent.type == "decorated_definition":
                outer = node.parent
            start, end = outer.start_point[0] + 1, node.end_point[0] + 1
            if node.type == "function_definition" and b"overload" in outer.text.split(b"def ")[0]:
                continue
            is_class = node.type == "class_definition"
            if is_class:
                # Keep only the class header; methods get their own chunks
                body = node.child_by_field_name("body")
                for child in body.named_children:
                    if child.type in DEFINITIONS | {"decorated_definition"}:
                        end = max(start, child.start_point[0])
                        break
                add("class", name, start, end)
            else:
                add("method" if in_class else "function", name, start, end)
            prefix, in_class = name + ".", is_class
        for child in reversed(node.named_children):
            stack.append((child, prefix, in_class))

    # Code outside any function or class
    block = []
    for node in [*root.named_children, None]:
        if node is not None and node.type == "comment":
            continue
        skip = IMPORTS | DEFINITIONS | {"decorated_definition"}
        if node is not None and node.type not in skip:
            block.append(node)
        elif block:
            add("module", "<module>", block[0].start_point[0] + 1,
                block[-1].end_point[0] + 1)
            block = []

    return {"chunks": chunks, "imports": imports, "has_error": root.has_error}
