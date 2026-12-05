# 텔레그램 일상 비서 봇 연동 가이드

일상탭의 **날씨 · 주식 · AI 브리핑 · 어린이집 일정 · 어린이집 식단**을 텔레그램에서 명령어/버튼으로 즉시 조회하고, **매일 아침 자동 발송**까지 받기 위한 설정 가이드입니다. (약 5분 소요)

---

## 1단계: 텔레그램 봇 생성 (Bot Token 발급)
1. 텔레그램에서 **`@BotFather`** 검색 후 대화 시작
2. `/newbot` 입력
3. 봇 표시 이름 입력 (예: `최가네 일상비서`)
4. 봇 아이디 입력 — 반드시 `bot`으로 끝나야 함 (예: `choi_house_daily_bot`)
5. 발급된 **HTTP API Token** 복사 (예: `1234567890:AAHxxxx...`)

---

## 2단계: Supabase 테이블 추가 (관심종목 저장용)
1. **Supabase Dashboard → SQL Editor** 접속
2. 아래 SQL 실행 (`secretary_watchlist` 테이블 생성):

```sql
CREATE TABLE IF NOT EXISTS public.secretary_watchlist (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  symbol TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.secretary_watchlist ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow all on secretary_watchlist" ON public.secretary_watchlist;
CREATE POLICY "Allow all on secretary_watchlist"
  ON public.secretary_watchlist
  FOR ALL
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);
```

---

## 3단계: `telegram-bot` Edge Function 배포
1. **Supabase Dashboard → Edge Functions**에서 새 함수 `telegram-bot` 생성 후 `supabase/functions/telegram-bot/index.ts` 내용 붙여넣기 (또는 CLI 사용 시 아래 명령 실행):
   ```bash
   supabase functions deploy telegram-bot --no-verify-jwt
   ```
2. ⚠️ **중요**: 텔레그램 Webhook 요청에는 Supabase JWT 헤더가 없으므로, Dashboard → Edge Functions → `telegram-bot` → **Details(설정)**에서 **"Verify JWT with legacy secret"을 반드시 OFF(비활성화)** 해주세요.

---

## 4단계: Supabase Secret(환경변수) 등록
**Supabase Dashboard → Edge Functions → Secrets**에 아래 2개를 추가합니다:

| Secret 이름 | 값 | 설명 |
|---|---|---|
| `TELEGRAM_BOT_TOKEN` | 1단계에서 발급받은 봇 토큰 | 텔레그램 발송용 |
| `TELEGRAM_ALLOWED_CHAT_IDS` | 본인 Chat ID (가족 추가 시 쉼표 구분: `12345,67890`) | 허용된 사용자 외 차단 & 아침 자동 발송 대상 |

> 💡 **내 Chat ID 쉽게 확인하는 법**:
> 처음에는 `TELEGRAM_BOT_TOKEN`만 등록하고 5단계(Webhook 연결)를 마친 뒤, 텔레그램에서 내 봇에게 아무 메시지나 보내면 봇이 바로 **`내 Telegram Chat ID: 123456789`** 를 답장해 줍니다! 그 숫자를 `TELEGRAM_ALLOWED_CHAT_IDS`에 등록하면 완료됩니다.

---

## 5단계: 텔레그램 Webhook 연결 (브라우저 주소창에서 1회 실행)
아래 URL에서 `<봇토큰>` 부분만 본인 토큰으로 바꾼 뒤 브라우저 주소창에 입력해 접속하세요:

```text
https://api.telegram.org/bot<봇토큰>/setWebhook?url=https://jhmsrstydibdfsmjdrdf.supabase.co/functions/v1/telegram-bot
```

화면에 `{"ok":true,"result":true,"description":"Webhook was set"}`가 뜨면 연동 완료입니다!

---

## 사용 가능한 명령어 (하단 간편 버튼도 자동 표시됨)
- `/날씨` (또는 `날씨`) — 충남 아산시 실시간 기온, 강수확률, 미세먼지, 자외선, 내일 예보
- `/주식` — 코스피·코스닥·나스닥·S&P500·원/달러 환율 + 내 관심종목 시세
- `/주식 삼성전자`, `/주식 TSLA`, `/주식 005930` — 국내/미국 개별 종목 실시간 시세
- `/관심추가 삼성전자` · `/관심삭제 삼성전자` — 관심종목 추가/삭제
- `/브리핑` — 오늘의 AI 종합 브리핑 (날씨 + 일정 + 식단 + 경제 요약)
- `/일정` — 오늘~2주간 어린이집 · 일상 일정
- `/식단` (또는 `/식단 내일`) — 어린이집 점심/간식 & 저녁 추천 메뉴
- `/메뉴` — 명령어 안내 및 간편 버튼 다시 띄우기

---

## 매일 아침 자동 발송 시간 변경 방법
현재 `.github/workflows/daily-secretary-briefing.yml`에서 매일 **한국시간 새벽 6시 50분**에 브리핑을 새로고침하고 바로 텔레그램으로 아침 요약 메시지를 자동 발송하도록 연결되어 있습니다.
- 시간 변경을 원하시면 `.github/workflows/daily-secretary-briefing.yml`의 `cron` 값만 수정하면 됩니다 (UTC 기준 = 한국시간 - 9시간).
  - 예: 오전 7시 00분 → `'0 22 * * *'`
  - 예: 오전 7시 30분 → `'30 22 * * *'`
  - 예: 오전 8시 00분 → `'0 23 * * *'`
- 테스트 발송: GitHub 저장소 → **Actions** 탭 → **Daily Secretary Briefing (06:50 KST)** → **Run workflow** 버튼 클릭!
