# RichTextBrowser

A comprehensive web content extraction toolkit providing both a Python package/CLI tool and a Chrome Extension to extract and inspect text, links, images, and videos from web pages.

## Features

- **Text Extraction**: Extracts clean text content from web pages.
- **Link Extraction**: Collects and normalizes absolute URLs and anchor text.
- **Image Extraction**: Extracts image sources (`<img>`, `<picture>`, background images) and alt text.
- **Video Extraction**: Detects HTML5 video sources (`<video>`, `<source>`) and embedded video iframes (YouTube, Vimeo, Dailymotion).
- **Chrome Extension**: Injects a floating glassmorphism panel into any web page with real-time searching, badge counts, item copying, and JSON export.
- **CLI & Python API**: Programmable content extraction via Python library or terminal interface.

## Installation

### Python Package

Requires Python 3.10+:

```bash
pip install -e ".[dev]"
```

### Chrome Extension

1. Open Chrome and navigate to `chrome://extensions/`.
2. Enable **Developer mode** in the top-right corner.
3. Click **Load unpacked** and select the `rich-text-browser` folder in this repository.

## Usage

### CLI

```bash
python -m richtextbrowser https://example.com
```

### Python API

```python
from richtextbrowser import extract_from_url

content = extract_from_url("https://example.com")
print(content.title)
print(f"Links count: {len(content.links)}")
print(f"Videos count: {len(content.videos)}")
```

## Development & Testing

Run tests and linter checks:

```bash
python -m pytest --cov=richtextbrowser
python -m ruff check .
python -m ruff format --check .
```
