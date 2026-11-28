# クラウド実接続確認（2026-11-28 JST）

## 確認済み
- 公開URL: https://cyberlodarchive-331230486346.asia-northeast1.run.app
- 公開ニュース98件 / CVE34件 / 事件50件。JPCERT/CC11件は題名表示あり。
- NEWS/CVE/INCIDENT/ANALYTICS/GRAPH/OPEN DATAが使うAPIはHTTP 200。
- JSON-LDとTurtleのRDFグラフは一致。localhostのURIは本番出力に含まれない。
- LOD: 関係906件。題名はAPI表示用で、独自LODのCC BY 4.0対象に含めない。
- 管理サービスの匿名アクセスは403。Google認証後は管理状態の取得200、ジョブ開始202。
- `npm.cmd run admin:proxy` 経由の画面・管理API取得200。トークンはメモリ内で扱う。
- Schedulerによる収集ジョブ実行成功。JST 0/6/12/18時の設定有効。
- 専用Firestoreに公開版メタデータ（98記事、34CVE、906関係）が登録された。
- 期限切れ収集処理の書き込み拒否、二重起動拒否、管理用CSRF対策、JST日付境界を含め51テスト成功。
- npm audit: 既知脆弱性0件（検査時点）。

## 自動デプロイの確認
コミット89bd879のpushを起点に、テスト、監査、鍵不要のGoogle認証、コンテナビルド、公開・管理サービスとジョブの更新、公開API検査まで成功。
https://github.com/KickboxerJ0322/CyberLodArchive/actions/runs/46124763270

## 残る確認・制約
ブラウザ操作環境を利用できなかったため、クラウド版の目視操作は未確認です。HTTP実接続、画面レンダリングfixture、グラフエンジンとRDF解析で検証しました。Gemini分析は実行していません。応募フォームは送信していません。応募者情報・部門・コードライセンスは応募前に確定してください。
