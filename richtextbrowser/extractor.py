"""Core extraction logic for web pages."""

from dataclasses import dataclass, field
from urllib.parse import urljoin

import requests
from bs4 import BeautifulSoup


@dataclass
class PageContent:
    """Extracted content from a web page."""

    url: str
    title: str
    text: str
    links: list[dict[str, str]] = field(default_factory=list)
    images: list[dict[str, str]] = field(default_factory=list)
    videos: list[dict[str, str]] = field(default_factory=list)


def fetch_page(url: str, timeout: int = 10) -> str:
    """Fetch HTML content from a URL."""
    response = requests.get(url, timeout=timeout, headers={"User-Agent": "RichTextBrowser/0.1.0"})
    response.raise_for_status()
    return response.text


def extract_content(html: str, base_url: str) -> PageContent:
    """Extract text, links, and images from HTML content."""
    soup = BeautifulSoup(html, "lxml")

    title = soup.title.string.strip() if soup.title and soup.title.string else ""

    for tag in soup(["script", "style", "nav", "footer", "header"]):
        tag.decompose()

    text = soup.get_text(separator="\n", strip=True)

    links = []
    for a_tag in soup.find_all("a", href=True):
        href = urljoin(base_url, a_tag["href"])
        link_text = a_tag.get_text(strip=True)
        if href.startswith(("http://", "https://")):
            links.append({"url": href, "text": link_text})

    images = []
    for img_tag in soup.find_all("img", src=True):
        src = urljoin(base_url, img_tag["src"])
        alt = img_tag.get("alt", "")
        if src.startswith(("http://", "https://")):
            images.append({"url": src, "alt": alt})

    videos = []
    seen_videos = set()
    # Find HTML5 videos and sources
    for vid_tag in soup.find_all(["video", "source"]):
        src = vid_tag.get("src") or vid_tag.get("data-video-src")
        if src:
            full_src = urljoin(base_url, src)
            if full_src.startswith(("http://", "https://")) and full_src not in seen_videos:
                seen_videos.add(full_src)
                videos.append({"url": full_src, "type": vid_tag.name})

    # Find video iframes (YouTube, Vimeo, Dailymotion, etc.)
    video_domains = ["youtube.com", "youtu.be", "vimeo.com", "dailymotion.com"]
    for iframe in soup.find_all("iframe", src=True):
        src = iframe["src"]
        full_src = urljoin(base_url, src)
        if any(domain in full_src.lower() for domain in video_domains):
            if full_src not in seen_videos:
                seen_videos.add(full_src)
                videos.append({"url": full_src, "type": "iframe"})

    return PageContent(
        url=base_url,
        title=title,
        text=text,
        links=links,
        images=images,
        videos=videos,
    )


def extract_from_url(url: str, timeout: int = 10) -> PageContent:
    """Fetch a URL and extract its content."""
    html = fetch_page(url, timeout=timeout)
    return extract_content(html, url)
