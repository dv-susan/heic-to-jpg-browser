# Third-party notices

This repository contains two third-party runtime files in `vendor/`. They are
distributed unmodified. The MIT license in the repository root applies only to
the original application code in this repository, not to these components.

## heic-to 1.6.7

- File: `vendor/heic-to.csp.min.js`
- License: LGPL-3.0
- Upstream source: https://github.com/hoppergee/heic-to/tree/v1.6.7
- npm package: https://www.npmjs.com/package/heic-to/v/1.6.7
- Source archive: https://registry.npmjs.org/heic-to/-/heic-to-1.6.7.tgz
- License text: `vendor/heic-to.LICENSE`

`heic-to` is the browser HEIC decoder used by this project. It is loaded as a
separate JavaScript module and is not merged into the application code. The
exact upstream tag and npm tarball are linked above so the corresponding source
for the distributed build remains available.

## fflate

- File: `vendor/fflate.js`
- License: MIT
- Upstream source: https://github.com/101arrowz/fflate
- License text: `vendor/fflate.LICENSE`

`fflate` creates the optional ZIP download entirely in the browser.
