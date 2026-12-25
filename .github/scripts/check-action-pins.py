#!/usr/bin/env python3
"""Fail on a GitHub Actions `uses:` that is not pinned to a commit (Hangar Upkeep spec, GATE-4).

A tag can be moved by whoever controls the action's repository; a commit cannot.
Allowed: `owner/repo[/path]@<40 hex>`, local `./` paths, `docker://image@sha256:<64 hex>`, and the
repositories of this repository's owner, read from GITHUB_REPOSITORY_OWNER (Actions sets it; unset,
as on a laptop, nothing is exempt). Looks at .github/workflows and every action.yml / action.yaml.

Usage: check-action-pins.py [repository root]    check (default root: .)
       check-action-pins.py --self-test          test the checker itself

Standard library only, so it can be copied unchanged into another repository of this owner.
It reads lines rather than parsing YAML: a `uses:` it cannot read fails.
"""
import os
import re
import sys
import tempfile

SKIP_DIRS = {".git", ".worktrees", "node_modules"}

USES = re.compile(r"""(?:^\s*(?:-\s+)*|[{,]\s*)(["']?)uses\1\s*:\s*(?:"([^"]*)"|'([^']*)'|([^\s,}]*))""")
BLOCK_SCALAR = re.compile(r"(?::|^\s*-)\s+[|>][-+0-9]*$")
# A whole quoted string: `\\` escapes inside double quotes, `''` is a quote inside single ones.
QUOTED = {'"': re.compile(r'"(?:\\.|[^"\\])*"'), "'": re.compile(r"'(?:''|[^'])*'")}
PINNED = re.compile(r"[\w.-]+/[\w.-]+(/[^@\s]+)?@[0-9a-f]{40}")
PINNED_DOCKER = re.compile(r"docker://[^@\s]+@sha256:[0-9a-f]{64}")


def allowed(ref, owner):
    if ref.startswith("docker://"):
        return bool(PINNED_DOCKER.fullmatch(ref))
    if ref.startswith("./") or (owner and ref.lower().startswith(owner.lower() + "/")):
        return True
    return bool(PINNED.fullmatch(ref))


def read_line(line):
    """Return the line without its comment, and the spans of its quoted strings."""
    quotes, i = [], 0
    while i < len(line):
        char = line[i]
        before = line[i - 1] if i else " "
        if char in "\"'" and before in " \t[{,:":
            closing = QUOTED[char].match(line, i)
            if closing:  # a quote left open is read as ordinary text
                quotes.append((i, closing.end()))
                i = closing.end()
                continue
        elif char == "#" and before in " \t":
            return line[:i].rstrip(), quotes
        i += 1
    return line.rstrip(), quotes


def unpinned(text, owner):
    """Yield (line number, reference) for every `uses:` that is not allowed."""
    block = None  # column of the key that opened a block scalar (`run: |`), whose lines are not YAML
    for number, raw in enumerate(text.splitlines(), 1):
        if block is not None:
            if not raw.strip() or len(raw) - len(raw.lstrip(" ")) > block:
                continue
            block = None
        line, quotes = read_line(raw)
        for match in USES.finditer(line):
            if any(start <= match.start() < end for start, end in quotes):
                continue  # text in a string, not a key
            ref = next((g for g in match.groups()[1:] if g is not None), "")
            if not allowed(ref, owner):
                yield number, ref
        if BLOCK_SCALAR.search(line):
            block = len(re.match(r"\s*(?:-\s+)*", line).group())


def files_to_check(root):
    workflows = os.path.join(".github", "workflows")
    for directory, subdirs, names in os.walk(root):
        subdirs[:] = sorted(d for d in subdirs if d not in SKIP_DIRS)
        relative = os.path.relpath(directory, root)
        for name in sorted(names):
            if name in ("action.yml", "action.yaml") or (relative == workflows and name.endswith((".yml", ".yaml"))):
                yield os.path.normpath(os.path.join(relative, name))


def check(root, owner):
    paths = list(files_to_check(root))
    if not paths:
        print(f"No workflow or action files under {root}: nothing was checked.")
        return 1
    failures = 0
    for path in paths:
        with open(os.path.join(root, path), encoding="utf-8") as handle:
            for number, ref in unpinned(handle.read(), owner):
                failures += 1
                print(f"{path}:{number}: not pinned to a commit: {ref or '(no reference on this line)'}")
    if failures:
        print("\nPin each to a full commit SHA (a docker:// image to a digest), with the version as a comment:")
        print("  uses: owner/action@<40 hex> # v1.2.3")
        print("  gh api repos/<owner>/<repo>/commits/<tag> --jq .sha")
        return 1
    print(f"Every action reference in {len(paths)} files is pinned.")
    return 0


SHA = "0123456789abcdef0123456789abcdef01234567"
DIGEST = "sha256:" + "a" * 64

PASSING = f"""
jobs:
  a:
    uses: Some-Owner/shared/.github/workflows/x.yml@main
  b:
    steps:
      - uses: actions/checkout@{SHA} # v1.2.3
      - uses: "github/codeql-action/init@{SHA}"
      - {{ name: flow, uses: actions/checkout@{SHA} }}
      - uses: ./.github/actions/local
      - uses: docker://alpine@{DIGEST}
      # - uses: actions/checkout@v1
      - name: script text is not a step
        run: |
          echo "these are lines of a script"
          uses: actions/checkout@v1
      - run: 'echo "example, uses: not-an-action"'
      - run: "echo 'it''s, uses: not-an-action'"
"""

FAILING = [
    "- uses: actions/checkout@v4",
    "- uses: actions/checkout@main",
    "- uses: actions/checkout",
    f"- uses: actions/checkout@{SHA[:7]}",
    "- uses: 'azure/setup-helm@v4.3.0' # quoted",
    "- { name: flow, uses: actions/checkout@v4 }",
    '- "uses": actions/checkout@v4',
    "- uses: docker://alpine:3.20",
    f"- uses: someone/some-owner@v1 # {SHA}",
    "- uses: some-owner-else/repo@v1",
    '- { name: "say \\" #", uses: actions/checkout@v4 }',
    "- { name: 'it''s #', uses: actions/checkout@v4 }",
    "- uses:",
    "uses: other/repo/.github/workflows/x.yml@v1",
]


def self_test():
    problems = [f"passing fixture rejected: {found}" for found in unpinned(PASSING, "some-owner")]
    for line in FAILING:
        # After a block scalar, so a skip that runs too far would show.
        fixture = f"steps:\n  - run: |\n      true\n  {line}\n"
        if [number for number, _ in unpinned(fixture, "some-owner")] != [4]:
            problems.append(f"failing fixture not caught on line 4: {line}")
    if not list(unpinned("uses: some-owner/shared@main", "")):
        problems.append("with no owner given, something was exempt")
    with tempfile.TemporaryDirectory() as root:
        action = os.path.join(root, "tools", "composite")
        os.makedirs(action)
        with open(os.path.join(action, "action.yml"), "w", encoding="utf-8") as handle:
            handle.write("runs:\n  using: composite\n  steps:\n    - uses: actions/cache@v4\n")
        print("self-test: the next report is expected")
        if list(files_to_check(root)) != [os.path.join("tools", "composite", "action.yml")] or check(root, "") != 1:
            problems.append("composite action not checked")
    for problem in problems:
        print(problem)
    print("self-test FAILED" if problems else "self-test passed")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(self_test() if sys.argv[1:] == ["--self-test"] else check(sys.argv[1] if sys.argv[1:] else ".", os.environ.get("GITHUB_REPOSITORY_OWNER", "")))
