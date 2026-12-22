// 공통 유틸 함수 모음 (접대비 docs/js/common.js 구조를 재사용/축소)

// ===== Supabase 클라이언트 =====
window.getSupabaseClient = function () {
  var cfg = window.APP_CONFIG;
  if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) return null;
  if (!window._supabaseClient) {
    window._supabaseClient = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  }
  return window._supabaseClient;
};

// 회계 데이터는 접대비와 달리 과거 월 백필이 필요할 수 있어 하한선을 넉넉히 잡습니다.
window.MIN_YEARMONTH = "2024-01";

window.generateYearMonths = function (back, forward) {
  back = back == null ? 36 : back;
  forward = forward == null ? 1 : forward;
  var now = new Date();
  var list = [];
  for (var i = -back; i <= forward; i++) {
    var d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    var ym = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
    if (ym < window.MIN_YEARMONTH) continue;
    list.push(ym);
  }
  return list.reverse();
};

window.defaultYearMonth = function () {
  var now = new Date();
  var d = new Date(now.getFullYear(), now.getMonth() - 1, 1); // 전월
  var ym = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  return ym < window.MIN_YEARMONTH ? window.MIN_YEARMONTH : ym;
};

// 미제출 체크리스트용: 전월 기준 최근 n개월(오름차순) - 이미 마감되었어야 할 달만 대상으로 함
window.recentYearMonths = function (n) {
  var end = window.defaultYearMonth();
  var parts = end.split("-");
  var y = Number(parts[0]), m = Number(parts[1]);
  var list = [];
  for (var i = n - 1; i >= 0; i--) {
    var d = new Date(y, m - 1 - i, 1);
    list.push(d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"));
  }
  return list;
};

// 마감되지 않은 월만 추린 목록 - 입력 화면의 년월 선택지에 씁니다.
// 마감월은 골라도 서버(submit_statement)가 막으므로, 목록에 남겨두면 "왜 안 되지"라는
// 혼선만 생깁니다. 아예 보이지 않게 합니다.
//   keepYm: 지금 그 달을 보고 있는 경우. 목록에서 빼버리면 select가 엉뚱한 값을 가리키게
//           되므로 예외적으로 남겨둡니다(호출측에서 "마감됨" 표시를 붙입니다).
// ※ 관리자 화면(app-admin.js)은 마감 해제를 해야 하므로 이 함수를 쓰지 않습니다.
// ※ closedMonths 조회가 실패하면 빈 배열이 넘어와 전체 월이 보입니다. 표시만 관대해질 뿐
//    실제 차단은 서버에서 다시 하므로 안전합니다.
window.openYearMonths = function (closedMonths, keepYm) {
  var closed = closedMonths || [];
  return window.generateYearMonths().filter(function (ym) {
    return closed.indexOf(ym) === -1 || ym === keepYm;
  });
};

// ===== 월 마감 여부 조회 (공개 RPC) =====
// 실패 시 빈 배열 반환 - 실제 마감 강제는 서버(submit_statement RPC)에서도 다시 검사합니다.
window.fetchClosedMonths = function () {
  var client = window.getSupabaseClient();
  if (!client) return Promise.resolve([]);
  return client.rpc("get_closed_months", {}).then(function (res) {
    return (res.data || []);
  }).catch(function () {
    return [];
  });
};

// ===== 법인 라벨 (ko 값을 저장/조회 기준으로 쓰고, 화면 표시만 언어별로 바꿈) =====
function findByKo(list, koValue) {
  for (var i = 0; i < list.length; i++) {
    if (list[i].ko === koValue) return list[i];
  }
  return null;
}
// 화면 표기만 ko값과 다르게 하고 싶으면 config.js 항목에 koLabel을 넣습니다
// (예: DB 저장값은 "충칭", 본사 양식 표기는 "중경").
function pickLabel(item, lang) {
  lang = lang || getLang();
  if (lang === "ko" && item.koLabel) return item.koLabel;
  return item[lang] || item.koLabel || item.ko;
}
window.corpLabel = function (koValue, lang) {
  var item = findByKo(window.APP_CONFIG.CORPORATIONS, koValue);
  if (!item) return koValue;
  return pickLabel(item, lang);
};
window.officeLabel = function (koValue, lang) {
  var item = findByKo(window.APP_CONFIG.OFFICES, koValue);
  if (!item) return koValue;
  return pickLabel(item, lang);
};

// ===== 금액 입력 천단위 콤마 =====
// <input type="number">는 "1,000" 같은 콤마를 값으로 받지 못합니다(브라우저가 값을 통째로 버림).
// 그래서 금액 칸은 type="text" + inputmode="decimal"로 두고 여기서 직접 콤마를 넣습니다.
// ⚠ 화면에 보이는 값에는 콤마가 섞여 있으므로, 저장/전송/계산 전에는 **반드시** parseAmount()로
//   콤마를 벗겨낸 뒤 Number()로 변환하세요.
window.parseAmount = function (v) {
  if (v == null) return "";
  return String(v).replace(/,/g, "").trim();
};

window.formatAmount = function (v) {
  var s = window.parseAmount(v);
  if (s === "") return "";
  var neg = s.charAt(0) === "-";
  s = s.replace(/[^\d.]/g, "");                 // 숫자와 소수점만 남김
  var dot = s.indexOf(".");
  var intPart = dot === -1 ? s : s.slice(0, dot);
  var decPart = dot === -1 ? null : s.slice(dot + 1).replace(/\./g, "");
  intPart = intPart.replace(/^0+(?=\d)/, "");   // 앞자리 0 제거 (단 "0" 자체는 유지)
  var out = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  if (decPart !== null) out += "." + decPart;   // 입력 도중의 "12." 상태도 그대로 허용
  return neg ? "-" + out : out;
};

// 입력 중에 콤마를 다시 그리면 커서가 맨 뒤로 튑니다. 커서 앞의 "숫자 개수"를 세어두고
// 다시 그린 뒤 같은 개수 위치로 되돌려서 타이핑이 끊기지 않게 합니다.
window.formatAmountInput = function (el) {
  var before = el.value;
  var after = window.formatAmount(before);
  if (after === before) return;
  var pos = el.selectionStart == null ? before.length : el.selectionStart;
  var kept = (before.slice(0, pos).match(/[\d.\-]/g) || []).length;
  el.value = after;
  var i = 0, seen = 0;
  while (i < after.length && seen < kept) {
    if (/[\d.\-]/.test(after.charAt(i))) seen++;
    i++;
  }
  try { el.setSelectionRange(i, i); } catch (e) { /* type=text 아닌 경우 무시 */ }
};

// ===== 계산공식 (阶段一 · 财务报表自动计算 方案 v5) =====
// acct_accounts.formula 에 저장된 "[BS-L18]-[BS-L19]" 형태의 가감식을 해석합니다.
// 괄호·곱셈은 지원하지 않습니다 — 재무제표 합계행은 전부 가감식이고, 문법을 좁게 잡아야
// 관리화면에서 공식을 잘못 입력할 여지가 없습니다.
// ⚠ 여기 계산 결과는 어디까지나 **화면 미리보기**입니다. 저장값은 서버(acct_eval_formulas)가
//   같은 공식으로 다시 계산한 값입니다. 둘이 어긋나면 서버 쪽이 정답입니다.
window.parseFormula = function (formula) {
  var terms = [];
  var re = /([+-]?)\s*\[([^\]]+)\]/g;
  var m;
  while ((m = re.exec(formula)) !== null) {
    terms.push({ sign: m[1] === "-" ? -1 : 1, code: m[2] });
  }
  return terms;
};

// 공식행을 "참조가 먼저, 참조하는 쪽이 나중" 순서로 정렬해 둡니다(위상정렬).
// 예: BS-L20(=L18-L19) 이 BS-L23(=L20+L21+L22) 보다 먼저 계산돼야 한 번에 끝납니다.
window.buildFormulaPlan = function (accounts, statementType) {
  var rows = accounts.filter(function (a) {
    return a.statementType === statementType && a.formula;
  });
  var byCode = {};
  rows.forEach(function (a) { byCode[a.code] = a; });

  var depth = {};
  var visiting = {};
  function depthOf(code) {
    if (!byCode[code]) return 0;              // 명세행(=잎)
    if (depth[code] != null) return depth[code];
    if (visiting[code]) return 0;             // 순환참조 방어 — 공식 오입력 시 무한재귀 방지
    visiting[code] = true;
    var d = 0;
    window.parseFormula(byCode[code].formula).forEach(function (term) {
      d = Math.max(d, depthOf(term.code) + 1);
    });
    visiting[code] = false;
    depth[code] = d;
    return d;
  }

  return rows.map(function (a) {
    return { code: a.code, formula: a.formula, terms: window.parseFormula(a.formula), depth: depthOf(a.code) };
  }).sort(function (x, y) { return x.depth - y.depth; });
};

// values: { 계정코드: 숫자 }. 공식행 값을 채워 넣은 뒤 같은 객체를 돌려줍니다.
window.evalFormulas = function (plan, values) {
  plan.forEach(function (row) {
    var sum = 0;
    row.terms.forEach(function (term) {
      sum += term.sign * (Number(values[term.code]) || 0);
    });
    values[row.code] = sum;
  });
  return values;
};

// ===== localStorage 임시저장 (지점+제표 종류별로 draft 분리) =====
// ⚠ 임시저장은 이 브라우저(localStorage)에만 남습니다. 다른 PC/브라우저나 시크릿 창에서는
//   보이지 않고, 브라우저 데이터를 지우면 함께 사라집니다. 서버에 남는 건 "제출"뿐입니다.
window.formatSavedAt = function (iso) {
  var d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  function p(n) { return String(n).padStart(2, "0"); }
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) +
    " " + p(d.getHours()) + ":" + p(d.getMinutes());
};
window.draftKey = function (corp, office, yearmonth, submitter, statementType) {
  return "draft::" + corp + "::" + office + "::" + yearmonth + "::" + (submitter || "") + "::" + statementType;
};
window.saveDraft = function (key, data) {
  data._savedAt = new Date().toISOString();
  localStorage.setItem(key, JSON.stringify(data));
  return data._savedAt;
};
window.loadDraft = function (key) {
  var raw = localStorage.getItem(key);
  return raw ? JSON.parse(raw) : null;
};
window.clearDraft = function (key) {
  localStorage.removeItem(key);
};

// ===== 세션 컨텍스트 (법인/년월/담당자/접근키/역할) =====
// 접근키는 로그인 유지 목적으로만 sessionStorage에 두고(탭 닫으면 사라짐), localStorage에는 저장하지 않습니다.
window.saveContext = function (ctx) {
  sessionStorage.setItem("acctContext", JSON.stringify(ctx));
};
window.loadContext = function () {
  var raw = sessionStorage.getItem("acctContext");
  return raw ? JSON.parse(raw) : null;
};
window.clearContext = function () {
  sessionStorage.removeItem("acctContext");
};

// ===== 재무제표 업로드 템플릿 내보내기/가져오기 =====
// 컬럼: [계정코드, 계정과목명, 금액(CNY)] - 업로드 시 계정코드로 매칭하고 이름은 참고용입니다.
// 5번째 열(계산공식)은 **설명용**입니다. parseStatementFile()은 0/1/2번 열만 읽으므로
// 공식 열이 있든 없든 업로드 동작은 똑같습니다 (구버전 양식으로 올려도 그대로 동작).
window.buildStatementTemplate = function (accounts, statementType, lang) {
  var header = [t("colAccount") + " Code", t("colAccount"), t("colAmountCny"), t("colLineNo"), t("colFormula")];
  var aoa = [header];
  accounts
    .filter(function (a) { return a.statementType === statementType; })
    .forEach(function (a) {
      aoa.push([a.code, lang === "zh" ? a.nameZh : a.nameKo, "", a.lineNo || "",
        a.formula ? t("templateAutoHint") + " " + a.formula : ""]);
    });
  var ws = XLSX.utils.aoa_to_sheet(aoa);
  ws["!cols"] = [{ wch: 12 }, { wch: 26 }, { wch: 16 }, { wch: 8 }, { wch: 46 }];
  var wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, statementType);
  return wb;
};
window.downloadWorkbook = function (wb, filename) {
  XLSX.writeFile(wb, filename);
};

// 업로드 파일 파싱: 위치 기준(0=코드, 1=이름(무시), 2=금액)으로 읽어 {accountCode, amountCny} 배열 반환
window.parseStatementFile = function (file) {
  return file.arrayBuffer().then(function (buf) {
    var wb = XLSX.read(buf, { type: "array" });
    var ws = wb.Sheets[wb.SheetNames[0]];
    var aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
    var rows = [];
    for (var i = 1; i < aoa.length; i++) {
      var r = aoa[i];
      if (!r || !r[0]) continue;
      if (r[2] === undefined || r[2] === "") continue;
      rows.push({ accountCode: String(r[0]).trim(), amountCny: Number(r[2]) || 0 });
    }
    return rows;
  });
};

// ===== 계정과목(COA) 관리자 엑셀 내보내기/가져오기 =====
// ⚠ formula 열을 반드시 포함시킵니다. 이 엑셀을 그대로 되올리면 COA가 통째로 교체되므로,
//    열이 빠지면 28개 합계행의 공식이 조용히 전부 지워집니다(화면에는 0원으로만 보임).
window.buildAccountsWorkbook = function (accounts) {
  var header = ["code", "nameKo", "nameZh", "statementType", "category", "displayOrder", "isSubtotal", "lineNo", "formula"];
  var aoa = [header];
  accounts.forEach(function (a) {
    aoa.push([a.code, a.nameKo, a.nameZh, a.statementType, a.category, a.displayOrder, a.isSubtotal ? "TRUE" : "FALSE", a.lineNo || "", a.formula || ""]);
  });
  var ws = XLSX.utils.aoa_to_sheet(aoa);
  ws["!cols"] = [{ wch: 10 }, { wch: 22 }, { wch: 22 }, { wch: 12 }, { wch: 14 }, { wch: 10 }, { wch: 10 }, { wch: 8 }, { wch: 60 }];
  var wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "accounts");
  return wb;
};
window.parseAccountsFile = function (file) {
  return file.arrayBuffer().then(function (buf) {
    var wb = XLSX.read(buf, { type: "array" });
    var ws = wb.Sheets[wb.SheetNames[0]];
    var aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
    var rows = [];
    for (var i = 1; i < aoa.length; i++) {
      var r = aoa[i];
      if (!r || !r[0]) continue;
      rows.push({
        code: String(r[0]).trim(),
        nameKo: r[1] || "",
        nameZh: r[2] || "",
        statementType: r[3] || "",
        category: r[4] || "",
        displayOrder: Number(r[5]) || 0,
        isSubtotal: String(r[6]).toUpperCase() === "TRUE",
        lineNo: r[7] || "",
        formula: r[8] ? String(r[8]).trim() : ""
      });
    }
    return rows;
  });
};

// ===== 테마(라이트/다크) 토글 =====
// 깜빡임을 막기 위해 <head>의 인라인 스크립트가 data-theme를 먼저 설정하고, 여기서는
// 사이드바의 #themeToggle 버튼에 아이콘과 클릭 동작만 붙입니다.
(function () {
  var MOON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
  var SUN = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><line x1="12" y1="2" x2="12" y2="4"/><line x1="12" y1="20" x2="12" y2="22"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="2" y1="12" x2="4" y2="12"/><line x1="20" y1="12" x2="22" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>';

  window.isDarkTheme = function () {
    return document.documentElement.getAttribute("data-theme") === "dark";
  };
  window.applyTheme = function (dark) {
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    localStorage.setItem("erpTheme", dark ? "dark" : "light");
    var btn = document.getElementById("themeToggle");
    if (btn) btn.innerHTML = dark ? SUN : MOON;
    document.dispatchEvent(new CustomEvent("themechange", { detail: { dark: dark } }));
  };

  document.addEventListener("DOMContentLoaded", function () {
    var btn = document.getElementById("themeToggle");
    if (!btn) return;
    btn.innerHTML = window.isDarkTheme() ? SUN : MOON;
    btn.addEventListener("click", function () { window.applyTheme(!window.isDarkTheme()); });
  });
})();

// ===== ERP 공통 접근키 세션 (5개 저장소의 common.js에 같은 내용이 들어 있습니다) =====
// 대시보드와 모듈은 같은 도메인이라 sessionStorage를 공유합니다. 탭/브라우저를 닫으면 사라집니다.
//   dashboardContext : 대시보드 로그인 키 (일반 접근키 칸에 자동 입력)
//   erpAdminSession  : 관리자 권한으로 서버 확인을 통과한 키만 저장 (관리자 접근키 칸에 자동 입력)
// 마지막 조작 후 IDLE_MINUTES 분이 지나면 전부 지우고 대시보드로 보냅니다.
(function () {
  var IDLE_MINUTES = 60;
  var DASHBOARD_URL = "https://hyeongk215-boot.github.io/monthly-management-system/";
  var ACTIVITY_KEY = "erpLastActivity";
  var ADMIN_KEY = "erpAdminSession";
  var SESSION_KEYS = ["dashboardContext", ADMIN_KEY, "acctContext", "bgtContext", "fundContext", "perfContext"];

  function readJson(name) {
    try { return JSON.parse(sessionStorage.getItem(name)); } catch (e) { return null; }
  }
  function hasSession() {
    return SESSION_KEYS.some(function (k) { return sessionStorage.getItem(k) !== null; });
  }
  function clearSession() {
    SESSION_KEYS.forEach(function (k) { sessionStorage.removeItem(k); });
    sessionStorage.removeItem(ACTIVITY_KEY);
  }
  function isAdminRole(role) { return role === "system_admin" || role === "finance"; }

  // 잠금 시간이 지났으면 키를 지우고 대시보드로 이동합니다. 잠갔으면 true.
  function lockIfIdle() {
    if (!hasSession()) return false;
    var last = Number(sessionStorage.getItem(ACTIVITY_KEY));
    if (!last || Date.now() - last < IDLE_MINUTES * 60 * 1000) return false;
    clearSession();
    window.location.replace(DASHBOARD_URL);
    return true;
  }
  function touch() {
    // 절전 후 첫 클릭이 만료된 세션을 되살리지 않도록 만료 여부를 먼저 확인합니다.
    if (!lockIfIdle()) sessionStorage.setItem(ACTIVITY_KEY, String(Date.now()));
  }

  window.erpSession = { clear: clearSession };

  // 화면별 스크립트가 세션을 읽기 전에 먼저 검사합니다(common.js가 먼저 로드됨).
  touch();
  ["pointerdown", "keydown", "wheel"].forEach(function (type) {
    document.addEventListener(type, touch, { capture: true, passive: true });
  });
  setInterval(lockIfIdle, 30 * 1000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) lockIfIdle(); });

  // 로그아웃/잠금 뒤 "뒤로 가기"로 이전 화면이 메모리에서 되살아나는 것을 막습니다.
  var hadSession = false;
  window.addEventListener("pagehide", function () { hadSession = hadSession || hasSession(); });
  document.addEventListener("DOMContentLoaded", function () { hadSession = hasSession(); });
  window.addEventListener("pageshow", function (e) {
    if (e.persisted && hadSession && !hasSession()) window.location.reload();
  });

  document.addEventListener("DOMContentLoaded", function () {
    var dash = readJson("dashboardContext");
    var dashKey = (dash && dash.accessKey) || "";

    var accessInput = document.getElementById("accessKey");
    if (accessInput && dashKey) accessInput.value = dashKey;

    var adminInput = document.getElementById("adminKey");
    if (!adminInput) return;
    var admin = readJson(ADMIN_KEY);
    if (admin && admin.accessKey) adminInput.value = admin.accessKey;
    else if (dashKey && dash.info && isAdminRole(dash.info.role)) adminInput.value = dashKey;

    // 직접 입력한 키는 서버가 관리자 권한으로 확인한 경우에만 세션에 저장합니다.
    adminInput.addEventListener("change", function () {
      var key = adminInput.value;
      var client = window.getSupabaseClient();
      if (!key || !client) return;
      client.rpc("verify_access_key", { p_key: key }).then(function (res) {
        var info = !res.error && res.data && res.data[0];
        if (info && isAdminRole(info.role)) {
          sessionStorage.setItem(ADMIN_KEY, JSON.stringify({ accessKey: key }));
        }
      }, function () { /* 저장만 건너뜁니다. 화면 조회 자체의 오류는 각 화면이 안내합니다. */ });
    });
  });
})();
