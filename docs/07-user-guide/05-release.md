# 五、下载、安装与发布

> **对应代码**　[发布工作流](../../.github/workflows/release.yml)、[图标生成](../../scripts/app-icons.mjs)、[产物收集](../../scripts/collect-bundles.mjs)、[发布检查](../../scripts/check-release.mjs)
>
> **维护提示**　变更支持平台、数据库特性或签名时，同步更新安装表、产物校验和发布说明。

## 1、先选用途和系统

只想看看图谱操作，可以直接访问 [在线体验](https://xjfyt.github.io/AtlasGraph/)。需要连接自己的数据库时，打开 [GitHub Releases](https://github.com/xjfyt/AtlasGraph/releases/latest)，展开 **Assets**。先找引擎名，再核对系统与处理器架构。下文以 v0.2.1 为例。

| 用途 | 文件名里的引擎标识 |
|---|---|
| 连接 Neo4j，执行 Cypher 和图形编辑 | `neo4j` |
| 打开本地 Ladybug 或 Kuzu 文件 | `lbug` 或 `kuzu` |
| 同一客户端可选远程库和一种本地库 | `neo4j_lbug` 或 `neo4j_kuzu` |
| 把 Neo4j 分享给团队成员 | `AtlasGraph-web_0.2.1.zip`，按 [Web 部署手册](02-web.md) 启动 |

| 设备 | 文件示例 | 安装方法 |
|---|---|---|
| Windows x64 | `AtlasGraph-neo4j_lbug_0.2.1_x64-setup.exe` | 启动安装向导。集中部署可选 `x64_en-US.msi`，免安装版找 `standalone`，需 WebView2 运行时 |
| Windows ARM64 | `AtlasGraph-neo4j_0.2.1_arm64-setup.exe` | 同上，此架构提供 Neo4j 版 |
| Apple Silicon，macOS 13.3 及以上 | `AtlasGraph-neo4j_lbug_0.2.1_aarch64.dmg` | 打开磁盘映像，把 AtlasGraph 拖入「应用程序」，推出映像后从应用程序启动 |
| Debian 或 Ubuntu | `AtlasGraph-neo4j_0.2.1_amd64.deb` | Intel 和 AMD 选 `amd64`，ARM 选 `arm64`，用系统软件安装器打开 |
| Fedora 等 RPM 系统 | `AtlasGraph-neo4j-0.2.1-1.x86_64.rpm` | 选择 `x86_64` 或 `aarch64`，用系统包管理器安装 |
| Linux 便携运行 | `AtlasGraph-neo4j_0.2.1_amd64.AppImage` | 选择 `amd64` 或 `aarch64`，在文件属性里允许执行后启动。若缺少 FUSE，优先使用发行版包 |
| Android 7.0 及以上的 64 位设备 | `AtlasGraph-neo4j_0.2.1_arm64-v8a.apk` | 常见手机和平板选择 ARM64，Intel 模拟器按 ABI 选择 x86_64。查看 [安装与连接](04-android.md) |

若 Windows x64 的内嵌引擎版启动时提示缺少 `MSVCP140.dll` 或 `VCRUNTIME140.dll`，请从 [微软官网下载并安装 x64 版 Visual C++ 运行库](https://learn.microsoft.com/zh-cn/cpp/windows/latest-supported-vc-redist?view=msvc-170)，再重启应用。请勿单独下载来源不明的 DLL 文件。

相同平台的不同引擎包使用同一应用标识。更换前先断开连接，备份本地库与重要查询。两个本地引擎依赖冲突，分别构建，不要用不同引擎打开同一文件。新版本启动后在连接面板核对可选引擎，用 `RETURN 1 AS ok` 验证连通性，再打开业务库。

## 2、核对下载

从同一版本的 Assets 下载 `SHA256SUMS`。将目标文件的 SHA-256 与清单里同名行的 64 位十六进制值逐位核对。不要将自动生成的 Source code 归档当成安装包。哈希不一致时停止安装，并从项目发布页重新下载。

```powershell
Get-FileHash .\AtlasGraph-neo4j_0.2.1_x64-setup.exe -Algorithm SHA256
Select-String -Path .\SHA256SUMS -SimpleMatch 'AtlasGraph-neo4j_0.2.1_x64-setup.exe'
```

```bash
# macOS
shasum -a 256 AtlasGraph-neo4j_0.2.1_aarch64.dmg
grep -F '  AtlasGraph-neo4j_0.2.1_aarch64.dmg' SHA256SUMS

# Linux，在只存放本次下载的目录中执行
sha256sum --check --ignore-missing SHA256SUMS
```

校验和可以检查文件传输是否完整。当前 Windows 包未使用发布者代码签名，macOS 未使用 Developer ID 签名和 Apple 公证。若系统策略不允许安装，请遵守设备管理要求，选择 [源码构建](../02-getting-started/01-build.md) 或 Web 客户端。Android 还可以按 [Android 手册](04-android.md) 核对证书指纹。

## 3、维护图标

图标源文件是 [public/favicon.png](../../public/favicon.png)。网站标签页、客户端侧栏和安装包共用同一个图谱标志。Android 额外生成普通图标、圆形图标及自适应图标的前景与背景，避免系统裁剪掉外围节点。

```bash
npm ci
node scripts/app-icons.mjs --check
# 更换源图后运行，再查看 git diff 并核对各密度文件
node scripts/app-icons.mjs --write
node scripts/app-icons.mjs --check
```

如重新执行过 `tauri android init`，请再次运行 `node scripts/prepare-android.mjs`，同步图标与构建配置。安装后从系统应用信息和启动器核对外观。系统主题可能为图标加上背景或遮罩。

## 4、维护者发布流程

1. 同步 `package.json`、`package-lock.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock` 和 `src-tauri/tauri.conf.json` 的版本。更新 [发布说明](../../.github/release_notes.md) 中的文件名和链接。执行 [集成测试和人工复测](03-verification.md)。
2. 在该版本源码上构建并签署 Android 包，核对输出与签名。确认干净提交、主分支检查与在线体验通过，再推送指向该提交的 `v主版本.次版本.修订号` 标签。不要移动已发布的标签。
3. [Release 工作流](https://github.com/xjfyt/AtlasGraph/actions/workflows/release.yml) 先创建草稿和 Web ZIP，再启动 21 项桌面构建及独立的 Android 构建验证。Windows ARM64 仅构建 Neo4j，其他四个平台各构建五组数据库组合。Android 的未签名工作流产物只用于构建检查。
4. 在桌面构建结束前把本机签名并验收过的两个 APK 上传到**同一草稿**。发布密钥由维护者离线保管。以下命令在已登录且有发布权限的仓库目录执行，`APK_DIR` 指向签名输出目录。

```bash
set -e
version=$(node -p 'require("./package.json").version')
tag="v$version"
test "$(gh release view "$tag" --json isDraft -q .isDraft)" = true
test "$(git rev-parse HEAD)" = "$(git rev-parse "$tag^{commit}")"
for arch in arm64-v8a x86_64; do
  bash scripts/verify-android.sh "$APK_DIR/AtlasGraph-neo4j_${version}_$arch.apk"
done
gh release upload "$tag" "$APK_DIR/AtlasGraph-neo4j_${version}_arm64-v8a.apk" \
  "$APK_DIR/AtlasGraph-neo4j_${version}_x86_64.apk"
```

5. 工作流核对 53 个桌面文件、1 份 Web ZIP、2 个 APK 的完整名称、上传状态、大小和 GitHub SHA-256 摘要。再次下载两个 APK，验证包名、架构、签名、校验和与对齐。全部通过后上传 `SHA256SUMS` 并发布。如果签名包上传较晚，在上传完成后重新运行失败的任务即可。已公开的不可变版本需要通过新版本修正。

### 恢复未完成的草稿

常规网络错误可直接重跑失败的作业。若是托管环境更新后发生兼容性问题，修复主分支上的工作流并验证后，可用 `gh workflow run release.yml --ref master -f resume_tag=v0.2.1` 恢复**尚未发布**的对应版本。主分支版本号、草稿和标签必须一致。该命令只适用于 Web ZIP 已上传的情况。

恢复任务按草稿中的实际文件名、大小、上传状态和摘要识别缺失的平台组合，保留完整的桌面组合，重新编译缺少文件的组合并再次验证 Android 构建。构建从指定标签读取源码，所有任务固定到该提交。发布前仍要通过完整资产和签名检查。Windows x64 的嵌入式版本固定使用 [Windows Server 2022 构建镜像](https://github.com/actions/runner-images/blob/main/images/windows/Windows2022-Readme.md)，以避开 MSVC 19.52 处理引擎模板返回类型时的 C3779 错误。

---

- [Android 使用说明](04-android.md)
- [返回操作手册](01-manual.md)
- [返回文档索引](../README.md)
