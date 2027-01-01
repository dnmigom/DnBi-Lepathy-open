// 이 파일 하나만 바꾸면 사이트 이름과, 화면 곳곳에 쓰이는 "일지"라는 단어가
// 로고/브라우저 탭 제목/각종 안내 문구에 모두 반영됩니다.

// 배포하기 전에 원하는 이름으로 바꿔주세요. (예: '우리들의 일지', '민지요한 다이어리' 등)
export const SITE_TITLE = '단비레파시'

// ── 일기 데이터가 저장된 비공개 저장소 ──
// 여기에 적어두면 로그인 화면에서 토큰만 입력하면 돼요.
// 비워두면('') 예전처럼 로그인할 때 소유자 아이디와 저장소 이름도 직접 입력해요.
export const DATA_OWNER = 'dnmigom'
export const DATA_REPO = 'DnBi-Lepathy'

// 전날 이 시각(시) 이후에 쓴 텔레파시는 다음 날 화면 아래쪽 '어젯밤' 칸에도 보여줘요. (0이면 끄기)
export const LATE_NIGHT_FROM_HOUR = 22

// ── 맨 위 로고 이미지 ──
// 1) 로고 파일을 프로젝트의 public 폴더에 넣어요. (예: public/logo.png)
// 2) 아래 LOGO_IMAGE에 파일 이름을 적어요. (예: 'logo.png')
// 비워두면('') 지금처럼 SITE_TITLE 글자가 보여요. 그림을 못 불러오면 자동으로 글자로 돌아가요.
export const LOGO_IMAGE = 'logo.png'
// 로고 높이(px). 너비는 그림 비율에 맞춰 자동이에요.
export const LOGO_HEIGHT = 180 // PC
export const LOGO_HEIGHT_MOBILE = 180 // 모바일

// "일지"라는 단어를 "일기", "다이어리" 등 다른 말로 바꾸고 싶다면 여기만 바꾸면 돼요.
// 예: '일기' 로 바꾸면 "OO의 일지" → "OO의 일기" 처럼 화면 문구가 전부 바뀝니다.
// 참고: 조사(이/가, 을/를 등)는 자동으로 안 바뀌니, 받침 유무가 크게 다른 단어로
// 바꾸면 문구가 살짝 어색해질 수 있어요. ('일지'/'일기'/'다이어리'는 문제없어요)
export const DIARY_WORD = '텔레파시'

// ── 스레드(하루에 여러 글) 보기 설정 ──
// 한 사람이 같은 날 여러 번 쓴 글을 어떤 순서로 이어 붙일지. false = 먼저 쓴 글이 위, true = 최근 글이 위
export const THREAD_NEWEST_FIRST = true

// 본문을 접었을 때 보여줄 미리보기 높이(px). 이보다 짧은 글은 접기 버튼이 아예 안 나와요.
export const PREVIEW_HEIGHT_PX = 160

// 한 번도 접거나 펼친 적 없는 글/댓글의 처음 상태. (한 번 누르면 그 뒤로는 마지막 상태를 기억해요)
export const DEFAULT_BODY_OPEN = true
export const DEFAULT_COMMENTS_OPEN = false
// 일기 아래에 이어 단 '타래'(하위 일기)를 처음에 펼쳐 둘지 (한 번 접거나 펼치면 그 상태를 기억해요)
export const DEFAULT_REPLIES_OPEN = true
