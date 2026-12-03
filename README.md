# HEIC to JPG — Browser-Only Converter

**[Live demo →](https://toolshelfai.com/heic-to-jpg/)**

Convert HEIC and HEIF photos to JPG **locally in the browser**. Photos are never
uploaded, there is no account or file limit, and the converter supports batch
conversion, quality control, before/after comparison, EXIF/GPS metadata removal,
and ZIP download.

![HEIC to JPG converter home screen](docs/screenshot-home.png)

## Why this converter is different

- **Browser-local conversion.** The HEIC decoder runs as WebAssembly in a
  Web Worker inside the page. The original photo is never posted to an API.
- **No upload path.** Photo bytes never become a request body. The page's
  Content Security Policy sets `connect-src 'none'` and allows Blob workers
  only for the local decoder. On the first conversion, the browser loads the
  bundled `vendor/heic-to.csp.min.js` module from the same origin; no image data
  is sent with that request.
- **Batch + ZIP.** Drop several HEIC/HEIF files, review each result, then
  download files individually or as one ZIP.
- **Quality control.** Choose a JPG quality from 60% to 100%; 85% is the
  default balance between size and detail.
- **Metadata removal.** The decoded pixels are drawn to a fresh canvas and
  re-encoded. EXIF, GPS, camera serial, orientation, and original timestamps
  are not copied into the new JPG.
- **Before/after comparison.** Inspect the decoded preview and final JPG with
  a draggable split view before downloading.
- **No backend code in this repository.** This is a static front end only: no
  server, API, database, authentication, analytics, or secret configuration.

The hosted site also exposes HEIC to PNG and HEIC to WebP variants from the same
local conversion engine. This repository focuses on the JPG implementation.

![Batch conversion, comparison, and ZIP download](docs/screenshot-converted.png)

## How it works

1. You select or drop one or more `.heic` / `.heif` files.
2. The browser reads each file with the File API.
3. `heic-to` decodes the HEIC container in a Web Worker using WebAssembly.
4. The decoded image is painted onto a new canvas. Creating a new canvas drops
   the source file's metadata instead of copying its EXIF block.
5. The canvas is encoded as JPEG at the selected quality.
6. Downloads use Blob URLs. ZIP packaging uses `fflate` locally.

The original files are never modified.

## Run locally

The page loads JavaScript modules and creates a Blob worker, so use an HTTP
server rather than opening `index.html` with `file://`.

```bash
git clone https://github.com/dv-susan/heic-to-jpg-browser.git
cd heic-to-jpg-browser
python3 -m http.server 4173
```

Open <http://127.0.0.1:4173/>.

Any static file server works. No build step or dependencies need to be installed.

## Browser support and limits

- Current Chrome, Edge, Firefox, and Safari with WebAssembly support.
- HEIC and HEIF still images up to 200 MB per file.
- Up to 120 million decoded pixels per image.
- Files are processed one at a time to reduce peak memory use on phones and
  laptops.
- A Live Photo is converted as its still image; the motion component is not
  preserved.
- HDR input is converted to a standard 8-bit JPG. Burst sequences and unusual
  or damaged HEIF variants may not decode.

## Project structure

```text
.
├── index.html                 # Static demo page
├── app.js                     # UI, queue, canvas encoding, comparison, downloads
├── base.css                   # Page shell and shared styles
├── converter.css              # Converter UI styles
├── favicon.svg
├── vendor/
│   ├── heic-to.csp.min.js     # HEIC/HEIF decoder (LGPL-3.0)
│   ├── heic-to.LICENSE
│   ├── fflate.js              # ZIP encoder (MIT)
│   └── fflate.LICENSE
├── docs/
│   ├── screenshot-home.png
│   └── screenshot-converted.png
├── LICENSE                    # MIT for the original application code
└── THIRD_PARTY_NOTICES.md
```

## Privacy notes

- The converter is designed so a photo cannot be uploaded: the application
  contains no fetch, XHR, WebSocket, or analytics call that carries image data.
  The first conversion dynamically imports the same-origin, bundled decoder
  module; the photo remains in browser memory.
- The CSP permits local scripts, local styles, Blob images, and the Blob worker
  required by the decoder. It does not permit remote image, script, font, or
  connection sources.
- Downloaded files are created in memory and revoked after the download starts.
- If you deploy this code, serve it over HTTPS and keep the supplied CSP. A
  production host should also send equivalent security headers at the HTTP
  layer.

## Third-party licenses

The original application code in this repository is MIT licensed. The vendored
runtime components keep their own licenses:

| Component | Version | License | Source |
| --- | --- | --- | --- |
| `heic-to` | 1.6.7 | LGPL-3.0 | <https://github.com/hoppergee/heic-to/tree/v1.6.7> |
| `fflate` | bundled | MIT | <https://github.com/101arrowz/fflate> |

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and the license files in
`vendor/` for details.

## Feedback

Join the public [compatibility feedback thread](https://github.com/dv-susan/heic-to-jpg-browser/discussions/1),
or open an issue for a reproducible bug.

Please open an issue with:

- browser and version,
- operating system,
- whether the file opens on the device that created it,
- the exact on-page error message.

Do not attach a private photo to a public issue. A synthetic or damaged test
file is enough to reproduce most decoder failures.
