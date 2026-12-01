# 部署说明 / Deployment

GEO//NEXUS 的单人与同屏双人功能是纯静态站点，无服务端、无密钥。

## GitHub Pages（当前官网）

仓库已包含 `.github/workflows/pages.yml`。每次推送到 `main`：

1. `bun install --production` 安装 React；
2. `bun test tests/core.test.ts` 运行计分 / 几何 / 解析单元测试（失败则不部署）；
3. `bash scripts/build.sh` 构建到 `dist/`；
4. 上传并部署到 GitHub Pages。

首次启用：仓库 **Settings → Pages → Source** 选择 **GitHub Actions**。站点地址：`https://<用户名>.github.io/geo-nexus/`。

所有资源使用相对路径，路由使用 `#/…`，因此部署在任何子路径下都能工作，刷新与深链接不会 404。

## 其他静态托管

```bash
bun install && bash scripts/build.sh
```

把 `dist/` 整个目录上传到 Netlify、Vercel（静态）、Cloudflare Pages、Nginx 等即可，无需任何重写规则。

## 本地运行

```bash
python3 -m http.server 8765 -d dist   # 打开 http://localhost:8765/
```

不能直接双击 `index.html`（`file://` 下浏览器禁止 fetch 数据文件）。

## 体积

`dist/` 约 18 MB，其中 9.4 MB 为 195 个逐国 1:10m 国界文件，仅在精确定位 / 剪影需要时按需加载；首屏只加载约 0.5 MB（JS 0.34 MB + countries.json 0.11 MB + 0.15 MB 地球）。
