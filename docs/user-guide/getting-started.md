---
sidebar_position: 1
---

# Getting Started

## Installation

1. Download [Lichtblick](https://github.com/Lichtblick-Suite/lichtblick/releases)
2. Download the `.foxe` extension file from [releases](https://github.com/Lichtblick-Suite/asam-osi-converter/releases)
3. Drag the `.foxe` file into the Lichtblick window to install

For general information about Lichtblick extensions, see the [Lichtblick Extensions documentation](https://lichtblick-suite.github.io/docs/docs/extensions/introduction).

## Opening OSI data

Open a file or stream that follows the ASAM OSI standard. The extension reads OSI messages from [MCAP trace files](https://opensimulationinterface.github.io/osi-antora-generator/asamosi/latest/interface/architecture/trace_file_formats.html) — the multi-channel trace format specified since OSI v3.8.0-rc1. You can create compliant MCAP traces using the [ASAM OSI Utilities](https://github.com/Lichtblick-Suite/asam-osi-utilities/tree/main/cpp/examples).

## Development

For the general Lichtblick extension development workflow, see the [Local Development guide](https://lichtblick-suite.github.io/docs/docs/extensions/local-development). This extension uses `yarn` instead of `npm`:

```bash
yarn install          # Install dependencies
yarn local-install    # Build and install into local Lichtblick
yarn test             # Run tests
yarn lint             # Lint with auto-fix
```
