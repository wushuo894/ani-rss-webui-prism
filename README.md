# ANI-RSS · Prism WebUI

流媒体剧场 + 极简指挥台风格的 ANI-RSS 4.0+ 第三方 WebUI 插件，采用与官方 `ani-rss-ui` 一致的 Maven + `frontend-maven-plugin` 工程结构。

## 技术栈

- React 19 + TypeScript + Vite 8 + Tailwind CSS v4
- Radix UI + shadcn/ui 风格基础组件库 + Lucide Icons + Sonner
- TanStack Query v5 + Maven (`frontend-maven-plugin`)

## 本地开发

```bash
pnpm install
pnpm dev
```

默认运行在 `http://localhost:37790`，并将 `/api` 代理至本地 `http://127.0.0.1:7789`。

## 构建插件 JAR

```bash
mvn clean package
```

构建完成后将在 `target/ani-rss-webui-prism.jar` 生成标准 ANI-RSS WebUI 插件包（根目录包含 `plugin.json`，静态资源位于 `META-INF/resources/`），可直接通过 ANI-RSS「设置 → 插件市场 → 上传 JAR」安装启用。
