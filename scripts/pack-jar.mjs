import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const distDir = path.join(root, 'dist')
const manifestPath = path.join(root, 'plugin.json')
const stagingDir = path.join(root, '.jar-staging')
const releaseDir = path.join(root, 'release')

if (!existsSync(path.join(distDir, 'index.html'))) {
  throw new Error('缺少 dist/index.html，请先运行 pnpm build')
}

const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8'))
const jarName = manifest.filename || 'ani-rss-webui-prism.jar'
const jarPath = path.join(releaseDir, jarName)

rmSync(stagingDir, { recursive: true, force: true })
mkdirSync(path.join(stagingDir, 'META-INF', 'resources'), { recursive: true })
mkdirSync(releaseDir, { recursive: true })
rmSync(jarPath, { force: true })

// 将前端产物复制到 META-INF/resources，并放置根目录 plugin.json
cpSync(distDir, path.join(stagingDir, 'META-INF', 'resources'), { recursive: true })
cpSync(manifestPath, path.join(stagingDir, 'plugin.json'))

execFileSync('jar', ['cf', jarPath, '-C', stagingDir, '.'], { stdio: 'inherit' })
rmSync(stagingDir, { recursive: true, force: true })

const sizeKb = (statSync(jarPath).size / 1024).toFixed(1)
console.log(`已生成 WebUI 插件包: ${jarPath} (${sizeKb} KB)`)
