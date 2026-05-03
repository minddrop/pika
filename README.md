# Pika

A browser extension that automatically fills web forms based on URL rules and fuzzy field matching.

## How it works

Pika injects a content script that runs on page load. It pulls your custom auto-fill rules from Chrome sync storage and tries to match them against the current URL.

If a rule matches, it scans the page for inputs, textareas, and select elements. It uses a fuzzy matching algorithm against field IDs, names, placeholders, and attached `<label>` text to figure out which variable belongs where, and fills them in automatically.

It also includes a field scanner that can send detected inputs back to the extension popup, making it easy to create rules for whatever page you're currently on.

## Development

This project is built with [WXT](https://wxt.dev) and React.

### Setup

1. Clone the repository
2. Run `npm install` (this will also automatically generate the required extension icons from `assets/cropped_icon.jpg`)

### Commands

- `npm run dev` - Starts the dev server with hot module replacement (HMR) for Chrome.
- `npm run build` - Builds the extension for production into the `.output` folder.
- `npm run zip` - Creates a zipped version of the extension ready for web store upload.
- `npm run generate-icons` - Manually regenerate the extension icons from the source image.

### Loading the extension locally

1. Run `npm run build` or `npm run dev`
2. Open Chrome and go to `chrome://extensions/`
3. Turn on "Developer mode" in the top right
4. Click "Load unpacked" and select the generated `.output/chrome-mv3` (or `.output/chrome-mv3-dev`) folder.
