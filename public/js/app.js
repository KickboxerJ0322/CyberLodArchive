import { renderCve, renderIncidents, renderOpenData, renderAnalytics, renderGraph } from './features.js?v=3';
const $ = selector => document.querySelector(selector);
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date = value => value ? new Date(value).toLocaleString('ja-JP', {timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}) : '不明';
const safeUrl = value => {try {const u = new URL(value); return u.protocol === 'https:' ? escape(u.href) : '#';} catch {return '#';}};
let sources = [], vulnerabilities = [], page = 1, generation = 0;
async function api(path) {const r = await fetch(path); if (!r.ok) throw new Error('データの読み込みに失敗しました。接続を確認して再読み込みしてください。'); return r.json();}
const empty = (title, body, command = '') => `<div class="empty"><span class="symbol" aria-hidden="true">◇</span><h3>${escape(title)}</h3><p>${escape(body)}</p>${command ? `<code>${escape(command)}</code>` : ''}</div>`;
function incidentInfo(article) {
  const facts = article.incidentFacts;
  if (!facts) return '';
  const labels = {unauthorized_access:'不正アクセス',ransomware:'ランサムウェア',malware:'マルウェア',defacement:'Webサイト改ざん',misconfiguration:'設定ミス',form_misconfiguration:'フォームの公開設定ミス',ddos:'DDoS攻撃',other:'その他',supplier:'委託先・利用サービス',vpn:'VPN機器',remote_desktop:'リモートデスクトップ',web_app_vulnerability:'Webアプリの脆弱性',vulnerability:'脆弱性',cms:'CMS',cloud_account:'クラウドアカウント',phishing:'フィッシング',stolen_credentials:'認証情報の不正利用',credential_stuffing:'リスト型攻撃'};
  const list = values => (values || []).map(v => labels[v] || 'その他').join(' / ') || '不明';
  const count = value => value == null ? '不明' : Number(value).toLocaleString() + ' 件';
  return '<h3>配信元の事案データ</h3><dl><dt>組織</dt><dd>' + escape(facts.organization || '不明') + '</dd><dt>事件の種別</dt><dd>' + escape(list(facts.types)) + '</dd><dt>侵入経路</dt><dd>' + escape(list(facts.entryVectors)) + '</dd><dt>漏えい確認件数</dt><dd>' + escape(count(facts.records?.confirmed)) + '</dd><dt>影響可能件数</dt><dd>' + escape(count(facts.records?.max)) + '</dd></dl><p class="muted">セキュリコの配信分類です。件数は人数とは限りません。原発表は事案ページでご確認ください。</p>';
}
function detail(article) {
  const source = sources.find(s => s.id === article.sourceId);
  const related = article.cveIds.map(id => vulnerabilities.find(v => v.cveId === id) || {cveId:id,status:'未取得'});
  $('#detail').innerHTML = `<p class="eyebrow">RELATIONSHIP INSPECTOR</p><span class="badge">${article.articleType === 'incident' ? 'セキュリティ事件' : (article.cveIds.length ? '脆弱性への言及' : '未分類')}</span><h2>${escape(article.displayTitle || article.title || article.generatedLabel)}</h2><dl><dt>情報源</dt><dd>${escape(source?.name || article.sourceId)}</dd><dt>公開日時</dt><dd>${escape(date(article.publishedAt))} JST</dd><dt>関係の状態</dt><dd>報道・公表あり / reported</dd><dt>抽出方法</dt><dd>${article.analysisStatus === 'api-identifiers' ? 'GitHub API識別子' : 'RSS・正規表現'}</dd><dt>CVE関連</dt><dd>${article.cveIds.length ? '番号の明示あり' : '関連性不明'}</dd><dt>事件・原因</dt><dd>未分析</dd><dt>EPSS / KEV</dt><dd>関連CVE欄を参照</dd></dl><h3>関連CVE <span class="muted">${article.cveIds.length}件</span></h3>${related.length ? related.map(v => `<div class="cve-block"><a href="https://nvd.nist.gov/vuln/detail/${escape(v.cveId)}" target="_blank" rel="noopener noreferrer">${escape(v.cveId)}</a><p>CVSS <b>${escape(v.cvss ?? '不明')}</b>　${escape(v.metrics?.find(m => m.score === v.cvss)?.version || '')}</p><p class="muted">${escape(v.cweIds?.join(' / ') || 'CWE不明')} ・ ${escape(v.status)}</p><p>EPSS ${v.epss ? (v.epss.score * 100).toFixed(2) + '%（評価 ' + escape(v.epss.date) + '）' : '不明'} / KEV ${v.kev ? (v.kev.listed ? '登録あり' : '未登録') : '未取得'}</p></div>`).join('') : '<p class="muted">CVE番号は抽出されていません。原因や脆弱性との関連は不明です。</p>'}${incidentInfo(article)}<h3>出典と利用条件</h3><p class="source-credit">${escape(article.attribution || source?.name || article.sourceId)}<br><a href="${safeUrl(article.sourceLicenseUrl || source?.url)}" target="_blank" rel="noopener noreferrer">${escape(article.sourceLicense || "利用条件")}</a> / 原題・変更なし</p><p class="muted">CVEへの「言及」を示す関係です。事件での悪用を示すものではありません。題名の権利は各情報源に帰属します。本文・要約は表示しません。</p><a class="btn" href="${safeUrl(article.articleUrl)}" target="_blank" rel="noopener noreferrer">${escape(source?.name || '情報源')}で元記事を読む</a>`;
}
async function loadNews(token) {
  const params = new URLSearchParams(new FormData($('#filters'))); params.set('page', page);
  const result = await api(`/api/articles?${params}`); if (generation !== token) return;
  $('#result-count').textContent = `${result.total} 件`;
  $('#article-list').innerHTML = result.items.length ? result.items.map((a,i) => `<div class="article-row"><button class="article ${i === 0 ? 'selected' : ''}" data-index="${i}"><span class="meta"><time>${escape(date(a.publishedAt))}</time><span>${escape(sources.find(s => s.id === a.sourceId)?.name || a.sourceId)}</span></span><h3>${escape(a.displayTitle || a.title || a.generatedLabel)}</h3>${a.cveIds.length ? a.cveIds.slice(0,4).map(c => `<span class="badge">${escape(c)}</span>`).join('') : '<span class="meta">CVEとの関連性不明</span>'}</button><div class="article-source"><span>${escape(a.attribution || sources.find(s => s.id === a.sourceId)?.name || a.sourceId)}</span><a href="${safeUrl(a.articleUrl)}" target="_blank" rel="noopener noreferrer">元記事</a></div></div>`).join('') : empty('ニュースはまだありません', '収集コマンドで公開RSSを取得してください。データ取得後、この一覧に表示されます。', 'npm.cmd run collect');
  if (result.items.length) detail(result.items[0]); else $('#detail').innerHTML = empty('ニュースとCVEのつながり', 'ニュースを選ぶと、関連CVE・深刻度・出典をここに表示します。');
  $('#article-list').querySelectorAll('button').forEach(b => b.addEventListener('click', () => {$('#article-list').querySelectorAll('button').forEach(x => x.classList.remove('selected')); b.classList.add('selected'); detail(result.items[Number(b.dataset.index)]);}));
  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));
  $('#pagination').innerHTML = totalPages > 1 ? `<button id="prev" ${page === 1 ? 'disabled' : ''}>前のページ</button><span>${page} / ${totalPages}</span><button id="next" ${page >= totalPages ? 'disabled' : ''}>次のページ</button>` : '';
  if ($('#prev')) {$('#prev').onclick = () => {page--; loadNews(token).catch(showError);}; $('#next').onclick = () => {page++; loadNews(token).catch(showError);};}
}
function showError(error) {$('#notice').textContent = error.message;}
async function route() {
  const token = ++generation; $('#notice').textContent = ''; const view = location.hash.slice(1) || 'news';
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('active', a.hash === `#${view}`));
  if (view === 'analytics') { await renderAnalytics(); return; }
  if (view === 'graph') { await renderGraph(); return; }
  if (view === 'open-data') { await renderOpenData(); return; }
  if (view === 'incident') { await renderIncidents(); return; }
  if (view === 'cve') { await renderCve(); return; }
  if (view === 'news') {
    $('#view').replaceChildren($('#news-template').content.cloneNode(true));
    for (const s of sources.filter(s => s.enabled)) {const o = document.createElement('option'); o.value = s.id; o.textContent = s.name; $('#source-filter').append(o);}
    page = 1; $('#filters').addEventListener('submit', e => {e.preventDefault(); page = 1; loadNews(token).catch(showError);});
    $('#filters').addEventListener('change', () => {page = 1; loadNews(token).catch(showError);});
    await loadNews(token);
  } else { $('#view').innerHTML = empty('画面が見つかりません', '上部のナビゲーションから画面を選択してください。'); }
}

async function init() {
  const [status, ss, vs] = await Promise.all([api('/api/status'), api('/api/sources'), api('/api/vulnerabilities')]); sources = ss; vulnerabilities = vs.items;
  if($('#deployment-mode'))$('#deployment-mode').textContent=status.storage==='gcs'?'CLOUD':'LOCAL';
  $('#article-count').textContent = status.articles.toLocaleString(); $('#cve-count').textContent = status.vulnerabilities.toLocaleString(); $('#relation-count').textContent = status.relations.toLocaleString();
  $('#last-update').textContent = status.lastUpdatedAt ? `${date(status.lastUpdatedAt)} JST` : '未取得';
  if($('#next-update'))$('#next-update').textContent=status.scheduleEnabled?'次回自動更新：'+date(status.nextScheduledAt)+' JST':'次回自動更新：未設定（ローカル）';
  $('#status').textContent = ({complete:'収集完了',partial:'一部失敗',failed:'収集失敗','not-collected':'未取得',collecting:'収集中',enriching:'リスク照合中',exporting:'LOD生成中',interrupted:'中断'})[status.status] || status.status;
  await route(); window.addEventListener('hashchange', () => route().catch(showError));
}
init().catch(showError);