# Cloud運用

専用リソースのみを jumpeicloud / asia-northeast1 に作成します。
公開サービスと非公開管理サービス、収集ジョブは別のサービスアカウントを使用します。

保存先は非公開Cloud Storageです。state/archive.jsonに収集状態と世代番号で保護されたリースを保存します。更新は世代一致条件付きで行い、120秒のリースを30秒ごとに更新します。停止後は期限後に次の処理が引き継げます。期限切れ処理の書き込みは拒否します。本文は保存しません。

公開サービスのアカウントにはバケット読み取り、収集アカウントにオブジェクト更新を付与します。管理画面には読み取りと対象収集ジョブの起動のみを付与します。バケットの一般公開は禁止です。

管理画面はCloud Run IAMの認証で保護します。`--allow-unauthenticated` を付けないでください。認証済みの運用者は次のコマンドでアクセスします。

```
gcloud run services proxy cyberlodarchive-admin --project jumpeicloud --region asia-northeast1 --port 8082
```

http://127.0.0.1:8082 で状態・履歴・情報源を確認し、収集ジョブを開始できます。運用者に対象サービスのRun Invoker権限が必要です。書き込み要求はJSONと専用ヘッダーを必須にしており、一般フォームからの起動を拒否します。

自動収集はJST 0/6/12/18時。サービスは最小0インスタンスとし、収集ジョブは再試行なし・30分で終了する設定とします。異常時は公開APIの収集状態とCloud Loggingを確認してください。部分失敗でも既存データを保持します。

## デプロイ時の環境変数

- STORAGE_BACKEND=gcs
- ARCHIVE_BUCKET=専用非公開バケット
- PUBLIC_BASE_URL=公開Cloud Run URL（公開後に設定）
- HOST=0.0.0.0
- SCHEDULE_ENABLED=true（Schedulerの有効化後のみ）
- GOOGLE_CLOUD_PROJECT=jumpeicloud（管理サービス）
- CLOUD_REGION=asia-northeast1（管理サービス）

GitHub ActionsはWorkload Identity Federationで認証し、サービスアカウント鍵は保存しません。応募前には公開URL、データ提供条件、ライセンス表示、取得失敗時の運用、実際の自動デプロイ実行結果を確認します。

## Firestore連携
専用Nativeデータベース cyberlodarchive の cla_exports/{version} 配下に、公開可能な記事・CVE・関係・事件と収集ログを構造化して保存します。収集アカウントの権限はこのデータベースだけに限定します。世代別インデックスなので古い収集処理が新しい版を書き換えることはありません。アーカイブ本体と実行リースはCloud Storageで原子的に保護し、閲覧時にはFirestoreを全件走査しません。

## 公開先
公開アプリ: https://cyberlodarchive-331230486346.asia-northeast1.run.app
管理サービス: https://cyberlodarchive-admin-331230486346.asia-northeast1.run.app （Google認証必須）
GitHub mainへのpush後、Actionsがテスト・コンテナ作成・専用リポジトリへのpush・3リソース更新・公開API確認を順に実行します。GitHub側でビルドするため、デプロイアカウントにプロジェクト全体のCloud Build編集権限は付与していません。
