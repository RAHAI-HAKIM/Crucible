"""A small reader for the frontend's TypeScript types, enough to check JSON responses against them.

It understands `export interface Name<T> extends A, B { field?: Type; ... }`, `export type Name = ...`
(string-literal unions and other aliases), inline object types, `Array<...>`, `T[]`, `Record<K, V>`,
`Partial<...>`, unions and `null`.

The check covers field names, presence, nesting **and value types**: `string`, `number` (not a boolean),
`boolean`, string literals and their unions (the value must be one of them), and nullability (`null` is
accepted only where the type says `| null`). An optional field (`name?:`) may be absent but not null.
Types it cannot model are reported as such rather than silently accepted.
"""

import re
from dataclasses import dataclass, field

PRIMITIVES = {"string", "number", "boolean"}


@dataclass
class Obj:
    fields: dict = field(default_factory=dict)  # name -> (optional, spec)
    extends: list = field(default_factory=list)
    params: list = field(default_factory=list)  # generic parameter names


@dataclass
class Types:
    interfaces: dict
    aliases: dict

    # dict-like access kept for callers that only read interfaces
    def __getitem__(self, name):
        return self.interfaces[name]

    def __contains__(self, name):
        return name in self.interfaces


def _strip_comments(src: str) -> str:
    src = re.sub(r"/\*.*?\*/", "", src, flags=re.S)
    return re.sub(r"//[^\n]*", "", src)


def _matching(src: str, start: int, open_ch: str, close_ch: str) -> int:
    depth = 0
    for i in range(start, len(src)):
        if src[i] == open_ch:
            depth += 1
        elif src[i] == close_ch:
            depth -= 1
            if depth == 0:
                return i
    raise ValueError("unbalanced")


def _top_level_semicolon(src: str, start: int) -> int:
    depth, quote = 0, None
    for i in range(start, len(src)):
        ch = src[i]
        if quote:
            quote = None if ch == quote else quote
        elif ch in "'\"":
            quote = ch
        elif ch in "{<([":
            depth += 1
        elif ch in "}>)]":
            depth -= 1
        elif ch == ";" and depth == 0:
            return i
    return len(src)


def _split_top(body: str, sep: str) -> list[str]:
    parts, depth, cur, quote = [], 0, [], None
    for ch in body:
        if quote:
            cur.append(ch)
            if ch == quote:
                quote = None
            continue
        if ch in "'\"":
            quote = ch
        elif ch in "{<([":
            depth += 1
        elif ch in "}>)]":
            depth -= 1
        if ch in sep and depth == 0 and quote is None:
            parts.append("".join(cur))
            cur = []
        else:
            cur.append(ch)
    parts.append("".join(cur))
    return [p.strip() for p in parts if p.strip()]


def parse_type(t: str):
    """A type spec: ("null", inner) for `X | null`, ("lit", {...}), ("prim", name), ("union", [...]),
    ("obj", Obj), ("array", spec), ("record", key_spec, value_spec), ("partial", spec), ("ref", name, args)."""
    t = t.strip()
    while t.startswith("(") and t.endswith(")") and _matching(t, 0, "(", ")") == len(t) - 1:
        t = t[1:-1].strip()
    alts = _split_top(t, "|")
    nullable = any(a in ("null", "undefined") for a in alts)
    alts = [a for a in alts if a not in ("null", "undefined")]
    if not alts:  # the type is exactly `null`
        return ("null", ("never",))
    if len(alts) > 1:
        specs = [parse_type(a) for a in alts]
        inner = ("lit", {s for sp in specs for s in sp[1]}) if all(sp[0] == "lit" for sp in specs) else ("union", specs)
    else:
        inner = _parse_single(alts[0])
    return ("null", inner) if nullable else inner


def _parse_single(t: str):
    if re.fullmatch(r"'[^']*'|\"[^\"]*\"", t):
        return ("lit", {t[1:-1]})
    if t in PRIMITIVES:
        return ("prim", t)
    if t in ("true", "false"):
        return ("prim", "boolean")
    if t.startswith("{") and t.endswith("}"):
        return ("obj", parse_body(t[1:-1]))
    if t.endswith("[]"):
        return ("array", parse_type(t[:-2]))
    m = re.fullmatch(r"Array<(.*)>", t, flags=re.S)
    if m:
        return ("array", parse_type(m.group(1)))
    m = re.fullmatch(r"Record<(.*)>", t, flags=re.S)
    if m:
        key, value = _split_top(m.group(1), ",")
        return ("record", parse_type(key), parse_type(value))
    m = re.fullmatch(r"Partial<(.*)>", t, flags=re.S)
    if m:
        return ("partial", parse_type(m.group(1)))
    m = re.fullmatch(r"([A-Za-z_]\w*)(<.*>)?", t, flags=re.S)
    if m:
        args = [parse_type(a) for a in _split_top(m.group(2)[1:-1], ",")] if m.group(2) else []
        return ("ref", m.group(1), args)
    return ("unknown", t)


def parse_body(body: str) -> Obj:
    obj = Obj()
    for member in _split_top(body, ";,\n"):
        m = re.match(r"([A-Za-z_]\w*)(\?)?\s*:\s*(.*)$", member, flags=re.S)
        if m:
            obj.fields[m.group(1)] = (bool(m.group(2)), parse_type(m.group(3)))
    return obj


def parse_interfaces(src: str) -> Types:
    src = _strip_comments(src)
    interfaces, aliases = {}, {}
    for m in re.finditer(r"export interface (\w+)(?:<([\w\s,]+)>)?\s*(?:extends ([^{]+))?\{", src):
        end = _matching(src, m.end() - 1, "{", "}")
        obj = parse_body(src[m.end() : end])
        if m.group(2):
            obj.params = [p.strip() for p in m.group(2).split(",")]
        if m.group(3):
            obj.extends = [parse_type(x) for x in _split_top(m.group(3), ",")]
        interfaces[m.group(1)] = obj
    for m in re.finditer(r"export type (\w+)\s*=\s*", src):
        end = _top_level_semicolon(src, m.end())
        aliases[m.group(1)] = parse_type(src[m.end() : end].strip().lstrip("|"))
    return Types(interfaces, aliases)


def _substitute(spec, bindings):
    kind = spec[0]
    if kind == "ref" and spec[1] in bindings and not spec[2]:
        return bindings[spec[1]]
    if kind in ("null", "array", "partial"):
        return (kind, _substitute(spec[1], bindings))
    if kind == "record":
        return (kind, _substitute(spec[1], bindings), _substitute(spec[2], bindings))
    if kind == "union":
        return (kind, [_substitute(s, bindings) for s in spec[1]])
    if kind == "obj":
        return ("obj", Obj(fields={k: (o, _substitute(s, bindings)) for k, (o, s) in spec[1].fields.items()}))
    if kind == "ref":
        return ("ref", spec[1], [_substitute(a, bindings) for a in spec[2]])
    return spec


def resolve(types: Types, name: str, args=()) -> Obj:
    base = types.interfaces[name]
    bindings = dict(zip(base.params, args, strict=False))
    merged = Obj(fields={})
    for ext in base.extends:
        if ext[0] == "ref" and ext[1] in types.interfaces:
            merged.fields.update(resolve(types, ext[1], [_substitute(a, bindings) for a in ext[2]]).fields)
    for k, (optional, spec) in base.fields.items():
        merged.fields[k] = (optional, _substitute(spec, bindings))
    return merged


def _describe(value) -> str:
    return "null" if value is None else type(value).__name__


def check(value, spec, types: Types, path="$", extras=None) -> list[str]:
    """Errors for missing required keys, undeclared keys, wrong value types, values outside a literal union
    and nulls where the type does not allow null.

    `extras` maps an interface name to keys the backend adds on purpose (documented, additive)."""
    extras = extras or {}
    kind = spec[0]
    if kind == "null":
        return [] if value is None else check(value, spec[1], types, path, extras)
    if value is None:
        return [f"{path}: null where the type does not allow null"]
    if kind == "prim":
        ok = {
            "string": isinstance(value, str),
            "number": isinstance(value, int | float) and not isinstance(value, bool),
            "boolean": isinstance(value, bool),
        }[spec[1]]
        return [] if ok else [f"{path}: expected {spec[1]}, got {_describe(value)}"]
    if kind == "lit":
        return [] if value in spec[1] else [f"{path}: {value!r} is not one of {sorted(spec[1])}"]
    if kind == "union":
        for alt in spec[1]:
            if not check(value, alt, types, path, extras):
                return []
        return [f"{path}: {value!r} matches no alternative of the union"]
    if kind == "array":
        if not isinstance(value, list):
            return [f"{path}: expected an array, got {_describe(value)}"]
        return [e for i, v in enumerate(value) for e in check(v, spec[1], types, f"{path}[{i}]", extras)]
    if kind in ("record", "partial"):
        inner = spec if kind == "record" else spec[1]
        if inner[0] == "ref":
            inner = types.aliases.get(inner[1], inner)
        if inner[0] != "record":
            return [f"{path}: cannot check Partial of {inner[0]}"]
        if not isinstance(value, dict):
            return [f"{path}: expected an object, got {_describe(value)}"]
        errors = []
        for k, v in value.items():
            errors.extend(check(k, inner[1], types, f"{path}.<key {k}>", extras))
            errors.extend(check(v, inner[2], types, f"{path}.{k}", extras))
        return errors
    if kind == "never":
        return [f"{path}: expected null, got {_describe(value)}"]
    if kind == "unknown":
        return [f"{path}: the checker cannot model the type {spec[1]!r}"]
    allowed = set()
    if kind == "ref":
        name = spec[1]
        if name in types.aliases:
            return check(value, types.aliases[name], types, path, extras)
        if name not in types.interfaces:
            return [f"{path}: unknown type {name}"]
        obj = resolve(types, name, spec[2])
        allowed = set(extras.get(name, ()))
    else:
        obj = spec[1]
    if not isinstance(value, dict):
        return [f"{path}: expected an object, got {_describe(value)}"]
    errors = []
    for name, (optional, sub) in obj.fields.items():
        if name not in value:
            if not optional:
                errors.append(f"{path}.{name}: missing")
            continue
        errors.extend(check(value[name], sub, types, f"{path}.{name}", extras))
    for name in value:
        if name not in obj.fields and name not in allowed:
            errors.append(f"{path}.{name}: not in the interface")
    return errors
