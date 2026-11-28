# データソースと利用条件（2026-11-28更新）

最新のユーザー指示に基づき有効な情報源は以下の3つ。config/sources.jsonが設定の正本。原題は変更せず、題名近傍に帰属・出典と元URLを明示する。本文・画像・要約・個人情報は保存しない。取得間隔は6時間以上。

## サイバーセキュリティ.com

- RSS：https://cybersecurity-jp.com/news/feed
- 二次利用条件：https://cybersecurity-jp.com/topics/32835
- robots：https://cybersecurity-jp.com/robots.txt

株式会社セキュアオンライン。公式二次利用条件は、同社著作物であることと引用元URLの近傍表示、内容の誇張・変更をしないこと、関係企業・人物の品位を傷つけないことを定める。記事・写真・コラムも遵守事項の範囲内で利用可能と記載。本アプリではRSSの題名・日付・URLのみを保存し、表示する題名を変更しない。画像・記事本文は取り込まない。標準CCライセンスとして扱わない。

調査時RSS 2.0、10項目。robotsはwp-adminを制限し、news/feedの禁止記載なし。RSS件数は変動し、6時間間隔での取りこぼしについて継続検証が必要。

## セキュリコ

- RSS：https://incidents.seory.co.jp/feed.xml
- 全件JSON：https://incidents.seory.co.jp/incidents.json
- 仕様・利用条件：https://incidents.seory.co.jp/data/
- robots：https://incidents.seory.co.jp/robots.txt

個人・法人、営利・非営利を問わず利用可能。公開時に「セキュリコ」とサイトまたは事案ページのリンクが必要。データによる組織への中傷を避け、訂正・削除を反映する。

RSSの最新50項目を取得。同一事案URLの続報は最新日付の題名を保持し、同一記事として更新する。全件JSONは構造化情報の取得と訂正・削除の照合に使用し、全過去事案を初回登録しない。preview:false、countと件数の一致、URL等を検証してから撤回判断する。summaryは保存しない。recordsは件数として保存し、人数と同一視しない。nullを0に置換しない。

調査時の全件JSONは1257事案。公式案内の759件は過去の例であり、固定値として扱わない。標準CCライセンスを付けず、CLA独自LODには原題・事案分類を含めない。robotsはAllow:/。

## GitHub Advisory Database

- API：https://api.github.com/advisories
- 公式仕様：https://docs.github.com/en/rest/security-advisories/global-advisories
- ライセンス：https://github.com/github/advisory-database/blob/main/LICENSE.md

CC BY 4.0を確認。REST APIのtype=reviewed、sort=updated、direction=desc、per_page=30を利用。公開情報は認証不要。GHSA-ID、summary、CVE識別子、公開・更新日時、withdrawn_atを取り込む。description・credits・個人アカウントは保存しない。summaryは見出しとして扱い自由文の事件要約と区別する。

画面にGitHub Advisory Database、CC BY 4.0、原題・変更なしを表示。公式データのCVEは言及関係とし、悪用実績を意味しない。ETag/304と6時間の取得間隔に対応。

## 利用を終了した情報源

Security NEXTと従来のJPCERT/CCは停止。取得・分析・題名表示・API公開・LOD出力の権限をすべてfalseにする。保存済みデータを無断削除せず、公開対象から除外。調査コマンドからもアクセスしない。

## NVD

公式API：https://services.nvd.nist.gov/rest/json/cves/2.0 。有効な情報源で参照されたCVEのみ照合。APIキーなしは6.5秒、ありは0.7秒の間隔。1実行10件を既定とし、未処理はlookup-pendingで次回に回す。24時間キャッシュ、429のRetry-After維持、403/429時の停止を実装。

## LODとの区別

CLA独自の関係データはCC BY 4.0。題名やセキュリコの原データに、このライセンスを一律適用しない。現行JSON-LDは独自固定ラベル、元記事URI、CVE URI、関係の根拠を出力し、第三者の原題・本文・要約・事件分類は含めない。

## CWE・EPSS・KEVの追加（2026-11-28）

- MITRE CWE公式API：https://cwe-api.mitre.org/api/v1/cwe/weakness/{number} 。ID・名称・説明・状態を取得し、30日キャッシュ。Copyright © 2006–2026, The MITRE Corporation. CWE is a trademark of The MITRE Corporation. 利用条件：https://cwe.mitre.org/about/termsofuse.html 。名称の表示ではMITREへの帰属と利用条件を明示。原説明文はCLA独自ライセンスのLODに含めない。
- FIRST EPSS：https://api.first.org/data/v1/epss 。公式仕様 https://api.first.org/epss/ 、利用・帰属の案内 https://www.first.org/epss/data と https://www.first.org/epss/faq 。FIRST / Empirical Securityに帰属を表示。評価日・取得日時・パーセンタイルを保存。同じCVE/評価日の履歴を更新し、重複保存しない。6時間キャッシュ、欠損はnull、失敗時は旧値保持。
- CISA KEV公式ミラー：https://raw.githubusercontent.com/cisagov/kev-data/main/known_exploited_vulnerabilities.json 。CISA公式リポジトリ https://github.com/cisagov/kev-data 。LICENSEはCC0。公表版・取得日・登録日・対応情報を記録。6時間キャッシュ。未登録を悪用なしと同一視しない。CISAのロゴや承認を表示しない。

これらの取得は収集CLIのリスク拡充段階で行い、Web閲覧では外部通信しない。リスク値は現行LODに一律再配布せず、参照URIとNVDのCVE/CWE/CPE対応を公開する。


## JPCERT/CC再開（2026-11-28）

ユーザー指示によりJPCERT/CCのRSSを再開。有効な情報源は4つ。公式RSS案内の自由利用に基づき題名・日時・URLを出典付きで扱い、CVEへの言及を抽出。記事本文・画像・要約の取得や転載はしない。統合RSSの他組織ドメインは対象外。Security NEXTは停止を維持する。
