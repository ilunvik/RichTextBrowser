"""Tests for the extractor module."""

from richtextbrowser.extractor import PageContent, extract_content

SAMPLE_HTML = """
<!DOCTYPE html>
<html>
<head><title>Test Page</title></head>
<body>
    <h1>Hello World</h1>
    <p>This is a test paragraph with some text.</p>
    <a href="https://example.com">Example Link</a>
    <a href="/relative/path">Relative Link</a>
    <img src="https://example.com/image.png" alt="Test Image" />
    <img src="/local/image.jpg" alt="Local Image" />
    <video src="/video.mp4"></video>
    <iframe src="https://www.youtube.com/embed/test"></iframe>
    <script>console.log("ignored");</script>
    <style>body { color: red; }</style>
</body>
</html>
"""


def test_extract_title():
    content = extract_content(SAMPLE_HTML, "https://example.com")
    assert content.title == "Test Page"


def test_extract_text():
    content = extract_content(SAMPLE_HTML, "https://example.com")
    assert "Hello World" in content.text
    assert "This is a test paragraph" in content.text
    assert "console.log" not in content.text
    assert "color: red" not in content.text


def test_extract_links():
    content = extract_content(SAMPLE_HTML, "https://example.com")
    urls = [link["url"] for link in content.links]
    assert "https://example.com" in urls
    assert "https://example.com/relative/path" in urls


def test_extract_images():
    content = extract_content(SAMPLE_HTML, "https://example.com")
    urls = [img["url"] for img in content.images]
    assert "https://example.com/image.png" in urls
    assert "https://example.com/local/image.jpg" in urls
    alts = [img["alt"] for img in content.images]
    assert "Test Image" in alts
    assert "Local Image" in alts


def test_returns_page_content():
    content = extract_content(SAMPLE_HTML, "https://example.com")
    assert isinstance(content, PageContent)
    assert content.url == "https://example.com"


def test_extract_videos():
    content = extract_content(SAMPLE_HTML, "https://example.com")
    urls = [vid["url"] for vid in content.videos]
    assert "https://example.com/video.mp4" in urls
    assert "https://www.youtube.com/embed/test" in urls


def test_empty_html():
    content = extract_content("<html><body></body></html>", "https://example.com")
    assert content.title == ""
    assert content.links == []
    assert content.images == []
    assert content.videos == []
