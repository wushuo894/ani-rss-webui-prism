# ANI-RSS WebUI · Prism

流媒体剧场与极简指挥台风格的 **ANI-RSS 4.0+** 第三方 WebUI 插件，基于 React 19 + TypeScript + Tailwind CSS v4 + TanStack Query 构建。

## 特性

- **沉浸追番首页**：今日放送 Hero 横幅、周一至周日胶囊时间轴、海报墙 / 紧凑列表切换、搜索与启停状态筛选
- **右侧滑出详情抽屉**：提取番剧封面环境光（Ambient Glow）、一键立即刷新 / 启停 / 刮削 / 剧集在线播放（及外部播放器链接）、规则与常规参数快捷编辑
- **聚合发现与批量订阅**：支持 Mikan / AniBT / AnimeGarden 搜索与字幕组勾选一键批量订阅
- **下载中心**：实时轮询任务进度、速率与状态筛选
- **运维与设置**：核心配置编辑、插件市场（安装 / 更新 / 卸载 / 一键重启等待恢复）、实时日志查看
- **`⌘K` / `Ctrl+K` 全局命令面板**：秒搜番剧、快速导航、一键触发全量刷新与主题切换

## 本地开发与打包

```bash
pnpm install
# 开发联调（默认代理后端 http://127.0.0.1:7789）
pnpm dev

# 构建并打包为标准 ANI-RSS WebUI 插件 JAR（输出至 release/ani-rss-webui-prism.jar）
pnpm build:jar
```
