"""Tests for main CLI entrypoint and fetch_page module."""

from unittest.mock import MagicMock, patch

from richtextbrowser.__main__ import main
from richtextbrowser.extractor import extract_from_url, fetch_page


def test_fetch_page_success():
    with patch("richtextbrowser.extractor.requests.get") as mock_get:
        mock_response = MagicMock()
        mock_response.text = "<html><title>Test</title></html>"
        mock_get.return_value = mock_response

        html = fetch_page("https://example.com")
        assert html == "<html><title>Test</title></html>"
        mock_get.assert_called_once_with(
            "https://example.com", timeout=10, headers={"User-Agent": "RichTextBrowser/0.1.0"}
        )


def test_extract_from_url():
    with patch("richtextbrowser.extractor.fetch_page") as mock_fetch:
        mock_html = "<html><head><title>Test Title</title></head><body><p>Hello</p></body></html>"
        mock_fetch.return_value = mock_html
        content = extract_from_url("https://example.com")
        assert content.title == "Test Title"
        assert "Hello" in content.text


def test_main_cli_no_args(capsys):
    with patch("sys.argv", ["richtextbrowser"]):
        code = main()
        assert code == 1
        captured = capsys.readouterr()
        assert "Usage: python -m richtextbrowser <url>" in captured.out


def test_main_cli_success(capsys):
    sample_content = MagicMock()
    sample_content.url = "https://example.com"
    sample_content.title = "Example"
    sample_content.text = "Body text"
    sample_content.links = []
    sample_content.images = []
    sample_content.videos = []

    with patch("sys.argv", ["richtextbrowser", "https://example.com"]):
        with patch("richtextbrowser.__main__.extract_from_url", return_value=sample_content):
            code = main()
            assert code == 0
            captured = capsys.readouterr()
            assert '"url": "https://example.com"' in captured.out


def test_main_cli_error(capsys):
    with patch("sys.argv", ["richtextbrowser", "https://example.com"]):
        with patch(
            "richtextbrowser.__main__.extract_from_url", side_effect=Exception("Network error")
        ):
            code = main()
            assert code == 1
            captured = capsys.readouterr()
            assert "Error: Network error" in captured.err
