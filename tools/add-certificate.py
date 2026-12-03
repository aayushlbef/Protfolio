#!/usr/bin/env python3
"""Interactive helper to register new certificate images across the portfolio."""

from __future__ import annotations

import argparse
import html
import json
import re
import sys
from datetime import datetime
from pathlib import Path

IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".gif"}

ROOT = Path(__file__).resolve().parent.parent
CERT_DIR = ROOT / "public" / "images" / "certificates"
INDEX_HTML = ROOT / "index.html"
VIEWER_HTML = ROOT / "public" / "3d-paper-certificate.html"
DATA_JS = ROOT / "portfolio-data.js"

CERTS_SCRIPT_RE = re.compile(
    r"(<script>window\.__CERTS__\s*=\s*)(\[.*?\])(\s*;</script>)",
    re.DOTALL,
)
GALLERY_BLOCK_RE = re.compile(
    r'(<div class="cert-gallery">\s*)(.*?)(\s*</div>\s*</div>\s*</section>)',
    re.DOTALL,
)
DATA_CERTS_RE = re.compile(
    r"(certificates:\s*\[\s*)(.*?)(\s*\],)",
    re.DOTALL,
)


def read_text_preserve_eol(path: Path) -> tuple[str, str]:
    """Read UTF-8 text and detect the dominant line ending."""
    raw = path.read_bytes().decode("utf-8")
    eol = "\r\n" if "\r\n" in raw else "\n"
    return raw, eol


def write_text_with_eol(path: Path, content: str, eol: str) -> None:
    """Write UTF-8 text using the specified line ending."""
    normalized = content.replace("\r\n", "\n").replace("\n", eol)
    path.write_bytes(normalized.encode("utf-8"))


def load_viewer_certs(viewer_text: str) -> list[dict]:
    """Extract the window.__CERTS__ JSON array from 3d-paper-certificate.html."""
    match = CERTS_SCRIPT_RE.search(viewer_text)
    if not match:
        raise RuntimeError(
            f"Could not find `window.__CERTS__ = [...]` in {VIEWER_HTML}"
        )
    return json.loads(match.group(2))


def rel_cert_path(path: Path) -> str:
    """Return the POSIX path of a certificate image relative to CERT_DIR."""
    return path.relative_to(CERT_DIR).as_posix()


def find_unregistered_images(registered_srcs: set[str]) -> list[Path]:
    """Return certificate images (including subfolders) not yet registered, newest first."""
    if not CERT_DIR.is_dir():
        raise RuntimeError(f"Certificate folder not found: {CERT_DIR}")

    candidates = [
        p
        for p in CERT_DIR.rglob("*")
        if p.is_file() and p.suffix.lower() in IMAGE_EXTENSIONS
    ]
    unregistered = [
        p
        for p in candidates
        if f"/images/certificates/{rel_cert_path(p)}" not in registered_srcs
        and f"./images/certificates/{rel_cert_path(p)}" not in registered_srcs
    ]
    unregistered.sort(key=lambda p: p.stat().st_mtime, reverse=True)
    return unregistered


def prompt_with_default(label: str, default: str = "", required: bool = True) -> str:
    """Prompt the user, optionally falling back to a default value."""
    suffix = f" [{default}]" if default else ""
    while True:
        value = input(f"{label}{suffix}: ").strip()
        if value:
            return value
        if default:
            return default
        if not required:
            return ""
        print("  Please enter a value.")


def select_images(images: list[Path]) -> list[Path]:
    """Let the user choose one or more unregistered certificate images."""
    print("\nUnregistered certificate images found (newest first):")
    for idx, path in enumerate(images, start=1):
        print(f"  [{idx}] {rel_cert_path(path)}")

    if len(images) == 1:
        choice = input("\nSelect image number, 'all', or Enter for [1]: ").strip()
        if not choice or choice == "1" or choice.lower() == "all":
            return [images[0]]
    else:
        choice = input(
            "\nSelect image number(s) (e.g. 1 or 1,2) or 'all' [1]: "
        ).strip()
        if not choice:
            return [images[0]]

    if choice.lower() == "all":
        return images

    selected: list[Path] = []
    for part in choice.split(","):
        part = part.strip()
        if not part.isdigit():
            raise ValueError(f"Invalid selection: {part!r}")
        num = int(part)
        if not 1 <= num <= len(images):
            raise ValueError(f"Selection out of range: {num}")
        if images[num - 1] not in selected:
            selected.append(images[num - 1])
    return selected


def build_card_html(index: int, filename: str, title: str, issuer: str, date: str) -> str:
    """Build a .cert-card block matching index.html formatting."""
    esc_file = html.escape(filename, quote=True)
    esc_title = html.escape(title, quote=True)
    esc_issuer = html.escape(issuer, quote=False)
    esc_date = html.escape(date, quote=False)
    return (
        f'          <div class="cert-card" data-cert-index="{index}">\n'
        f'            <div class="cert-preview">\n'
        f'              <img src="./images/certificates/{esc_file}" alt="{esc_title}" />\n'
        f"            </div>\n"
        f'            <div class="cert-info">\n'
        f"              <h4>{esc_title}</h4>\n"
        f'              <span class="cert-issuer">{esc_issuer}</span>\n'
        f'              <span class="cert-date">{esc_date}</span>\n'
        f"            </div>\n"
        f"          </div>"
    )


def build_data_js_entry(filename: str, title: str, issuer: str, date: str) -> str:
    """Build a certificate object literal for portfolio-data.js."""
    def js_str(val: str) -> str:
        return "'" + val.replace("\\", "\\\\").replace("'", "\\'") + "'"

    return (
        "    {\n"
        f"      title: {js_str(title)},\n"
        f"      issuer: {js_str(issuer)},\n"
        f"      date: {js_str(date)},\n"
        f"      image: {js_str(f'./images/certificates/{filename}')}\n"
        "    }"
    )


def update_index_html(index_text: str, new_cards: list[str]) -> str:
    """Append new .cert-card blocks inside <div class='cert-gallery'>."""
    match = GALLERY_BLOCK_RE.search(index_text)
    if not match:
        raise RuntimeError(f"Could not find `.cert-gallery` in {INDEX_HTML}")
    existing_body = match.group(2).rstrip()
    joined = "\n\n".join([existing_body, *new_cards]) if existing_body else "\n\n".join(new_cards)
    return (
        index_text[: match.start()]
        + match.group(1)
        + joined
        + match.group(3)
        + index_text[match.end() :]
    )


def update_viewer_html(viewer_text: str, certs: list[dict]) -> str:
    """Replace window.__CERTS__ JSON in 3d-paper-certificate.html."""
    match = CERTS_SCRIPT_RE.search(viewer_text)
    if not match:
        raise RuntimeError(
            f"Could not find `window.__CERTS__ = [...]` in {VIEWER_HTML}"
        )
    serialized = json.dumps(certs, indent=2, ensure_ascii=False)
    return (
        viewer_text[: match.start()]
        + match.group(1)
        + serialized
        + match.group(3)
        + viewer_text[match.end() :]
    )


def update_data_js(data_text: str, new_entries: list[str]) -> str:
    """Append new entries to certificates array in portfolio-data.js."""
    match = DATA_CERTS_RE.search(data_text)
    if not match:
        raise RuntimeError(f"Could not find `certificates: [...]` in {DATA_JS}")
    existing_body = match.group(2).rstrip()
    if existing_body and not existing_body.endswith(","):
        existing_body += ","
    joined = ",\n".join(new_entries)
    updated_body = f"{existing_body}\n{joined}" if existing_body else joined
    return (
        data_text[: match.start()]
        + match.group(1)
        + updated_body
        + match.group(3)
        + data_text[match.end() :]
    )


CARD_BLOCK_RE = re.compile(
    r'\s*<div class="cert-card" data-cert-index="(\d+)">.*?</div>\s*</div>\s*</div>',
    re.DOTALL,
)
DATA_ENTRY_RE = re.compile(r"\s*\{[^{}]*\}", re.DOTALL)


def remove_from_index_html(index_text: str, delete_indices: set[int]) -> str:
    """Remove selected .cert-card blocks and renumber remaining data-cert-index values."""
    match = GALLERY_BLOCK_RE.search(index_text)
    if not match:
        raise RuntimeError(f"Could not find `.cert-gallery` in {INDEX_HTML}")

    body = match.group(2)
    cards = [m.group(0).strip("\r\n") for m in CARD_BLOCK_RE.finditer(body)]
    kept: list[str] = []
    new_idx = 0
    for pos, card in enumerate(cards):
        idx_match = re.search(r'data-cert-index="(\d+)"', card)
        card_idx = int(idx_match.group(1)) if idx_match else pos
        if card_idx in delete_indices:
            continue
        renumbered = re.sub(
            r'data-cert-index="\d+"',
            f'data-cert-index="{new_idx}"',
            card,
            count=1,
        )
        kept.append(renumbered)
        new_idx += 1

    updated_body = "\n\n".join(kept)
    return (
        index_text[: match.start()]
        + match.group(1)
        + updated_body
        + match.group(3)
        + index_text[match.end() :]
    )


def remove_from_data_js(data_text: str, deleted_srcs: set[str]) -> str:
    """Remove entries from portfolio-data.js whose image matches any deleted src."""
    match = DATA_CERTS_RE.search(data_text)
    if not match:
        raise RuntimeError(f"Could not find `certificates: [...]` in {DATA_JS}")

    normalized_deleted = {s.lstrip(".") for s in deleted_srcs}
    entries = [m.group(0).strip("\r\n") for m in DATA_ENTRY_RE.finditer(match.group(2))]
    kept: list[str] = []
    for entry in entries:
        img_match = re.search(r"image:\s*['\"]([^'\"]+)['\"]", entry)
        img_norm = img_match.group(1).lstrip(".") if img_match else ""
        if img_norm in normalized_deleted:
            continue
        kept.append(entry)

    updated_body = ",\n".join(kept)
    return (
        data_text[: match.start()]
        + match.group(1)
        + updated_body
        + match.group(3)
        + data_text[match.end() :]
    )


def select_certs_to_delete(certs: list[dict]) -> list[int]:
    """Let the user choose one or more registered certificates to delete."""
    print("\nRegistered certificates:")
    for idx, cert in enumerate(certs):
        title = cert.get("title", "Untitled")
        issuer = cert.get("issuer", "")
        src = cert.get("src", "")
        print(f"  [{idx + 1}] {title} ({issuer}) — {src}")

    choice = input("\nEnter number(s) to delete (e.g. 1 or 2,3): ").strip()
    if not choice:
        raise ValueError("No certificate selected.")

    indices: list[int] = []
    for part in choice.split(","):
        part = part.strip()
        if not part.isdigit():
            raise ValueError(f"Invalid selection: {part!r}")
        num = int(part)
        if not 1 <= num <= len(certs):
            raise ValueError(f"Selection out of range: {num}")
        if (num - 1) not in indices:
            indices.append(num - 1)
    return indices


def run_add_flow(
    args: argparse.Namespace,
    index_text: str,
    index_eol: str,
    viewer_text: str,
    viewer_eol: str,
    data_text: str,
    data_eol: str,
    certs: list[dict],
) -> int:
    """Interactive flow to register new certificate images."""
    registered_srcs = {entry.get("src", "") for entry in certs}
    unregistered = find_unregistered_images(registered_srcs)
    if not unregistered:
        print(f"No new certificate images found in {CERT_DIR}.")
        print("Drop a .png or .jpg image there first, then re-run this script.")
        return 0

    try:
        selected = select_images(unregistered)
    except (ValueError, EOFError, KeyboardInterrupt) as exc:
        print(f"\nCancelled: {exc}")
        return 1

    current_year = str(datetime.now().year)
    next_index = len(certs)
    new_cards: list[str] = []
    new_data_entries: list[str] = []

    for img_path in selected:
        rel_path = rel_cert_path(img_path)
        print(f"\n--- Details for: {rel_path} (index {next_index}) ---")
        suggested_title = img_path.stem.replace("_", " ").replace("-", " ").strip()
        title = prompt_with_default("Certificate Title", default=suggested_title)
        issuer = prompt_with_default("Issuer (e.g. Coursera — Google, GitHub)")
        date = prompt_with_default("Year / Date", default=current_year)
        detail = prompt_with_default(
            "3D Viewer Subtitle", default=f"{issuer} · {date}"
        )

        certs.append(
            {
                "title": title,
                "issuer": issuer,
                "detail": detail,
                "src": f"/images/certificates/{rel_path}",
            }
        )
        new_cards.append(build_card_html(next_index, rel_path, title, issuer, date))
        new_data_entries.append(build_data_js_entry(rel_path, title, issuer, date))
        next_index += 1

    updated_index = update_index_html(index_text, new_cards)
    updated_viewer = update_viewer_html(viewer_text, certs)
    updated_data = update_data_js(data_text, new_data_entries)

    if args.dry_run:
        print("\n[Dry Run] Files would be updated:")
        print(f"  - {INDEX_HTML.relative_to(ROOT)}")
        print(f"  - {VIEWER_HTML.relative_to(ROOT)}")
        print(f"  - {DATA_JS.relative_to(ROOT)}")
        return 0

    write_text_with_eol(INDEX_HTML, updated_index, index_eol)
    write_text_with_eol(VIEWER_HTML, updated_viewer, viewer_eol)
    write_text_with_eol(DATA_JS, updated_data, data_eol)

    print(f"\nDone! Added {len(selected)} certificate(s) to:")
    print(f"  - {INDEX_HTML.relative_to(ROOT)}")
    print(f"  - {VIEWER_HTML.relative_to(ROOT)}")
    print(f"  - {DATA_JS.relative_to(ROOT)}")
    print("\nNext: run `npm run dev` to preview or `npm run build` to verify the build.")
    return 0


def run_delete_flow(
    args: argparse.Namespace,
    index_text: str,
    index_eol: str,
    viewer_text: str,
    viewer_eol: str,
    data_text: str,
    data_eol: str,
    certs: list[dict],
) -> int:
    """Interactive flow to delete registered certificates."""
    if not certs:
        print("No registered certificates found to delete.")
        return 0

    try:
        to_delete = select_certs_to_delete(certs)
    except (ValueError, EOFError, KeyboardInterrupt) as exc:
        print(f"\nCancelled: {exc}")
        return 1

    delete_set = set(to_delete)
    deleted_certs = [certs[i] for i in to_delete]
    deleted_srcs = {c.get("src", "") for c in deleted_certs if c.get("src")}
    remaining_certs = [c for i, c in enumerate(certs) if i not in delete_set]

    delete_files_ans = input("Delete image file(s) from disk too? [y/N]: ").strip().lower()
    delete_files = delete_files_ans in {"y", "yes"}

    updated_index = remove_from_index_html(index_text, delete_set)
    updated_viewer = update_viewer_html(viewer_text, remaining_certs)
    updated_data = remove_from_data_js(data_text, deleted_srcs)

    if args.dry_run:
        print("\n[Dry Run] Would delete:")
        for c in deleted_certs:
            print(f"  - {c.get('title')} ({c.get('src')})")
        if delete_files:
            print("  And remove matching image file(s) from disk.")
        return 0

    write_text_with_eol(INDEX_HTML, updated_index, index_eol)
    write_text_with_eol(VIEWER_HTML, updated_viewer, viewer_eol)
    write_text_with_eol(DATA_JS, updated_data, data_eol)

    if delete_files:
        for src in deleted_srcs:
            rel = src.lstrip("/")
            img_file = ROOT / "public" / rel
            if img_file.is_file():
                img_file.unlink()
                print(f"  Removed file: {img_file.relative_to(ROOT)}")

    print(f"\nDone! Deleted {len(deleted_certs)} certificate(s) and reindexed remaining cards.")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Add or delete portfolio certificates."
    )
    parser.add_argument(
        "--delete",
        action="store_true",
        help="Jump directly to deleting a registered certificate.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Preview changes without modifying any files.",
    )
    args = parser.parse_args()

    index_text, index_eol = read_text_preserve_eol(INDEX_HTML)
    viewer_text, viewer_eol = read_text_preserve_eol(VIEWER_HTML)
    data_text, data_eol = read_text_preserve_eol(DATA_JS)
    certs = load_viewer_certs(viewer_text)

    if args.delete:
        action = "2"
    else:
        print("Certificate Manager:")
        print("  [1] Add certificate(s)")
        print("  [2] Delete certificate(s)")
        action = input("Choose an action [1]: ").strip() or "1"

    if action == "2":
        return run_delete_flow(
            args, index_text, index_eol, viewer_text, viewer_eol, data_text, data_eol, certs
        )
    if action == "1":
        return run_add_flow(
            args, index_text, index_eol, viewer_text, viewer_eol, data_text, data_eol, certs
        )

    print(f"Unknown action: {action!r}")
    return 1


if __name__ == "__main__":
    sys.exit(main())
