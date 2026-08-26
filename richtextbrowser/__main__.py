"""CLI entry point for RichTextBrowser."""

import json
import sys

from .extractor import extract_from_url


def main() -> int:
    if len(sys.argv) < 2:
        print("Usage: python -m richtextbrowser <url>")
        return 1

    url = sys.argv[1]
    print(f"Extracting content from: {url}")

    try:
        content = extract_from_url(url)
    except Exception as e:
        print(f"Error: {e}", file=sys.stderr)
        return 1

    result = {
        "url": content.url,
        "title": content.title,
        "text_length": len(content.text),
        "text_preview": content.text[:500],
        "links_count": len(content.links),
        "links": content.links[:10],
        "images_count": len(content.images),
        "images": content.images[:10],
        "videos_count": len(content.videos),
        "videos": content.videos[:10],
    }

    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
