# OpenPHP

OpenPHP 是基于 [OpenIDEA](https://github.com/l0ng-ai/openidea) 定制的桌面 IDE，专注于 PHP 和 Laravel 开发。你可以在同一个窗口里编写 PHP 和 Blade 模板、运行测试、调试接口、查询数据库和管理 Git 变更。

## 与 PhpStorm 的性能对比

在同一个 Laravel 项目上，OpenPHP 从启动到主窗口出现的耗时比 PhpStorm 短约 **66%**，启动 5 分钟后的常驻内存低约 **59%**（节省约 **1.26 GiB**）。

| 指标                             | OpenPHP 0.1.63 | PhpStorm 2026.2.1 |
| -------------------------------- | -------------: | ----------------: |
| 启动到主窗口出现                 |       0.374 秒 |          1.088 秒 |
| 启动 5 分钟后的常驻内存（RSS）   |        888 MiB |         2,182 MiB |
| 启动后第 15–20 秒的平均 CPU 占用 |           0.2% |             10.0% |
| 应用安装占用                     |        334 MiB |         2,948 MiB |

**测试环境**：2026 年 12 月 25 日，Apple M5 Pro、48 GiB 内存、macOS 27.3。项目包含 770 个由 Git 跟踪的 PHP 文件，已安装 Composer 依赖。

**启动和 CPU 测试**：保留已有索引和系统缓存，两款 IDE 交替启动三轮，每次测试后完全退出，结果取中位数。计时从启动进程到出现 1966 × 1350 的主窗口，跳过启动画面。代码补全和索引可能稍后才就绪。CPU 以单核为 100%，采样时 OpenPHP 尚未启动 Intelephense。

**内存测试**：单独测了一轮，两款 IDE 同时运行，打开同一个 PHP 文件（`routes/api.php`），各自在启动满 5 分钟时采样。统计主进程及相关进程的 RSS 之和，OpenPHP 包含 WebKit 和 Intelephense，PhpStorm 包含文件监听进程。RSS 可能重复计算共享内存。

安装占用按 macOS 应用包的磁盘占用计算，另存的缓存和工具除外。

## PHP 开发

- **代码补全与跳转**：默认使用 Intelephense，支持自动补全、跳转到定义、查找引用和代码诊断。
- **Laravel**：安装 Laravel 语言服务后，可以在 `route()`、`view()` 和 `config()` 中补全名称，或直接跳转到对应的定义。
- **运行与调试**：可运行 Composer 脚本、PHPUnit 和 Pest 测试。配置 PHP Debug 和 Xdebug 后，可以设置断点、单步执行和查看变量。
- **项目文件**：默认加载 PHP、Blade 和常用 Web 开发语言，支持编辑 HTML、CSS、JavaScript、SQL、`.env` 等文件。

### 排除重复代码

如果项目里有旧版本源码或备份目录，跳转到定义时可能会出现多个同名类。在「项目结构」中将这些目录标记为排除后，OpenPHP 会把排除规则同步给 Intelephense，重新索引后，代码跳转就会跳过这些副本。

## 从源码启动

OpenPHP 使用 Rust 和 Tauri 2 构建桌面应用，前端采用 React 和 TypeScript。

准备 Rust 1.96 或更高版本、Node.js 22.x（至少 22.22.2）、pnpm 11 和 [Tauri 系统依赖](https://v2.tauri.app/start/prerequisites/)，然后在仓库根目录执行：

```sh
pnpm install
pnpm tauri dev
```

启动后，打开包含 `composer.json` 的项目根目录。运行 PHP 项目需要本机安装 PHP 和 Composer。默认的代码补全和 Laravel 跳转功能可分别通过以下命令安装对应的语言服务：

```sh
npm install -g intelephense
composer global require laravel/lsp
```

## 许可证

本项目采用 [Apache 2.0](LICENSE) 许可证。随应用分发的第三方资源见[第三方许可清单](THIRD_PARTY_LICENSES.md)。
