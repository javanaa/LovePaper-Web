// LovePaper · 树洞页面前端逻辑（匿名评分 + 先发后审留言）
// 后端：CloudBase PostgreSQL RPC（经网关暴露）。GitHub Pages 上的访客通过 CloudBase 静态托管上的
// 小桥页面转发请求（免费体验版无法把 javanaa.github.io 加入 CORS 安全域名）；本地调试直接请求。

const BRIDGE_ORIGIN = 'https://wyfnew1-d4gbbnjm857cdc658-1380331906.tcloudbaseapp.com';
const BRIDGE_URL = `${BRIDGE_ORIGIN}/treehole-bridge/bridge.html`;
const API_BASE = 'https://wyfnew1-d4gbbnjm857cdc658.api.tcloudbasegateway.com/v1/rdb/rest';
const PUBLISHABLE_KEY = 'eyJhbGciOiJSUzI1NiIsImtpZCI6IjIzZDE3ZDBlLTlkYzUtNDIwYS1hMDI0LTY2OTc4Yzg5YWExMiJ9.eyJpc3MiOiJodHRwczovL3d5Zm5ldzEtZDRnYmJuam04NTdjZGM2NTguYXAtc2hhbmdoYWkudGNiLWFwaS50ZW5jZW50Y2xvdWRhcGkuY29tIiwic3ViIjoiYW5vbiIsImF1ZCI6Ind5Zm5ldzEtZDRnYmJuam04NTdjZGM2NTgiLCJleHAiOjQxMDExMTU0MTQsImlhdCI6MTc5NzQzMjIxNCwibm9uY2UiOiIwaWRSbmtDN1JZeW43Z080alFocGpBIiwiYXRfaGFzaCI6IjBpZFJua0M3Ull5bjdnTzRqUWhwakEiLCJuYW1lIjoiQW5vbnltb3VzIiwic2NvcGUiOiJhbm9ueW1vdXMiLCJwcm9qZWN0X2lkIjoid3lmbmV3MS1kNGdiYm5qbTg1N2NkYzY1OCIsIm1ldGEiOnsicGxhdGZvcm0iOiJQdWJsaXNoYWJsZUtleSJ9LCJyb2xlIjoiYW5vbiIsImlzX2Fub255bW91cyI6dHJ1ZSwiYXBwX21ldGFkYXRhIjp7InByb3ZpZGVyIjoiYW5vbnltb3VzIiwicHJvdmlkZXJzIjpbImFub255bW91cyJdfSwidXNlcl9tZXRhZGF0YSI6eyJuYW1lIjoiQW5vbnltb3VzIn0sInVzZXJfdHlwZSI6IiIsImNsaWVudF90eXBlIjoiY2xpZW50X3VzZXIiLCJpc19zeXN0ZW1fYWRtaW4iOmZhbHNlfQ.B36xTJ0ZhC_Dk8AWmEkGi4PRCiPucGD7M9WIO_j9lzZvGZgBAD1xnrm3pF94f1UBEGVi_pkoHpSplJY6CKJHoTPTxW6ELz1htPU7uTkwI2A1UkIZudLASavbkN6kHA_W5SvnI2suJuXO0Yf4ySO6BtqB6JaqfDuU245bnwFgae6ajo6WANqMgMSYvVJ7Vdb-_5yNUJz31P9iB8LpUxlKj9jaf7HcpVp1mNHsXWPQcE5ZXz_FQgTvT5UfeB3DgTxIOMHqU8gFiCbVhi70PsCBsuWMQZi0HHmsuAWDX60OWYUWMOsF8vwMD53WRReuBcWbGFWYNqgWscTztPI3yNBxuw';

const DEVICE_STORAGE_KEY = 'lovepaper.treehole.device.v1';
const SCORE_STORAGE_KEY = 'lovepaper.treehole.score.v1';
const REPORTED_STORAGE_KEY = 'lovepaper.treehole.reported.v1';
const PAGE_SIZE = 20;
const CONTENT_LIMIT = 300;

class ApiError extends Error {
  constructor(code) { super(code); this.code = code; }
}

const ERROR_TEXT = {
  DEVICE_REQUIRED: '当前浏览器无法生成匿名标识，请检查隐私模式设置后再试。',
  INVALID_SCORE: '评分需要在 1–5 星之间。',
  EMPTY_CONTENT: '写点什么再发吧。',
  CONTENT_TOO_LONG: '留言最多 300 字，现在有点长。',
  INVALID_EMAIL: '邮箱格式看起来不太对，也可以留空。',
  RATE_LIMITED: '发得有点频繁，休息一下再试（每条间隔 30 秒，每天最多 5 条）。',
  DUPLICATE_CONTENT: '这条留言刚刚已经发过了，不用重复提交。',
  NOT_FOUND: '这条留言已经看不见了，可能被转入审核了。',
  NETWORK: '网络开小差了，请稍后再试。',
  BRIDGE_TIMEOUT: '连接树洞服务超时，请刷新页面再试。',
};
const errorText = code => ERROR_TEXT[code] || '出了点小问题，请稍后再试。';

// ---------- 本机匿名设备标识 ----------
const safeGet = key => { try { return localStorage.getItem(key); } catch { return null; } };
const safeSet = (key, value) => { try { localStorage.setItem(key, value); } catch { /* 隐私模式下忽略 */ } };

function randomDeviceId() {
  const bytes = new Uint8Array(24);
  if (globalThis.crypto?.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
}

let deviceId = safeGet(DEVICE_STORAGE_KEY);
if (!deviceId || !/^[a-f0-9]{16,64}$/.test(deviceId)) {
  deviceId = randomDeviceId();
  safeSet(DEVICE_STORAGE_KEY, deviceId);
}

async function hashDevice(id) {
  if (globalThis.crypto?.subtle) {
    try {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`lovepaper-treehole:${id}`));
      return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
    } catch { /* 回退到明文 id（长度也满足服务端 >=16 的要求） */ }
  }
  return id;
}

let deviceHashPromise = null;
function getDeviceHash() {
  return deviceHashPromise ??= hashDevice(deviceId);
}

// ---------- 传输层：本地直连 / 线上桥页面 ----------
async function directRequest(action, payload) {
  const res = await fetch(`${API_BASE}/rpc/${action}`, {
    method: 'POST',
    mode: 'cors',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${PUBLISHABLE_KEY}` },
    body: JSON.stringify(payload),
  });
  let body = null;
  try { body = await res.json(); } catch { /* ignore */ }
  if (!res.ok) throw new ApiError(body?.message || `HTTP_${res.status}`);
  return body;
}

const pending = new Map();
let bridgeFrame = null;
let bridgeReady = null;
let readyResolve = null;
let readyReject = null;
let reqSeq = 0;

function resetBridge(reason) {
  if (bridgeFrame) {
    bridgeFrame.remove();
    bridgeFrame = null;
  }
  const rejectPrev = readyReject;
  bridgeReady = null;
  readyResolve = null;
  readyReject = null;
  if (reason && rejectPrev) rejectPrev(reason);
  for (const [id, entry] of pending) {
    clearTimeout(entry.timer);
    pending.delete(id);
    entry.reject(reason || new ApiError('NETWORK'));
  }
}

function onBridgeMessage(event) {
  if (event.origin !== BRIDGE_ORIGIN) return;
  const data = event.data;
  if (!data || data.source !== 'lovepaper-treehole-bridge') return;
  if (data.kind === 'ready') { readyResolve?.(); return; }
  const entry = pending.get(data.id);
  if (!entry) return;
  pending.delete(data.id);
  clearTimeout(entry.timer);
  if (data.ok) entry.resolve(data.data);
  else entry.reject(new ApiError(data.error || 'NETWORK'));
}

window.addEventListener('message', onBridgeMessage);

function ensureBridge() {
  if (!bridgeFrame || !bridgeReady) {
    bridgeReady = new Promise((resolve, reject) => {
      readyResolve = resolve;
      readyReject = reject;
    });
    const currentReady = bridgeReady;
    const timer = setTimeout(() => {
      if (bridgeReady === currentReady) resetBridge(new ApiError('BRIDGE_TIMEOUT'));
    }, 20000);
    currentReady.then(() => clearTimeout(timer), () => clearTimeout(timer));
    currentReady.catch(() => {});
    const frame = document.createElement('iframe');
    frame.src = BRIDGE_URL;
    frame.title = 'LovePaper 树洞服务桥';
    frame.hidden = true;
    frame.setAttribute('aria-hidden', 'true');
    frame.addEventListener('error', () => {
      if (bridgeReady === currentReady) resetBridge(new ApiError('NETWORK'));
    });
    bridgeFrame = frame;
    document.body.appendChild(frame);
  }
  return bridgeReady;
}

async function bridgeRequest(action, payload) {
  await ensureBridge();
  const win = bridgeFrame?.contentWindow;
  if (!win) {
    resetBridge(new ApiError('NETWORK'));
    throw new ApiError('NETWORK');
  }
  return new Promise((resolve, reject) => {
    const id = `r${++reqSeq}-${Date.now()}`;
    const timer = setTimeout(() => { pending.delete(id); reject(new ApiError('NETWORK')); }, 15000);
    pending.set(id, { resolve, reject, timer });
    try {
      win.postMessage({ source: 'lovepaper-treehole', id, action, payload }, BRIDGE_ORIGIN);
    } catch {
      clearTimeout(timer);
      pending.delete(id);
      resetBridge(new ApiError('NETWORK'));
      reject(new ApiError('NETWORK'));
    }
  });
}

const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const forceBridge = new URLSearchParams(location.search).has('bridge');
const transport = (isLocal && !forceBridge) ? directRequest : bridgeRequest;

async function api(action, payload) {
  let body;
  try {
    body = await transport(action, payload);
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError('NETWORK');
  }
  if (body && typeof body === 'object' && body.ok === false) throw new ApiError(body.error);
  return body || {};
}

// ---------- 页面状态 ----------
const $ = id => document.getElementById(id);
const els = {
  avg: $('thAvg'),
  stars: $('thStars'),
  rateMeta: $('thRateMeta'),
  rateStatus: $('thRateStatus'),
  form: $('thForm'),
  nick: $('thNick'),
  email: $('thEmail'),
  content: $('thContent'),
  count: $('thCount'),
  submit: $('thSubmit'),
  formStatus: $('thFormStatus'),
  listMeta: $('thListMeta'),
  listStatus: $('thListStatus'),
  list: $('thList'),
  empty: $('thEmpty'),
  more: $('thMore'),
};

let savedReported = [];
try { savedReported = JSON.parse(safeGet(REPORTED_STORAGE_KEY) || '[]'); } catch { savedReported = []; }

const state = {
  summary: { ratingCount: 0, averageScore: 0, messageCount: 0 },
  items: [],
  total: 0,
  myScore: Math.min(5, Math.max(0, Number(safeGet(SCORE_STORAGE_KEY)) || 0)),
  reported: new Set(Array.isArray(savedReported) ? savedReported.map(Number) : []),
  loading: false,
  listSeq: 0,
  submitting: false,
  rating: false,
  hoverScore: 0,
};

const setStatus = (el, message, tone = '') => {
  el.textContent = message;
  el.className = `thStatus${tone ? ` ${tone}` : ''}`;
};

// ---------- 评分 ----------
function paintStars(active) {
  for (const btn of els.stars.children) {
    const n = Number(btn.dataset.score);
    btn.classList.toggle('on', n <= active);
    btn.textContent = n <= active ? '★' : '☆';
  }
}

function renderStars() {
  els.stars.replaceChildren();
  for (let i = 1; i <= 5; i++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'thStar';
    btn.dataset.score = String(i);
    btn.setAttribute('aria-label', `打 ${i} 星`);
    btn.setAttribute('aria-pressed', String(i === state.myScore));
    btn.title = `${i} 星`;
    btn.addEventListener('mouseenter', () => { if (!state.hoverScore && !state.rating) paintStars(i); });
    btn.addEventListener('mouseleave', () => { if (!state.rating) paintStars(state.myScore); });
    btn.addEventListener('focus', () => { if (!state.rating) paintStars(i); });
    btn.addEventListener('blur', () => { if (!state.rating) paintStars(state.myScore); });
    btn.addEventListener('click', () => submitRating(i));
    els.stars.appendChild(btn);
  }
  paintStars(state.myScore);
}

async function submitRating(score) {
  if (state.rating) return;
  state.rating = true;
  els.stars.querySelectorAll('button').forEach(b => { b.disabled = true; });
  setStatus(els.rateStatus, '正在记下评分…');
  try {
    const deviceHash = await getDeviceHash();
    const res = await api('lp_rate', { p_score: score, p_device: deviceHash });
    state.myScore = score;
    state.summary.ratingCount = res.ratingCount ?? state.summary.ratingCount;
    state.summary.averageScore = res.averageScore ?? state.summary.averageScore;
    safeSet(SCORE_STORAGE_KEY, String(score));
    renderSummary();
    renderStars();
    setStatus(els.rateStatus, `已记下你的 ${score} 星，随时可以重新点星星改分。`, 'ok');
  } catch (err) {
    setStatus(els.rateStatus, errorText(err.code), 'err');
    paintStars(state.myScore);
  } finally {
    state.rating = false;
    els.stars.querySelectorAll('button').forEach(b => { b.disabled = false; });
  }
}

function renderSummary() {
  const { ratingCount, averageScore, messageCount } = state.summary;
  els.avg.textContent = ratingCount > 0 ? Number(averageScore).toFixed(1) : '—';
  els.rateMeta.textContent = ratingCount > 0
    ? `已有 ${ratingCount} 人评分${state.myScore ? ` · 你打了 ${state.myScore} 星` : ''}`
    : '还没有人评分，来点第一颗星吧。';
  els.listMeta.textContent = messageCount > 0 ? `${messageCount} 条留言 · 新的在前` : '';
}

// ---------- 留言列表 ----------
function formatTime(iso) {
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return '';
  const diff = Date.now() - t.getTime();
  if (diff < 60_000) return '刚刚';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`;
  if (diff < 172_800_000) return '昨天';
  const y = t.getFullYear();
  const m = String(t.getMonth() + 1).padStart(2, '0');
  const d = String(t.getDate()).padStart(2, '0');
  return y === new Date().getFullYear() ? `${m}-${d}` : `${y}-${m}-${d}`;
}

function fullTime(iso) {
  const t = new Date(iso);
  return Number.isNaN(t.getTime()) ? '' : t.toLocaleString('zh-CN', { hour12: false });
}

function renderList() {
  els.list.replaceChildren();
  if (!state.items.length) {
    els.empty.hidden = false;
    els.more.hidden = true;
    return;
  }
  els.empty.hidden = true;
  for (const item of state.items) {
    const article = document.createElement('article');
    article.className = 'thMsg';
    article.dataset.id = String(item.id);

    const head = document.createElement('div');
    head.className = 'thMsgHead';
    const nick = document.createElement('span');
    nick.className = 'thNick';
    nick.textContent = item.nickname || '匿名访客';
    const time = document.createElement('time');
    time.className = 'thTime';
    time.dateTime = item.createdAt || '';
    time.title = fullTime(item.createdAt);
    time.textContent = formatTime(item.createdAt);
    head.append(nick, time);

    const content = document.createElement('p');
    content.className = 'thContent';
    content.textContent = item.content;

    const actions = document.createElement('div');
    actions.className = 'thMsgActions';
    const likeBtn = document.createElement('button');
    likeBtn.type = 'button';
    likeBtn.className = 'thLikeBtn';
    likeBtn.setAttribute('aria-pressed', String(Boolean(item.liked)));
    likeBtn.textContent = `${item.liked ? '♥' : '♡'} 赞 ${Number(item.likeCount) || 0}`;
    likeBtn.disabled = Boolean(item.liked || item.liking);
    likeBtn.title = item.liked ? '已经赞过这条留言' : '给这条留言点个赞';
    likeBtn.addEventListener('click', () => likeMessage(item));
    const reportBtn = document.createElement('button');
    reportBtn.type = 'button';
    reportBtn.className = 'thReportBtn';
    const reported = state.reported.has(Number(item.id));
    reportBtn.textContent = reported ? '已举报' : '举报';
    reportBtn.disabled = reported;
    reportBtn.addEventListener('click', () => reportMessage(item));
    actions.append(likeBtn, reportBtn);

    article.append(head, content, actions);
    els.list.appendChild(article);
  }
  els.more.hidden = state.items.length >= state.total;
  els.more.textContent = `加载更多留言（还有 ${Math.max(0, state.total - state.items.length)} 条）`;
}

async function likeMessage(item) {
  if (item.liked || item.liking) return;
  item.liking = true;
  renderList();
  try {
    const deviceHash = await getDeviceHash();
    const res = await api('lp_like', { p_message_id: item.id, p_device: deviceHash });
    item.liked = true;
    item.likeCount = Number(res.likeCount) || (Number(item.likeCount) || 0) + 1;
  } catch (err) {
    setStatus(els.listStatus, errorText(err.code), 'err');
  } finally {
    item.liking = false;
    renderList();
  }
}

async function reportMessage(item) {
  if (state.reported.has(Number(item.id))) return;
  const ok = window.confirm('确定举报这条留言吗？举报后会进入人工审核，被举报满 3 次的留言会先隐藏。');
  if (!ok) return;
  try {
    const deviceHash = await getDeviceHash();
    const res = await api('lp_report', {
      p_message_id: item.id,
      p_device: deviceHash,
      p_reason: '',
    });
    state.reported.add(Number(item.id));
    safeSet(REPORTED_STORAGE_KEY, JSON.stringify([...state.reported].slice(-200)));
    if (res.status && res.status !== 'visible') {
      state.items = state.items.filter(x => x.id !== item.id);
      state.total = Math.max(0, state.total - 1);
      if (state.summary.messageCount > 0) state.summary.messageCount -= 1;
      setStatus(els.listStatus, '已收到举报，这条留言已转入人工审核并暂时隐藏。', 'ok');
    } else {
      setStatus(els.listStatus, '已收到举报，感谢你帮忙维护树洞。', 'ok');
    }
    renderSummary();
    renderList();
  } catch (err) {
    setStatus(els.listStatus, errorText(err.code), 'err');
  }
}

async function loadMessages({ append = false, force = false } = {}) {
  if (state.loading && !force) return;
  const seq = ++state.listSeq;
  state.loading = true;
  els.more.disabled = true;
  if (!append) setStatus(els.listStatus, '正在加载留言…');
  try {
    const deviceHash = await getDeviceHash();
    const offset = append ? state.items.length : 0;
    const res = await api('lp_list_messages', { p_limit: PAGE_SIZE, p_offset: offset, p_device: deviceHash });
    if (seq !== state.listSeq) return;
    const incoming = Array.isArray(res.items) ? res.items : [];
    state.total = Number(res.total) || 0;
    if (append) {
      const seen = new Set(state.items.map(x => x.id));
      state.items = state.items.concat(incoming.filter(x => !seen.has(x.id)));
    } else {
      state.items = incoming;
    }
    state.summary.messageCount = Number(res.total) || 0;
    setStatus(els.listStatus, '');
    renderSummary();
    renderList();
  } catch (err) {
    if (seq !== state.listSeq) return;
    setStatus(els.listStatus, `留言没加载出来：${errorText(err.code)}`, 'err');
    if (!append) { els.empty.hidden = true; }
    if (state.items.length === 0) els.more.hidden = true;
  } finally {
    if (seq === state.listSeq) {
      state.loading = false;
      els.more.disabled = false;
    }
  }
}

// ---------- 发留言 ----------
function updateCount() {
  els.count.textContent = `${els.content.value.length} / ${CONTENT_LIMIT}`;
}

els.content.addEventListener('input', updateCount);
els.more.addEventListener('click', () => loadMessages({ append: true }));

els.form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (state.submitting) return;
  const content = els.content.value.trim();
  const nickname = els.nick.value.trim();
  const email = els.email.value.trim();
  if (!content) {
    setStatus(els.formStatus, '写点什么再发吧。', 'err');
    els.content.focus();
    return;
  }
  if (content.length > CONTENT_LIMIT) {
    setStatus(els.formStatus, `留言最多 ${CONTENT_LIMIT} 字，现在 ${content.length} 字。`, 'err');
    els.content.focus();
    return;
  }
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    setStatus(els.formStatus, '邮箱格式看起来不太对，也可以留空。', 'err');
    els.email.focus();
    return;
  }
  state.submitting = true;
  els.submit.disabled = true;
  els.submit.textContent = '发送中…';
  setStatus(els.formStatus, '正在放进树洞…');
  try {
    const deviceHash = await getDeviceHash();
    const res = await api('lp_post_message', {
      p_nickname: nickname,
      p_content: content,
      p_email: email,
      p_device: deviceHash,
    });
    els.content.value = '';
    updateCount();
    if (res.messageCount !== undefined) state.summary.messageCount = Number(res.messageCount) || state.summary.messageCount + 1;
    setStatus(els.formStatus, '已放进树洞，现在所有访客都能看到；被举报会转入人工审核。', 'ok');
    await loadMessages({ force: true });
  } catch (err) {
    setStatus(els.formStatus, errorText(err.code), 'err');
  } finally {
    state.submitting = false;
    els.submit.disabled = false;
    els.submit.textContent = '放进树洞';
  }
});

// ---------- 初始化 ----------
async function init() {
  renderStars();
  updateCount();
  try {
    const summary = await api('lp_summary', {});
    state.summary.ratingCount = Number(summary.ratingCount) || 0;
    state.summary.averageScore = Number(summary.averageScore) || 0;
    state.summary.messageCount = Number(summary.messageCount) || 0;
    renderSummary();
  } catch (err) {
    setStatus(els.rateStatus, `评分信息没加载出来：${errorText(err.code)}`, 'err');
    els.rateMeta.textContent = '暂时无法连接树洞服务。';
  }
  await loadMessages();
  document.documentElement.dataset.treeholeReady = '1';
}

init();
