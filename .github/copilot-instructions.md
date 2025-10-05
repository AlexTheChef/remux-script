# Copilot Instructions for remux-script

## Project Overview

This is a JavaScript-based media remuxing script project. The main entry point is `index.js`.

## Key Development Patterns

### Script Structure

- `index.js` serves as the main executable entry point
- Keep the script focused on media remuxing functionality
- Use Node.js built-in modules where possible to minimize dependencies

### Media Processing Conventions

- Use FFmpeg as the underlying media processing engine
- Implement proper error handling for file I/O operations
- Include progress feedback for long-running remuxing operations
- Support common input formats (MP4, MKV, AVI, MOV)
- Default to lossless remuxing (stream copy) when possible

### Command Line Interface

- Use process.argv for command line argument parsing
- Support input/output file specification via CLI args
- Include help text with usage examples
- Validate file paths and formats before processing

### Error Handling

- Check for FFmpeg availability before attempting operations
- Validate input file existence and readability
- Provide clear error messages for common failure cases
- Handle interruption signals (SIGINT/SIGTERM) gracefully

### Development Workflow

- Test with sample media files of different formats
- Use `node index.js` to run the script locally
- Consider adding a package.json for dependency management if external libraries are needed

## File Organization

- Keep all logic in `index.js` unless complexity requires modularization
- If the script grows, extract functions into separate modules in a `lib/` directory
- Add sample media files to a `samples/` directory for testing (git-ignored)

## External Dependencies

- Primary dependency: FFmpeg (system-level installation)
- Minimize npm dependencies unless essential functionality is needed
- If using child_process to call FFmpeg, handle stdout/stderr properly
