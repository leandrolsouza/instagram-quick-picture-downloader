# Instagram Quick Picture Downloader

A Tampermonkey/Greasemonkey userscript that adds download buttons to Instagram posts, allowing you to quickly download images from posts and carousels.

## Features

- 🖼️ **Download visible images** with a single click
- 📸 **Download entire carousels** automatically (all images in sequence)
- ⌨️ **Keyboard shortcuts** for quick downloads
- 🎯 **Native Instagram UI integration** - buttons appear next to Like/Comment/Share
- 🚫 **Images only** - videos are ignored
- 🌍 **Multi-language support** (English, Portuguese, Spanish)
- ✨ **Auto-detects image format** (JPG, PNG, WEBP)
- ⏸️ **Cancel downloads** anytime with ESC key

## Installation

1. Install a userscript manager:
   - [Tampermonkey](https://www.tampermonkey.net/) (Chrome, Firefox, Edge, Safari, Opera)
   - [Greasemonkey](https://www.greasespot.net/) (Firefox)
   - [Violentmonkey](https://violentmonkey.github.io/) (Chrome, Firefox, Edge)

2. Click here to install: [instagram-downloader.user.js](https://raw.githubusercontent.com/leandrolsouza/instagram-quick-picture-downloader/main/instagram-downloader.user.js)

3. Your userscript manager will prompt you to install - click "Install"

## Usage

**Important:** The download buttons only appear when you open a post in modal view (click on a post to open it in full screen).

### Button Interface

Two download buttons appear next to the Like/Comment/Share buttons:

- **📥 Single download button** - Downloads the currently visible image
- **📥📥 Multiple download button** - Downloads all images in a carousel from current position to the end

### Keyboard Shortcuts

- **`D`** - Download the currently visible image
- **`Shift + D`** - Download all images in the carousel
- **`ESC`** - Cancel bulk download in progress

## How It Works

- Detects Instagram posts opened in modal view
- Adds download buttons that blend with Instagram's native UI
- For carousels, navigates through slides from current position and downloads each image
- Files are named with post ID, sequence number, and timestamp
- Supports both GM_download API and fallback blob download

**Note:** To download all images in a carousel from the beginning, manually navigate to the first image before clicking the download all button.

## File Naming

Downloaded files follow this pattern:
```
instagram-{post-id}-{prefix}-{timestamp}.{ext}
```

Examples:
- `instagram-C8xYzAbPqRs-visible-2024-01-15T10-30-45-123Z.jpg`
- `instagram-C8xYzAbPqRs-01-image-2024-01-15T10-30-50-456Z.png`

## Configuration

You can adjust these constants in the script:

```javascript
const MAX_CAROUSEL_ITEMS = 50;      // Maximum slides to download
const SLIDE_CHANGE_TIMEOUT = 4500;  // Wait time for slide change (ms)
const DOWNLOAD_DELAY = 150;         // Delay between downloads (ms)
const NAVIGATION_DELAY = 200;       // Delay after navigation (ms)
```

## Compatibility

- ✅ Instagram Web (www.instagram.com)
- ✅ Modal/lightbox view (post opened in full screen)
- ✅ Single images and carousels
- ❌ Feed posts (not supported - open post in modal to download)

## Limitations

- Only works in modal view (click on a post to open it)
- Videos are not supported (by design)
- Maximum 50 images per carousel
- Carousel downloads start from current image position
- Requires JavaScript enabled
- May break if Instagram changes their UI structure

## Privacy & Security

- No data is collected or sent to external servers
- All processing happens locally in your browser
- Only downloads images you can already view on Instagram
- Open source - review the code yourself

## Troubleshooting

**Buttons not appearing?**
- Make sure you opened the post in modal view (click on the post)
- Buttons don't appear in the feed - only in modal view
- Refresh the page
- Check if Tampermonkey is enabled
- Verify the script is active for instagram.com

**Downloads not working?**
- Check browser download permissions
- Ensure pop-ups are not blocked
- Try the keyboard shortcut instead

**Carousel download stops early?**
- Instagram may have rate limiting
- Try increasing SLIDE_CHANGE_TIMEOUT
- Some carousels may have fewer images than expected

**Not downloading from the first image?**
- The script downloads from the current position to the end
- Manually navigate to the first image before clicking download all

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## License

MIT License - see [LICENSE](LICENSE) file for details

## Author

**Leandro Luiz de Souza**
- GitHub: [@leandrolsouza](https://github.com/leandrolsouza)
- LinkedIn: [leandrolsouza](https://www.linkedin.com/in/leandrolsouza/)

## Changelog

### v1.7.0
- Changed to work only in modal view for better reliability
- Removed feed support to avoid navigation issues
- Improved carousel download stability

### v1.6.0
- Added automatic image format detection (JPG, PNG, WEBP)
- Added ESC key to cancel bulk downloads
- Improved performance with debounced MutationObserver
- Better error logging
- Added ARIA labels for accessibility
- Refactored code for better maintainability

### v1.5.3
- Initial public release
- Download buttons in action bar
- Keyboard shortcuts
- Carousel support

## Disclaimer

This script is for personal use only. Please respect Instagram's Terms of Service and copyright laws. Only download content you have permission to download.
