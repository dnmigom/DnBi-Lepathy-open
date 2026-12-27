// GitHub Contents API를 얇게 감싼 래퍼.
// 이 앱은 별도 서버 없이, 브라우저에서 개인 액세스 토큰(PAT)으로
// GitHub REST API에 직접 요청을 보내는 구조입니다.

const API_BASE = 'https://api.github.com'

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str)
  let binary = ''
  bytes.forEach((b) => { binary += String.fromCharCode(b) })
  return btoa(binary)
}

function base64ToUtf8(b64) {
  const binary = atob(b64.replace(/\n/g, ''))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new TextDecoder().decode(bytes)
}

class GitHubError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

const NAME_RE = /^[A-Za-z0-9._-]{1,100}$/
const SEGMENT_RE = /^[A-Za-z0-9._가-힣-]+$/

/** 레포 안의 파일 경로 검증 + 인코딩. '..' 같은 경로 이탈이나 이상한 문자는 거부합니다. */
function safeContentsPath(path) {
  if (typeof path !== 'string' || !path || path.length > 300) throw new GitHubError('잘못된 경로예요.')
  const segs = path.split('/')
  for (const seg of segs) {
    if (!SEGMENT_RE.test(seg) || seg === '.' || seg === '..') {
      throw new GitHubError('잘못된 경로예요.')
    }
  }
  return segs.map(encodeURIComponent).join('/')
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** GitHub 오류를 알아듣기 쉬운 말로 */
function friendlyMessage(status, raw) {
  if (status === 401) {
    return '토큰이 올바르지 않아요 (Bad credentials). 토큰이 만료됐거나, 삭제·재발급됐거나, 일부만 복사됐을 수 있어요. 새 토큰을 발급해서 다시 로그인해 주세요.'
  }
  if (status === 403) {
    return `이 토큰으로는 할 수 없는 작업이에요. 토큰에 저장소 읽기·쓰기 권한(Contents: Read and write 또는 classic의 repo)이 있는지 확인해 주세요.${raw ? ` (${raw})` : ''}`
  }
  if (status === 404) return '저장소나 파일을 찾을 수 없어요. 토큰에 쓰기 권한이 없을 수도 있어요.'
  return raw || `GitHub API 오류 (${status})`
}

export function createClient({ owner, repo, token }) {
  if (!NAME_RE.test(owner || '') || !NAME_RE.test(repo || '')) {
    throw new GitHubError('아이디나 레포 이름 형식이 올바르지 않아요.')
  }
  const base = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`

  // 네트워크가 잠깐 끊기거나(Failed to fetch) GitHub가 잠깐 바쁠 때(502/503/504)는
  // 읽기 요청에 한해 조금 기다렸다가 두 번까지 다시 시도해요.
  async function rawFetch(path, options = {}) {
    const isRead = !options.method || options.method === 'GET' || options.retry
    const waits = isRead ? [700, 1800] : []
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await fetch(path.startsWith('http') ? path : `${API_BASE}${path}`, {
          ...options,
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          headers: {
            Authorization: `token ${token}`,
            Accept: 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28',
            ...(options.headers || {}),
          },
        })
        if ([502, 503, 504].includes(res.status) && attempt < waits.length) {
          await sleep(waits[attempt])
          continue
        }
        return res
      } catch (e) {
        if (attempt >= waits.length) {
          throw new GitHubError('GitHub에 연결하지 못했어요 (Failed to fetch). 인터넷 연결을 확인하고 잠시 후 다시 시도해 주세요.', 0)
        }
        await sleep(waits[attempt])
      }
    }
  }

  async function request(path, options = {}) {
    const res = await rawFetch(path, options)
    // 읽기(GET)에서만 404를 '없음'으로 취급합니다. 쓰기/삭제의 404는 권한 부족일 수 있으니 오류로 처리.
    const isRead = !options.method || options.method === 'GET'
    if (res.status === 404 && isRead) return { status: 404, data: null }
    let data = null
    try { data = await res.json() } catch (_) { /* no body */ }
    if (!res.ok) {
      throw new GitHubError(friendlyMessage(res.status, data?.message), res.status)
    }
    return { status: res.status, data }
  }

  return {
    /** 저장소/토큰이 유효한지, 접근 권한이 있는지 확인 */
    async verify() {
      const { status, data } = await request(base)
      if (status === 404) {
        throw new GitHubError(
          '저장소를 찾을 수 없어요. ① 저장소 초대를 수락했는지 ② 토큰이 이 저장소에 접근할 수 있는지 확인해 주세요. '
          + '(초대받은 사람은 Fine-grained 토큰으로는 남의 저장소에 접근할 수 없어서, Tokens (classic)에서 repo 권한으로 발급해야 해요)',
          404,
        )
      }
      return data
    },

    /** 이 토큰의 GitHub 아이디 (멤버 자동 선택용). 알 수 없으면 null */
    async whoami() {
      try {
        const { data } = await request('/user')
        return data?.login || null
      } catch (_) {
        return null
      }
    },

    /** 텍스트(JSON) 파일 읽기. 없으면 null 반환 */
    // fresh: true면 브라우저 캐시를 아예 쓰지 않고 항상 서버에 새로 물어봐요 (알림·북마크처럼 자주 바뀌는 파일용)
    async getJson(path, { fresh = false } = {}) {
      const { status, data } = await request(`${base}/contents/${safeContentsPath(path)}`, fresh ? { cache: 'no-store' } : {})
      if (status === 404 || !data) return null
      if (Array.isArray(data)) throw new GitHubError(`${path}는 폴더예요.`)
      const text = base64ToUtf8(data.content)
      return { json: JSON.parse(text), sha: data.sha }
    },

    /** 텍스트(JSON) 파일 쓰기(생성 또는 수정) */
    async putJson(path, jsonValue, { sha, message } = {}) {
      const content = utf8ToBase64(JSON.stringify(jsonValue, null, 2))
      const { data } = await request(`${base}/contents/${safeContentsPath(path)}`, {
        method: 'PUT',
        body: JSON.stringify({
          message: message || `update ${path}`,
          content,
          sha: sha || undefined,
        }),
      })
      return data
    },

    /** 이미 base64로 인코딩된 바이너리(이미지 등) 파일 쓰기 */
    async putBase64File(path, base64Content, { message } = {}) {
      const { data } = await request(`${base}/contents/${safeContentsPath(path)}`, {
        method: 'PUT',
        body: JSON.stringify({
          message: message || `upload ${path}`,
          content: base64Content,
        }),
      })
      return data
    },

    /**
     * 사진 파일을 원본 그대로 받아서 화면용 주소(blob:)로 만들어요.
     * base64로 받는 것보다 데이터가 약 25% 작고, 1MB가 넘는 사진도 받을 수 있어요.
     */
    async getImageUrl(path) {
      const res = await rawFetch(`${base}/contents/${safeContentsPath(path)}`, {
        headers: { Accept: 'application/vnd.github.raw' },
      })
      if (res.status === 404) return null
      if (!res.ok) throw new GitHubError(friendlyMessage(res.status), res.status)
      const blob = await res.blob()
      return URL.createObjectURL(blob)
    },

    /**
     * 폴더 안의 JSON 파일들을 요청 한 번에 내용까지 전부 받아요 (GitHub GraphQL).
     * 결과: [{ name, sha, json }] / 폴더가 없으면 []
     * 안 되는 토큰이거나 실패하면 예외 → 부르는 쪽에서 예전 방식으로 받아요.
     */
    async listJsonFiles(path) {
      const query = `query($owner:String!,$name:String!,$expr:String!){
        repository(owner:$owner,name:$name){
          object(expression:$expr){ ... on Tree { entries { name type oid object { ... on Blob { text isTruncated } } } } }
        }
      }`
      const res = await rawFetch('/graphql', {
        method: 'POST',
        retry: true, // 읽기 전용이라 다시 시도해도 괜찮아요
        body: JSON.stringify({ query, variables: { owner, name: repo, expr: `HEAD:${path}` } }),
      })
      let body = null
      try { body = await res.json() } catch (_) { /* */ }
      if (!res.ok || body?.errors?.length) {
        throw new GitHubError(body?.errors?.[0]?.message || friendlyMessage(res.status, body?.message), res.status)
      }
      const tree = body?.data?.repository?.object
      if (!tree?.entries) return []
      return tree.entries
        .filter((e) => e.type === 'blob' && e.name.endsWith('.json'))
        .map((e) => {
          const text = e.object?.text
          if (text == null || e.object?.isTruncated) return { name: e.name, sha: e.oid, json: undefined } // 너무 크면 따로 받기
          try { return { name: e.name, sha: e.oid, json: JSON.parse(text) } } catch (_) { return { name: e.name, sha: e.oid, json: undefined } }
        })
    },

    /** base64로 인코딩된 바이너리 파일 읽기 (data URL 조합용) */
    async getBase64File(path) {
      const { status, data } = await request(`${base}/contents/${safeContentsPath(path)}`)
      if (status === 404 || !data) return null
      return data.content.replace(/\n/g, '')
    },

    /** 폴더 목록 조회. 없으면 빈 배열 */
    async listDir(path) {
      // 새 글을 쓴 직후에도 목록이 바로 반영되도록 브라우저 캐시를 매번 재검증해요.
      const { status, data } = await request(`${base}/contents/${safeContentsPath(path)}`, { cache: 'no-cache' })
      if (status === 404 || !data) return []
      return Array.isArray(data) ? data : [data]
    },

    /** 파일 삭제 */
    async deleteFile(path, sha, { message } = {}) {
      await request(`${base}/contents/${safeContentsPath(path)}`, {
        method: 'DELETE',
        body: JSON.stringify({
          message: message || `delete ${path}`,
          sha,
        }),
      })
    },
  }
}

export { GitHubError }
