// 디스코드 봇이 보내는 모든 문구.
// ⚠ 전부 초안입니다. 운영진 승인 전에는 배포하지 마세요.
// 문구만 바꿀 때는 이 파일만 고치면 됩니다.

export const COPY = {
  // 신청 채널에 고정해 둘 안내 메시지
  panel: {
    title: "절크컵 S2 참가 신청",
    body: "아래 버튼을 눌러 참가 신청을 시작하세요.\n신청은 팀장이 대표로 진행합니다.",
    button: "참가 신청",
  },

  // [참가 신청]을 누른 사람에게만 보이는 안내 (동의 단계)
  notice: {
    body:
      "**신청 전에 꼭 확인하세요**\n\n" +
      "🎮 계정 레벨 **50 이상**\n" +
      "👤 한 선수는 **한 팀에만**, **본인 계정**으로 참가\n" +
      "🔒 대진 확정 전까지 **선수 변경 가능**\n" +
      "🚫 팀명·닉네임에 **욕설·선정·비하 표현 금지**\n" +
      "📺 경기 화면·참가 정보 **방송 송출**\n\n" +
      "신청을 완료하면 공식 규정과 공지 및 방송 송출에 동의한 것으로 봐요. 참가 전 반드시 규정을 꼼꼼히 확인해 주세요.",
    agree: "확인했어요",
  },

  // 동의 후 신청서 링크
  link: {
    body: "신청서는 30분 동안 열 수 있어요. 시간이 지나면 다시 [참가 신청]을 눌러 주세요.",
    button: "신청서 작성",
  },

  closed: "지금은 참가 신청 기간이 아니에요.",
  alreadyApproved: "이미 참가가 확정된 팀의 팀장이에요. 팀 채널을 확인해 주세요.",

  // 운영진 검토 채널 카드
  review: {
    title: (name) => `신청 · ${name}`,
    captain: "신청자",
    emblem: "엠블럼",
    emblemNo: (id) => `${Number(id)}번`,
    edited: "수정된 신청서",
    approve: "확정",
    reject: "반려",
    approvedBy: (who, teamNo) => `확정됨 · ${who} · ${teamNo}번 팀`,
    rejectedBy: (who, reason) => `반려됨 · ${who}\n사유: ${reason}`,
    reasonTitle: "반려 사유",
    reasonLabel: "팀장에게 전달돼요",
    staffOnly: "운영진만 누를 수 있어요.",
    notPending: "이미 처리된 신청이에요.",
    full: "참가팀 64팀이 모두 찼어요.",
    autoClosedFull: "참가팀 64팀이 모두 확정돼서 참가 신청을 닫았어요.",
    autoClosedTime: "신청 마감 시각이 지나서 참가 신청을 닫았어요. 검토 중인 신청서는 그대로 확정·반려할 수 있어요.",
    failed: (msg) => `처리 중 문제가 생겼어요: ${msg}`,
    del: "팀 삭제",
    delAsk: (name) => `**${name}** 팀을 지울까요?\n팀 역할·팀 채널·이 카드·사이트 참가팀에서 모두 빠지고, 되돌릴 수 없어요.`,
    delConfirm: "삭제",
    deleting: "지우는 중…",
    deleted: (name) => `**${name}** 팀을 지웠어요.`,
    delAfterDraw: "대진 추첨 뒤에는 팀을 지울 수 없어요.",
  },

  // 팀장에게 보내는 DM
  dm: {
    rejected: (name, reason) => `**${name}** 참가 신청이 반려됐어요.\n사유: ${reason}\n수정해서 다시 신청할 수 있어요.`,
  },

  // 팀 채널 첫 메시지
  team: {
    welcome: (captainId, name) =>
      `<@${captainId}> **${name}** 팀 채널이에요.\n아래 [팀원 추가]로 팀원을 이 채널에 초대하세요.`,
    add: "팀원 추가",
    remove: "팀원 빼기",
    captainOnly: "팀장과 운영진만 누를 수 있어요.",
    pickAdd: "추가할 팀원을 고르세요. (서버에 들어와 있는 사람만 보여요)",
    pickRemove: "뺄 팀원을 고르세요.",
    pickPlaceholder: "선택",
    // 확정된 팀장과 [팀원 추가]로 들어온 사람에게 자동으로 주는 서버 역할 (이 이름 그대로 있어야 함)
    participantRole: "🎮 참가자",
    mapAsk: "누가 어느 선수인지 골라 주세요. 서버 닉네임이 [팀명] 게임닉으로 바뀌어요.",
    mapPlaceholder: (name) => `${name} = ?`,
    added: (ids) => `${ids.map((i) => `<@${i}>`).join(" ")} 님이 팀에 들어왔어요.`,
    removed: (ids) => `${ids.map((i) => `<@${i}>`).join(" ")} 님을 팀에서 뺐어요.`,
    mapped: (userId, nick) => `<@${userId}> = ${nick}`,
  },

  // 경기 채널 (운영진 앱 관리 채널의 관리 메시지)
  match: {
    panelTitle: "경기 채널 관리",
    panelBody: "라운드별로 경기 채널을 열고 정리해요.\n채널마다 두 팀과 운영진만 들어갈 수 있어요.",
    open: (round) => `${round} 열기`,
    clean: (round) => `${round} 정리`,
    openAsk: (round) => `**${round}** 경기 채널을 열까요?\n상대가 정해진 경기만 만들고, 이미 있는 채널은 건너뛰어요.`,
    cleanAsk: (round) => `**${round}** 경기 채널을 모두 지울까요? 되돌릴 수 없어요.`,
    openGo: "열기",
    cleanGo: "지우기",
    working: "처리 중…",
    notDrawn: "아직 대진 추첨 전이에요.",
    progress: (round, done, total) => `${round} 경기 채널 만드는 중… ${done}/${total}`,
    opened: (round, n, waiting, noRole) =>
      `**${round}** 경기 채널 ${n}개가 열려 있어요.` +
      (waiting ? `\n상대가 아직 안 정해진 ${waiting}경기는 결과가 나온 뒤 다시 누르면 만들어요.` : "") +
      (noRole.length ? `\n봇으로 확정되지 않아 역할이 없는 팀: ${noRole.join(", ")} (채널에 직접 초대해 주세요)` : ""),
    cleaning: (round, n) => `${round} 경기 채널 지우는 중… ${n}개`,
    cleaned: (round, n) => `**${round}** 경기 채널 ${n}개를 지웠어요.`,
    failed: (msg) => `처리 중 문제가 생겼어요: ${msg}\n다시 누르면 이어서 해요.`,
    // 경기 채널 첫 메시지
    title: (round, no) => `${round} ${no}경기`,
    body: (round, a, b, period) =>
      `**${a}** vs **${b}**` + (period ? `\n${round} 진행 기간: ${period}` : "") +
      "\n\n매치 관련 안내 및 진행 상황 체크를 위한 매치 팀 방입니다.\n각 팀 팀장님들은 이 방을 통해 경기 진행 일정 조율해 주시면 됩니다." +
      "\n일정이 정해지면 아래 [일정 등록]으로 올리고, 상대 팀장님이 [확인]을 누르면 확정돼요.",
    // 8강·4강·결승 경기 채널 첫 메시지 (방송 당일 라이브로 순서대로 진행, 일정 등록 없음)
    liveBody: (round, a, b, day) =>
      `**${a}** vs **${b}**` + (day ? `\n${round} 경기일: ${day}` : "") +
      "\n\n매치 관련 안내 및 진행 상황 체크를 위한 매치 팀 방입니다." +
      "\n8강부터 결승까지는 방송 당일 라이브로 순서대로 진행됩니다." +
      "\n진행 순서와 경기 안내는 이 방을 통해 드리겠습니다.",
    liveNoSched: "8강부터는 방송 당일 라이브로 진행돼서 일정 등록이 없어요.",
    // 맵·시드 / 일정
    seed: (map, first, second) => `🗺️ 맵 **${map}**\n\n1번 시드 : ${first}\n2번 시드 : ${second}`,
    schedButton: "일정 등록",
    schedSet: (when) => `📅 경기 일정: **${when}**`,
    schedCleared: "📅 경기 일정이 지워졌어요.",
    modalTitle: "경기 일정 등록",
    dateLabel: "날짜 (예: 12/13)",
    timeLabel: "시간 (예: 21:00)",
    badWhen: "날짜나 시간을 알아볼 수 없어요. 예: 12/13, 21:00",
    captainOnly: "두 팀 팀장님과 운영진만 일정을 등록할 수 있어요.",
    otherCaptain: "상대 팀 팀장님(또는 운영진)이 확인해 주세요.",
    stale: "새 일정 제안이 있어요. 가장 최근 제안의 [확인]을 눌러 주세요.",
    gone: "이 경기 채널 정보가 없어요. 운영진에게 알려 주세요.",
    proposed: (by, when, pings) =>
      `**${by}** 팀이 경기 일정을 제안했어요: **${when}**\n${pings.map((id) => `<@${id}>`).join(" ")} 괜찮으면 [확인]을 눌러 주세요.`.trim(),
    confirm: "확인",
    confirmed: (when, who) => `✅ 경기 일정 확정: **${when}** (확인: ${who})`,
    remind: (time) => `⏰ 경기 시작 30분 전이에요. (${time} 시작)`,
  },

  // 운영진 안내 글: /안내 로 쓰고, 봇 메시지 우클릭 > 앱 > 안내 수정 으로 고침
  ann: {
    cmd: "안내",
    cmdDesc: "봇 이름으로 이 채널에 안내 글을 올려요",
    editCmd: "안내 수정",
    newTitle: "안내 글 쓰기",
    editTitle: "안내 글 고치기",
    fTitle: "제목",
    fBody: "내용",
    fColor: "왼쪽 줄 색 (비우면 초록)",
    fColorHint: "초록 노랑 빨강 파랑 보라 주황 검정 회색 또는 #39d15a",
    fImage: "아래에 붙일 이미지 주소",
    fContent: "박스 위에 보낼 말 (멘션 가능)",
    fContentHint: "@everyone 처럼 알림이 필요할 때만",
    posted: "올렸어요. 고칠 때는 메시지 우클릭 > 앱 > 안내 수정",
    edited: "고쳤어요.",
    notBot: "봇이 올린 메시지만 고칠 수 있어요.",
    noEmbed: "안내 박스가 없는 메시지예요.",
    badColor: "색은 초록·노랑·빨강·파랑·보라·주황·검정·회색 중 하나나 #39d15a 같은 색 코드로 적어 주세요.",
    badImage: "이미지 주소는 https:// 로 시작해야 해요.",
    failed: (m) => `올리지 못했어요: ${m}`,
    repostCmd: "새로 올리기",
    renewTitle: "고쳐서 새로 올리기",
    reposted: "맨 아래에 새로 올리고 예전 메시지는 지웠어요.",
  },

  // 문의 티켓 —안내·첫 메시지·버튼은 S1 티켓봇 문구 그대로
  faq: {
    panelTitle: "📖 자주 묻는 질문",
    panelBody: "참가 신청부터 경기 진행, 상금까지\n자주 물어보시는 질문을 모아 정리했어요.\n\n아래 버튼을 누르면\n궁금한 질문만 쏙쏙 골라 보실 수 있습니다!",
    open: "FAQ 보기",
    openEmoji: "➡️",
    pick: "궁금한 질문을 골라 주세요.",
    placeholder: "질문 고르기",
    none: "아직 등록된 질문이 없어요.",
    site: "사이트에서 전체 보기",
  },

  ticket: {
    panelTitle: "❓ 절크컵 문의",
    panelBody:
      "참가 및 진행과 관련해 문의사항이 있다면\n아래 버튼을 눌러 문의 티켓을 생성해 주세요.\n\n" +
      "규정 관련 질문 · 참가 정보 변경 · 경기 진행 문의 등\n확인 후 빠르게 답변드리겠습니다.",
    open: "문의하기",
    openEmoji: "💬",
    welcomeTitle: "💬 문의가 있으신가요?",
    welcomeBody:
      "문의하실 내용을 이 채널에 남겨주세요.\n확인 후 답변드리겠습니다.\n\n" +
      "추가로 전달할 내용이 있다면 이어서 남겨주셔도 됩니다.",
    // 방이 열릴 때 알림용 멘션 (본문 위 한 줄)
    welcomePing: (userId, staffRoleId) => `<@${userId}>` + (staffRoleId ? ` <@&${staffRoleId}>` : ""),
    // ↓ 초안 (S1에 없던 문구)
    opened: (channelId) => `문의방이 열렸어요 → <#${channelId}>`,
    already: (channelId) => `이미 열린 문의방이 있어요 → <#${channelId}>`,
  },
};
