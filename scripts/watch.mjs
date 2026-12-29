// Inject the Computer Use client from node_repl. Keep only window metadata
// and frame metadata. The host displays captures automatically.
const isWeixin = app => /(?:^|[\\/])(?:Weixin|WeChat)\.exe$/i.test(app ?? '')
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

export function createWatcher(sky, pause = sleep) {
  if (typeof pause !== 'function') throw TypeError('请在 start 中传入本次确认的聊天窗口名称')
  let target, lastSize, running = false, stopped = false, frame = 0
  function checkActive() {
    if (stopped) throw Error('监听已停止，请重新开启')
  }
  const same = w => target && w && w.title === target.title && w.id === target.id && w.app === target.app
  async function unique(title) {
    const windows = (await sky.list_windows()).filter(w => w && isWeixin(w.app) && w.title === title)
    if (!windows.length) throw Error('未找到该微信独立聊天窗口，请单独打开聊天并核对完整标题')
    if (windows.length > 1) throw Error('有多个同名微信窗口，请只保留一个后重新确认')
    return windows[0]
  }
  async function capture() {
    checkActive()
    const w = await sky.get_window({ id: target.id, app: target.app })
    checkActive()
    if (!same(w)) throw Error('聊天窗口已改变，请重新确认')
    const state = await sky.get_window_state({
      window: w, include_screenshot: true, include_text: false
    })
    checkActive()
    if (!same(state.window) || state.screenshots?.length !== 1 ||
        !state.screenshots[0]?.url?.length) throw Error('微信窗口无法可靠读取')
    return state.screenshots[0].url.length
  }
  async function run(task) {
    checkActive()
    if (running) throw Error('已有读取正在进行')
    running = true
    try {
      return await task()
    } catch (err) {
      target = undefined
      throw err
    } finally {
      running = false
    }
  }
  function wait(seconds = 3) {
    return run(async () => {
      if (!target || !same(await unique(target.title))) throw Error('请重新确认聊天窗口名称并建立监听起点')
      if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 300)
        throw RangeError('等待时间应为 0 到 300 秒之间的正数')
      const start = Date.now()
      let samples = 0
      for (;;) {
        const size = await capture()
        samples++
        // A size delta is a wakeup hint only. Inspect the last frame even
        // on timeout, including when two messages have similar lengths.
        const changed = Math.abs(size - lastSize) > 140
        const ms = Date.now() - start
        // Limit UI round trips per REPL call even with a long requested wait.
        if (changed || samples >= 4 || ms >= seconds * 1000) {
          lastSize = size
          return { status: changed ? 'inspect' : 'periodic', frame: ++frame, samples, ms }
        }
        await pause(Math.min(600, seconds * 1000 - ms))
      }
    })
  }
  return {
    start: confirmedTitle => run(async () => {
      const title = typeof confirmedTitle === 'string' ? confirmedTitle.trim() : ''
      if (!title) throw Error('请先输入本次要监听的微信独立聊天窗口名称')
      if (/^(?:微信|Weixin|WeChat)(?:\s*[（(]\d+[）)])?$/i.test(title))
        throw Error('不能选择微信主窗口，请输入独立聊天窗口名称')
      const selected = await unique(title)
      checkActive()
      target = { id: selected.id, app: selected.app, title }
      lastSize = await capture()
      return { status: 'baseline', windowId: target.id }
    }),
    // Read immediately after answering. Keep the old target, baseline and frame counter.
    resume: () => wait(0.001),
    wait,
    stop() {
      stopped = true
      target = undefined
      return { status: 'stopped' }
    }
  }
}
