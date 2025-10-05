# remux-script

A small Node.js script to remux media files in a folder to MP4 using ffmpeg with stream copy (lossless when possible).

## Requirements

- macOS or Linux (Windows should work under Git Bash/WSL)
- Node.js 16+
- ffmpeg installed and available in PATH

On macOS (Homebrew):

```zsh
brew install ffmpeg
```

## Usage

From the project directory:

```zsh
node index.js --help
```

Typical commands:

```zsh
# Dry-run: list what would be converted
node index.js --dir "." --in-ext mkv --dry-run

# Remux mkv and mpeg files, overwrite outputs if they exist
node index.js --dir "/path/to/dir" --in-ext mkv,mpeg --overwrite

# Custom ffmpeg path
node index.js --ffmpeg "/opt/homebrew/bin/ffmpeg" --dir .
```

### Renaming rule

- By default, any leading bracketed groups like `[Anime Time]` at the start of a filename are removed.
- Example: `"[Anime Time] Dragon Ball Z - 074.mkv"` becomes output `"Dragon Ball Z - 074.mp4"`.
- Disable this behavior with `--no-strip-brackets`.

### How it works

The script scans the target directory for files matching the provided extensions and runs:

```text
ffmpeg -fflags +genpts -i <input> -c copy <output>
```

It processes files sequentially and prints a summary at the end. Use `--overwrite` to replace existing outputs or `--dry-run` to preview actions.

### Exit codes

- 0: All operations succeeded (or dry-run)
- 1: One or more files failed to remux
- 2: Setup error (e.g., ffmpeg missing, cannot create output directory)
