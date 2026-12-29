# dsh-quick-chat

npm 包名：`@nickiilord/dsh-quick-chat`

为 DeepSeek Harness 0.4.0-rc.1 添加「快速对话」按钮：每次点击都会创建一个独立工作区，并在其中以标准模式打开一个新的原生空白会话，不需要先手动选择工作区。

## 解决的问题

DSH 0.4.0 把工作区从单个 `path` 改为带环境的工作区记录（`Workspace.path` 已移除）。旧版第三方插件 `dsh-just-chat` 0.1.8 只声明支持 `>=0.1.7-rc.1 <0.4.0-0`，且其前端依赖旧版内部 UI 组件。本插件使用 0.4.0 的原生服务与插槽实现，不依赖任何 DSH 内部 UI 包。

## 行为

- 侧栏底部、设置按钮旁边出现「快速对话」按钮（窄轨模式显示图标与提示）。
- 每次点击，主机都会在 `DSH_HOME/dsh-quick-chat/sessions` 下创建一个新的独立目录，目录名形如 `chat-<YYYYMMDD-HHmmss>-<随机后缀>`。
- 浏览器端调用原生 `workspaces.create({ path })` 注册这个新工作区，把标题设为当前语言的「快速对话 · MM-DD HH:mm:ss」或「Quick chat · MM-DD HH:mm:ss」，再调用 `uiWorkspace.openWorkspace(workspaceId, undefined, { agentPreset: 'standard' })` 打开标准模式空白会话。
- 每次点击都会得到一个新的工作区和一个新的会话，不会复用之前的空白会话；每个快速对话会话都有自己独立的工作目录。
- 已有工作区、会话和文件都不会被删除或归档。
- 模型、权限、附件、标题等沿用 DSH 原生流程。

## 兼容性

- `engines.dsh`: `^0.4.0-rc.1`（接受 `0.4.0-rc.1` 及 0.4.x）。
- 需要 DSH 客户端服务 `slots`、`locale`、`workspaces`、`uiWorkspace` 与主机端 `connection`。
- 仅面向 Web 客户端界面（桌面端内置的 Web 前端同样适用）。

## 安装

从 npm 安装：

```sh
dsh plugin --profile <你的 profile> add @nickiilord/dsh-quick-chat
```

也可以直接从 GitHub 仓库安装：

```sh
dsh plugin --profile <你的 profile> add github:nickiilord/dsh-quick-chat
```

或者在 DSH 的插件管理界面使用「添加插件」并选择本仓库目录。安装后刷新或重启 DSH。本包没有安装脚本、没有第三方依赖，不需要运行 npm 安装。

也可以在仓库目录运行测试：

```sh
node --test "tests/*.test.js"
```

## 已知限制

- 每次点击都会新增一个工作区，工作区列表会随使用次数增加；插件不会自动清理这些工作区和目录。
- Windows 桌面标题栏模式下，侧栏折叠为窄轨时底部区域会被隐藏，此时看不到该按钮；展开侧栏即可。
- 建议在标准布局的桌面应用中使用；不修改标准模式预设本身，也不替换内置的预设选择器。

## 设计说明

- `index.js` 只使用 Node 内建模块，导出 `name`、`apply` 以及可测试的纯函数（`resolveDshHome`、`quickChatRoot`、`createWorkspaceName`、`createWorkspaceDirectory`、`resolveConfig`、`createPrepareHandler`）。
- Host 路由固定为 `POST /api/dsh-quick-chat/prepare`，不接受客户端传入路径，避免路径穿越；每次 POST 都会生成一个新的唯一目录。
- `client.js` 只通过 `window.__ModuleLoader__` 的 `require('react')` 获取 React，使用 `sidebar.footer.action` 插槽与主题令牌，注册带 `ctx.effect` 的样式和字典。
- 图标为原创简单对话气泡加号图形，适配明暗主题的 `currentColor` 按钮图标；插件元数据图标使用同款蓝色线条。
