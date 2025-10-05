#!/usr/bin/env node
'use strict';

const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const { spawn } = require('child_process');

const VERSION = '0.1.0';

function printHelp() {
	const help = `
remux-script v${VERSION}

Remux a folder of media files to MP4 using ffmpeg (stream copy, lossless when possible).

Usage:
	node index.js [options]

Options:
	--dir <path>              Directory to scan for input files (default: current directory)
	--in-ext <exts>           Comma-separated input extensions without dots (default: mkv,mpeg,mpg)
	--out-dir <path>          Output directory (default: same as --dir)
	--ffmpeg <path>           Path to ffmpeg binary (default: ffmpeg in PATH)
	--no-strip-brackets       Do not remove leading [Group] tags from filenames
	--overwrite               Overwrite existing output files
	--dry-run                 Print planned operations without running ffmpeg
	--version                 Print version
	--help                    Show this help

Examples:
	# Dry-run remux all MKV files, stripping leading group tags like "[Anime Time]"
	node index.js --dir "." --in-ext mkv --dry-run

	# Remux MKV and MPEG files to MP4, overwrite if exists
	node index.js --dir "/path/to/folder" --in-ext mkv,mpeg --overwrite

	# Specify a custom ffmpeg path
	node index.js --ffmpeg "/opt/homebrew/bin/ffmpeg" --dir .

Notes:
	- Uses: ffmpeg -fflags +genpts -i <input> -c copy <output>
	- Output filenames are derived from input by optional removal of leading [Group] tags
		and changing the extension to .mp4.
`;
	console.log(help);
}

function parseArgs(argv) {
	const opts = {
		dir: process.cwd(),
		inExt: ['mkv', 'mpeg', 'mpg'],
		outDir: null, // same as dir by default
		ffmpeg: 'ffmpeg',
		stripBrackets: true,
		overwrite: false,
		dryRun: false,
	};

	const args = argv.slice(2);
	for (let i = 0; i < args.length; i++) {
		const a = args[i];
		if (a === '--help' || a === '-h') return { help: true };
		if (a === '--version' || a === '-v') return { version: true };
		if (a === '--overwrite') { opts.overwrite = true; continue; }
		if (a === '--dry-run') { opts.dryRun = true; continue; }
		if (a === '--no-strip-brackets') { opts.stripBrackets = false; continue; }

		if (a === '--dir') { opts.dir = args[++i] || opts.dir; continue; }
		if (a === '--out-dir') { opts.outDir = args[++i] || null; continue; }
		if (a === '--ffmpeg') { opts.ffmpeg = args[++i] || 'ffmpeg'; continue; }
		if (a === '--in-ext') {
			const v = (args[++i] || '').trim();
			if (v) {
				opts.inExt = v.split(',').map(s => s.trim().toLowerCase().replace(/^\./, '')).filter(Boolean);
			}
			continue;
		}
		// Unknown flag handling
		if (a.startsWith('-')) {
			console.error(`Unknown option: ${a}`);
			return { help: true };
		}
	}
	if (!opts.outDir) opts.outDir = opts.dir;
	return { opts };
}

async function ensureFfmpeg(ffmpegPath) {
	return new Promise((resolve) => {
		const child = spawn(ffmpegPath, ['-version']);
		let ok = false;
		child.on('error', () => resolve(false));
		child.on('exit', (code) => resolve(code === 0));
		child.on('close', (code) => resolve(code === 0));
	});
}

function stripLeadingBracketGroups(name) {
	// Remove one or more leading [Group] segments like: [Anime Time] [1080p] Title
	// Also trims leading spaces/dashes/underscores after removal
	let n = name;
	const pattern = /^(?:\s*\[[^\]]*\]\s*)+/; // one or more groups at start
	n = n.replace(pattern, '');
	n = n.replace(/^[-_\s]+/, '').trim();
	return n;
}

function withoutExtension(filename) {
	return filename.replace(/\.[^.]+$/, '');
}

function isExtMatch(filename, exts) {
	const lower = filename.toLowerCase();
	return exts.some(ext => lower.endsWith('.' + ext));
}

async function* iterInputFiles(dir, inExt) {
	const entries = await fsp.readdir(dir, { withFileTypes: true });
	// Sort for deterministic order
	entries.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
	for (const ent of entries) {
		if (ent.isFile() && isExtMatch(ent.name, inExt)) {
			yield ent.name;
		}
	}
}

async function pathExists(p) {
	try { await fsp.access(p, fs.constants.F_OK); return true; } catch { return false; }
}

async function remuxOne({ ffmpegPath, inputPath, outputPath, overwrite }) {
	const args = ['-fflags', '+genpts', '-i', inputPath, '-c', 'copy'];
	if (overwrite) args.push('-y');
	args.push(outputPath);

	return new Promise((resolve) => {
		const child = spawn(ffmpegPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
		let stderrBuf = '';
		let stdoutBuf = '';
		child.stdout.on('data', d => { stdoutBuf += d.toString(); });
		child.stderr.on('data', d => { stderrBuf += d.toString(); process.stderr.write(d); });
		child.on('error', (err) => resolve({ ok: false, code: -1, error: err }));
		child.on('close', (code) => resolve({ ok: code === 0, code, stderr: stderrBuf, stdout: stdoutBuf }));
	});
}

async function main() {
	const parsed = parseArgs(process.argv);
	if (parsed.help) return printHelp();
	if (parsed.version) { console.log(VERSION); return; }
	const { opts } = parsed;

	// Ensure directories exist
	const dir = path.resolve(opts.dir);
	const outDir = path.resolve(opts.outDir || dir);
	try {
		await fsp.mkdir(outDir, { recursive: true });
	} catch (e) {
		console.error(`Failed to ensure output directory: ${outDir}`);
		console.error(e.message || e);
		process.exit(2);
	}

	// Check ffmpeg availability
	const hasFF = await ensureFfmpeg(opts.ffmpeg);
	if (!hasFF) {
		console.error(`ffmpeg not found or not executable at: ${opts.ffmpeg}`);
		console.error('Install ffmpeg (e.g., on macOS: brew install ffmpeg) or provide --ffmpeg <path>');
		process.exit(2);
	}

	console.log(`Scanning: ${dir}`);
	console.log(`Extensions: ${opts.inExt.join(', ')}`);
	console.log(`Output dir: ${outDir}`);
	if (opts.dryRun) console.log('[DRY RUN] No files will be modified.');

	let processed = 0, skipped = 0, failed = 0;

	for await (const name of iterInputFiles(dir, opts.inExt)) {
		const inputPath = path.join(dir, name);
		const base = withoutExtension(name);
		const normalizedBase = opts.stripBrackets ? stripLeadingBracketGroups(base) : base;
		const outName = `${normalizedBase}.mp4`;
		const outputPath = path.join(outDir, outName);

		const exists = await pathExists(outputPath);
		if (exists && !opts.overwrite) {
			console.log(`Skip (exists): ${outName}`);
			skipped++;
			continue;
		}

		console.log(`${opts.dryRun ? '[DRY RUN] ' : ''}Remux: "${name}" -> "${outName}"`);

		if (opts.dryRun) { processed++; continue; }

		const res = await remuxOne({
			ffmpegPath: opts.ffmpeg,
			inputPath,
			outputPath,
			overwrite: opts.overwrite,
		});
		if (!res.ok) {
			console.error(`Failed: ${name} (code ${res.code})`);
			failed++;
		} else {
			processed++;
		}
	}

	console.log('\nSummary');
	console.log('-------');
	console.log(`Processed: ${processed}`);
	console.log(`Skipped:   ${skipped}`);
	console.log(`Failed:    ${failed}`);

	process.exit(failed > 0 ? 1 : 0);
}

main().catch(err => {
	console.error(err?.stack || err?.message || String(err));
	process.exit(1);
});

