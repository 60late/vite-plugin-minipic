// Regression test for https://github.com/60late/vite-plugin-minipic/issues/25
// Replacing a public image with different content at the same path must not reuse the cached output.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { build } from 'vite'
import sharp from 'sharp'
import mini from '../dist/index.mjs'

test('cached build picks up a replaced public image with the same name', async () => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), 'minipic-cache-'))
	const previousCwd = process.cwd()
	fs.mkdirSync(path.join(root, 'public'))
	fs.writeFileSync(path.join(root, 'index.html'), '<img src="/logo.png">')
	// The disk cache directory is resolved from process.cwd() when the plugin loads.
	process.chdir(root)
	try {
		const red = await sharp({ create: { width: 128, height: 64, channels: 3, background: 'red' } })
			.png()
			.toBuffer()
		const blue = await sharp({ create: { width: 256, height: 64, channels: 3, background: 'blue' } })
			.png()
			.toBuffer()
		const run = async (cache) => {
			await build({ root, logLevel: 'silent', plugins: [mini({ cache })] })
			return fs.readFileSync(path.join(root, 'dist/logo.png'))
		}

		fs.writeFileSync(path.join(root, 'public/logo.png'), red)
		const first = await run(true)
		assert.equal((await sharp(first).metadata()).width, 128)

		fs.writeFileSync(path.join(root, 'public/logo.png'), blue)
		const replacedCached = await run(true)
		const replacedUncached = await run(false)

		assert.equal((await sharp(replacedCached).metadata()).width, 256)
		assert.ok(
			replacedCached.equals(replacedUncached),
			'cached output should match the uncached output of the replaced image'
		)
		assert.ok(!replacedCached.equals(first), 'cached output should not be the previous image')

		const unchangedCached = await run(true)
		assert.ok(unchangedCached.equals(replacedUncached), 'unchanged image should still be served correctly from cache')
	} finally {
		process.chdir(previousCwd)
		fs.rmSync(root, { recursive: true, force: true })
	}
})
