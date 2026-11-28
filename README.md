# CyberLodArchive

セキュリティニュースと脆弱性・事件の関係を、出典付きの再利用可能なデータとして蓄積するWebアプリです。ニュースを読む入口に加え、CVEの深刻度・悪用予測・弱点分類、事件情報、機械可読な関係性データを確認できます。

## 現在利用できる機能

- NEWS：題名・出典・元記事リンク、期間・情報源・CVE関連・種類・キーワードの絞り込み、ページング、関連CVEの逆引き。
- CVE：NVDの概要・CVSS全評価元/バージョン/ベクトル・CPE、MITRE CWEの名称、FIRST EPSSと評価日・履歴、CISA KEV。CVSS/EPSS/KEVフィルター。
- INCIDENT：セキュリコの事案IDで続報を整理。組織・種別・原因・件数・調査状態・根拠を表示。不明値と確認済みを混同しない。
- OPEN DATA：JSON-LD、RDF/Turtle、関係一覧CSV、DCATメタデータ、個別URI、独自語彙・分類、ソース別の収集状態と履歴。
- ANALYTICS：日/月別ニュース、CVE明示割合、記事分類、原因・人為的ミス・内部不正・悪用確認・原因不明、業種、被害分類、CVSS/CWE/KEV/EPSS/製品別の15項目。期間・分母・不明値の扱いを表示。
- GRAPH：Cytoscape.jsによる記事・CVE・CWE・製品・事件・分類・情報源の関係。起点検索、1〜3段階展開、最大150ノード、選択したノードから再展開。

## 起動

Node.js 24 LTSを使用します。Windows PowerShellではnpm.cmdを使用し、実行ポリシーの変更は不要です。

```powershell
npm.cmd ci
npm.cmd start
```

http://127.0.0.1:8080 を開きます。バックエンドを更新した後は、起動中ターミナルでCtrl+C、npm.cmd startを実行し、ブラウザをCtrl+F5で更新してください。

別のターミナルで、収集→リスク更新→LOD生成を実行します。

```powershell
npm.cmd run collect
```

個別に再実行する場合：

```powershell
npm.cmd run enrich
npm.cmd run export
```

各コマンドは同じ排他ロックを使用します。collectは全工程でロックを保持します。公開Webサーバーに収集起動や書き込みAPIはありません。自動スケジュールはまだ設定していません。

## 情報源

| 情報源 | 取得・表示 | 条件 |
|---|---|---|
| サイバーセキュリティ.com | RSSの原題・日時・URL | 著作物の帰属と元URLを近傍表示。原題を変更しない。独自の二次利用条件 |
| セキュリコ | RSSの最近50項目、全件JSONによる構造化項目と訂正・撤回の照合 | 出典と事案リンク。全件JSONを初回の無制限な過去記事収集には使わない |
| GitHub Advisory Database | reviewedのsummary・GHSA・CVE・パッケージ情報 | CC BY 4.0。初回最新30件、以後は更新時刻の差分とページングで継続 |

Security NEXTとJPCERT/CCは利用停止中。既存データは保持し、APIとLODから除外しています。題名は出典付きで表示・保存します。本文、画像、代替となる要約、個人のアカウント情報は保存しません。GitHubのsummaryは見出しとして扱い、descriptionは取り込みません。

NVD、MITRE CWE、FIRST EPSS / Empirical Security、CISA公式KEVミラーを補足データとして利用します。NVD・CISAなどの承認・推奨を受けたサービスではありません。利用条件とURLは [DATA_SOURCES.md](docs/DATA_SOURCES.md) を参照してください。

## 収集の安定化

情報源への取得間隔は6時間以上。ETag/304とRetry-After、GitHubのレート制限リセット日時に対応。HTTP 500/502/503/504や一時的な通信失敗は最大3回、指数バックオフで再試行します。403/429を繰り返し取得しません。

GitHubは差分の時間窓を固定し、最大3ページで残った次ページを次回へ保存します。全ページが完了するまでウォーターマークを進めません。初回の過去全件は収集せず、初回の限定範囲を記録します。RSSは保持件数が限られるため、取りこぼしの可能性を警告します。完全な収集を保証するものではありません。

情報源ごとの処理結果をチェックポイント保存し、途中で停止しても取得済みデータを残します。失敗した情報源の途中変更とETagは反映しません。更新・撤回の履歴は記事IDとハッシュ等で記録し、本文をログに残しません。

`data/collector.lock` により同時実行を防ぎ、保持PIDの終了を確認できた場合だけ自動復旧します。稼働PIDまたは状態不明ならロックを奪いません。ローカル単一マシン用であり、クラウドの分散ロックは別途実装します。

NVDはAPIキーなし6.5秒/あり0.7秒の間隔と24時間キャッシュ、1実行10リクエストが既定です。未処理のCVEはlookup-pendingとして次回に回します。EPSS/KEVは6時間、CWEは30日のキャッシュ。EPSS履歴は同じCVE・評価日で重複しません。外部API失敗時は以前の値を保持して取得エラーを記録します。

## 設定

.env.exampleを参考に.envを作成できます。秘密情報はGit管理外です。

| 変数 | 用途・既定 |
|---|---|
| PORT / HOST | 8080 / 127.0.0.1 |
| DATA_DIR | ./data（Git管理外） |
| PUBLIC_BASE_URL | http://localhost:8080。公開前に固定HTTPS URLを設定 |
| NVD_API_KEY | 任意。サーバー側のみ |
| NVD_MAX_REQUESTS_PER_RUN | 10（1〜50） |
| GEMINI_MODEL / GEMINI_API_KEY | 指定モデルはgemini-3.8-flash。現在AIは使用しない |

情報源の権限はconfig/sources.jsonで管理。取得・解析・題名保存・題名表示・事実公開・LOD出力を独立して制御します。

## APIとLOD

| GET | 内容 |
|---|---|
| /healthz | 生存確認 |
| /api/status / /api/collection / /api/sources | 状態、収集履歴、情報源 |
| /api/news（/api/articles） | q/source/type/cve/days/page。1ページ30件 |
| /api/cves（/api/vulnerabilities） | q/minCvss/minEpss/kev。最大300件 |
| /api/incidents | q/type/cause/status/page。1ページ30件 |
| /api/statistics | days=7/30/90/365/all、from/to（YYYY-MM-DD） |
| /api/graph | root、limit（10〜150）、depth（1〜3） |
| /api/dataset | データセット件数・トリプル数・版 |
| /lod/dataset.jsonld / .ttl / .csv | 同じ時点の公開可能なデータを各形式で出力 |
| /lod/metadata.jsonld | DCATメタデータ |
| /lod/cve/{CVE-ID} | 特定CVEの関係データ |
| /id/{type}/{id} | article/cve/cwe/product/incident/relation/classification |
| /vocab/ / /vocab/{term} | 語彙定義 |
| /dataset | データセットの説明 |

個別URIはAccept: application/ld+json、text/turtle、text/htmlに対応。CORSは公開データに対応。120リクエスト/分/IPの制限があります。

独自に作成した関係性データはCC BY 4.0。第三者の題名・本文・要約・事件属性やリスクデータに一律適用しません。現行LODは記事への言及、記事と事案の対応、NVDのCVE/CWE/CPE対応、出典・確実性を出力します。事件の組織名や配信元の分類はUI/APIで各利用条件の下に表示し、LODに含めません。

exportコマンドはJSON-LDとTurtleのRDF同値を検証してから `data/exports/{version}/` に各形式とメタデータを書き、最後にlatest.jsonを切り替えます。失敗時は旧マニフェストを維持。保存版はローカルのみで、公開APIは現在の権限・撤回状態でデータを生成し、停止したソースを古い保存版から配信しません。

## 解釈上の限界

CVEへの言及は悪用を意味しません。CVSSは深刻度、EPSSは今後30日間の実環境での悪用確率の予測で、組織の被害確率ではありません。KEV未登録は悪用実績なしを意味しません。

事件は配信元の事案IDでまとめます。別媒体の同じ組織の記事を根拠なく同一事件として統合しません。委託先での事故と直接原因を分け、人為的ミスや内部不正を題名から推測しません。原因・業種・対策は記載がなければ不明のままです。集計の分母と複数分類、不明値の扱いを画面に表示します。社会全体の事件数・被害発生率を示すものではありません。

## 検証と今後

```powershell
npm.cmd test
npm.cmd run check
npm.cmd run inspect:sources
```

テストは自作fixtureとローカルHTTPで実行し、外部APIを呼びません。inspect:sources、collect、enrichは実接続します。[VALIDATION.md](docs/VALIDATION.md) ではfixtureと実データを区別しています。

Firestore、Cloud Storage、Cloud Run、Scheduler、認証付き管理画面、CI/CDの本番連携は未実装です。課金リソース・IAM設定・本番公開・mainへのpushは承認後。現行JSON保存のままCloud Runに本番配置しません。GitHub ActionsにはCIのみを設定しています。[DEPLOYMENT.md](docs/DEPLOYMENT.md) を参照してください。

ソースコードのライセンスは現時点で未設定。元の仕様は [DEVELOPMENT_SPEC.md](docs/DEVELOPMENT_SPEC.md)、実装状況は [IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md)、LOD構造は [LOD_SPEC.md](docs/LOD_SPEC.md)。


## JPCERT/CC再開（2026-11-28）

ユーザー指示によりJPCERT/CCのRSSを再開。有効な情報源は4つ。公式RSS案内の自由利用に基づき題名・日時・URLを出典付きで扱い、CVEへの言及を抽出。記事本文・画像・要約の取得や転載はしない。統合RSSの他組織ドメインは対象外。Security NEXTは停止を維持する。

## クラウド運用
クラウド保存・収集ジョブ・非公開管理画面の構成と操作は [運用手順](docs/CLOUD_OPERATIONS.md) を参照してください。管理画面は Cloud Run IAM の認証が必要です。
