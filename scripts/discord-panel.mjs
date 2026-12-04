// 절절봇 안내 메시지를 디스코드 채널에 올리거나, 참가 신청을 열고 닫습니다.
// 사이트 관리자 비밀번호로 로그인해서 Worker에 요청합니다.
//
//   $env:ADMIN_PASSCODE="..."; node scripts/discord-panel.mjs apply   # 참가 신청 채널에 [참가 신청] 올리기 (신청 열림)
//   $env:ADMIN_PASSCODE="..."; node scripts/discord-panel.mjs ticket  # 문의 채널에 [문의하기] 올리기
//   $env:ADMIN_PASSCODE="..."; node scripts/discord-panel.mjs close   # 참가 신청 닫기
//   $env:ADMIN_PASSCODE="..."; node scripts/discord-panel.mjs open    # 참가 신청 다시 열기

const WORKER_BASE = "https://api.zzp-craft-cup.workers.dev";
const CHANNELS = {
  apply: "1578221859441352719",  // 참가 신청 채널
  ticket: "1578221859441352717", // 문의 채널
};

const what = process.argv[2];
if (!["apply", "ticket", "open", "close"].includes(what)) {
  console.error("사용법: node scripts/discord-panel.mjs apply|ticket|open|close");
  process.exit(1);
}
const passcode = process.env.ADMIN_PASSCODE;
if (!passcode) {
  console.error("ADMIN_PASSCODE 환경변수에 관리자 비밀번호를 넣어 주세요.");
  process.exit(1);
}

const login = await fetch(WORKER_BASE + "/login", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ passcode }),
}).then((r) => r.json());
if (!login.ok) {
  console.error("로그인 실패: 비밀번호를 확인해 주세요.");
  process.exit(1);
}

const [path, body] = what === "open" || what === "close"
  ? ["/discord/apply-open", { token: login.token, open: what === "open" }]
  : ["/discord/panel", { token: login.token, channelId: CHANNELS[what], kind: what }];

const res = await fetch(WORKER_BASE + path, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
}).then((r) => r.json()).catch((e) => ({ ok: false, error: e.message }));

console.log(res.ok ? "완료" : "실패: " + res.error);
process.exit(res.ok ? 0 : 1);
