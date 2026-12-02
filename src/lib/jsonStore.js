// 여러 사람이 동시에 고칠 수 있는 작은 JSON 파일(알림함, 북마크 등)을 안전하게 갱신하는 도우미.
// 최신 내용을 읽고 → 바꾸고 → 저장. 그 사이에 누가 먼저 저장해서 충돌(409/422)이 나면 다시 시도해요.
//
// GitHub는 저장 직후 몇 초~수십 초 동안 '예전 내용'을 돌려줄 때가 있어요.
// 그래서 연달아 두 번 저장하면(예: 댓글 두 개 연속) 두 번째가 예전 내용을 바탕으로 만들어져
// 충돌이 나거나 첫 번째 것이 빠질 수 있었어요.
// → 내가 마지막으로 저장한 내용과 sha를 기억해 두고, 읽어온 것이 그보다 예전 것이면 내 것을 바탕으로 해요.

const lastWritten = new Map() // path → { sha, json }

export async function updateJsonFile(client, path, mutate, { fallback = () => ({}), message, retries = 5 } = {}) {
  let preferMine = false
  for (let attempt = 0; ; attempt++) {
    const read = await client.getJson(path, { fresh: true })
    const mine = lastWritten.get(path)
    // 충돌이 한 번 났는데 읽어온 sha가 그대로면, 읽기가 예전 것 → 내가 마지막으로 저장한 것을 바탕으로
    const base = preferMine && mine ? mine : (read ? { sha: read.sha, json: read.json } : null)
    const next = mutate(base ? structuredCloneSafe(base.json) : fallback())
    if (next === undefined) return base?.json ?? null // 바꿀 게 없으면 저장하지 않음
    try {
      const res = await client.putJson(path, next, { sha: base?.sha, message: message || `update ${path}` })
      const newSha = res?.content?.sha
      if (newSha) lastWritten.set(path, { sha: newSha, json: next })
      return next
    } catch (e) {
      const conflict = e?.status === 409 || e?.status === 422
      if (!conflict || attempt >= retries) throw e
      // 다음 시도: 내 기록이 있고 아직 그걸로 안 해봤다면 그걸로, 아니면 다시 읽기
      preferMine = !!mine && !preferMine && mine.sha !== base?.sha
      await new Promise((r) => setTimeout(r, 400 + attempt * 600 + Math.random() * 400))
    }
  }
}

function structuredCloneSafe(v) {
  try { return JSON.parse(JSON.stringify(v)) } catch (_) { return v }
}

// 같은 파일에 대한 내 쓰기 요청이 서로 엉키지 않도록 한 줄로 세워요.
const queues = new Map()
export function enqueue(key, task) {
  const prev = queues.get(key) || Promise.resolve()
  const next = prev.catch(() => {}).then(task)
  queues.set(key, next)
  return next
}
