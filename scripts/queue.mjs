import { execFile } from 'node:child_process'
import { win32 } from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)
const options = { windowsHide: true, shell: false, timeout: 15000, encoding: 'utf8' }
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i
const stop = /^(?:停止监听|关闭微信听写|停止微信输入)[。！？.!?，,、；;…]*$/u

// Bind once, using metadata verified outside node_repl. Never resolve by title.
export async function createQueue({ threadId, cli }) {
  if (typeof threadId !== 'string' || !uuid.test(threadId))
    throw Error('需要已核对的当前会话 UUID')
  if (typeof cli !== 'string' || !win32.isAbsolute(cli) || win32.basename(cli).toLowerCase() !== 'codex.exe')
    throw Error('请提供本机 codex.exe 的完整路径')
  const { stdout } = await run(cli, ['queue', '--help'], options)
  if (!['--thread', '--message', '--resume'].every(flag => stdout.includes(flag)))
    throw Error('本机 codex queue 缺少必要参数')

  let lastAttempt = 0, busy = false, paused = false
  return {
    threadId,
    async submit(frame, message) {
      if (paused || busy) throw Error('队列已暂停或有未完成的投递')
      if (!Number.isSafeInteger(frame) || frame <= 0) throw Error('需要监听返回的帧号')
      if (frame <= lastAttempt) return { status: 'duplicate', frame }
      if (typeof message !== 'string' || !message.trim() || message.includes('\0') || message.length > 8000)
        throw Error('正文为空、含空字符或超过 8000 个 UTF-16 代码单元，未入队')
      if (stop.test(message.trim())) {
        paused = true
        return { status: 'stopped', frame }
      }

      // Reserve before starting the process. A timeout can follow a successful enqueue.
      lastAttempt = frame
      busy = true
      try {
        const { stderr } = await run(cli, [
          'queue', '--thread', threadId, '--message=' + message, '--resume'
        ], options)
        return { status: 'queued', frame, exitCode: 0, warning: stderr.trim() }
      } catch (error) {
        paused = true
        // Error.message may contain the full command line, including dictation.
        return {
          status: error.killed || error.signal ? 'unknown' : 'failed',
          frame, code: error.code ?? null, signal: error.signal ?? null,
          diagnostic: error.stderr?.trim() || ''
        }
      } finally {
        busy = false
      }
    }
  }
}
