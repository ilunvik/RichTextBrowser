## Cursor Cloud specific instructions

### Project Overview

RichTextBrowser is a Python web extraction tool that extracts text, links, and images from web pages using `requests` and `beautifulsoup4` with `lxml` parser.

### Running the Application

```bash
python3 -m richtextbrowser <url>
```

### Development Commands

- **Lint**: `ruff check .`
- **Format check**: `ruff format --check .`
- **Auto-fix lint/format**: `ruff check --fix . && ruff format .`
- **Tests**: `pytest -v`
- **Tests with coverage**: `pytest --cov=richtextbrowser`

### Notes

- Python tools (`pytest`, `ruff`) are installed to `~/.local/bin`; ensure `PATH` includes this directory.
- The project is installed in editable mode (`pip install -e ".[dev]"`), so code changes are picked up immediately without reinstall.
- No external services (databases, caches, etc.) are required.
