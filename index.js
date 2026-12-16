/**
 * Host half of the scientific plotting plugin.
 *
 * 目前只有骨架：一个连通性检查路由，用来确认宿主侧插件已被加载。
 * 绘图相关的路由与计算模块在功能实现阶段加入。
 */

export const name = 'sci-plot'
export const inject = ['connection']

export const PING_PATH = '/api/sci-plot/ping'

export function apply(ctx) {
  ctx.effect(
    () => ctx.connection.fetch.register({
      path: PING_PATH,
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: () => jsonResponse({ ok: true, plugin: 'sci-plot' }),
    }),
    'sci-plot: ' + PING_PATH,
  )
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })
}