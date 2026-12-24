# OpenPHP

OpenPHP 是基于 [OpenIDEA](https://github.com/l0ng-ai/openidea) 定制的桌面 IDE，专注于 PHP 和 Laravel 开发。你可以在同一个窗口里编写 PHP 和 Blade 模板、运行测试、调试接口、查询数据库和管理 Git 变更。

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
