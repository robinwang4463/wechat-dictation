# 微信口述输入 · wechat-dictation

在微信里用语音转文字发出问题，让 Windows 上的 Codex 在当前会话里接收和回答。也可以选择仅回显文字。回答后继续监听，直到你要求停止。

## 使用前准备

- Windows 版微信。将目标聊天单独打开，保持窗口可见并停在最新消息处。
- Codex 桌面版，能够使用 Computer Use 的 `@oai/sky`、`node_repl` 和 `read_thread`。
- 自动投递需要本机 PowerShell 能找到 `codex.exe`，且 `codex queue --help` 中包含 `--thread`、`--message` 和 `--resume`。仅回显模式可以跳过队列检查。

## 安装

在 PowerShell 中执行以下命令，将技能安装到当前用户的 Codex 技能目录。若已安装同名技能，先检查现有版本，避免覆盖本地改动。

```powershell
$codexHome = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path $HOME '.codex' }
$skillDir = Join-Path $codexHome 'skills\wechat-dictation'
git clone https://github.com/robinwang4463/wechat-dictation.git $skillDir
```

重新打开 Codex 会话，输入以下提示。

```text
使用 $wechat-dictation 开启微信口述输入，把我新发的文字提交到当前会话。
```

## 使用

1. 根据提示在 Codex 中输入微信独立聊天窗口的完整名称。每次启动都重新输入，没有默认窗口。标题重名时只保留一个目标窗口。
2. 等待 Codex 确认已开始监听。第一张画面用于确定起点，旧消息不会转发。
3. 在微信中发出文字或语音转文字。一次出现多条本人新消息时只取最新一条。原始语音、草稿、图片和其他人的消息会被忽略。
4. 在 Codex 或微信中单独发送“停止监听”即可结束。已入队的消息不会因此撤回。

只想检查识别效果时，可输入“使用 $wechat-dictation 开启微信听写，仅回显，不提交”。

## 工作方式和限制

[监听模块](scripts/watch.mjs) 通过 Computer Use 获取指定窗口画面，由模型判断是否有新消息。[投递模块](scripts/queue.mjs) 通过 `codex queue` 把文字送入已核对的当前会话。技能不向微信发消息，也不安装后台服务。

- **隐私**　模型可能看到窗口内的其他可见内容。建议使用专门的聊天窗口，避免显示验证码、密钥或私人对话。自动提交的文字可能作为指令执行。
- **连续性**　监听依赖正在运行的 Codex 会话。锁屏、关闭或重开窗口、工具中断和轮次切换都可能造成漏收。截图识别也可能出现错字。
- **队列**　入队成功只表明 CLI 已接收消息。当前轮次结束后，桌面端才可能开始处理。若出现自动恢复警告，请先检查目标会话，避免重复发送。

完整操作规则见 [SKILL.md](SKILL.md)。
