# Google Cloud公開計画

現在はローカル検証用。Dockerfileは将来のコンテナ化用で、本番構築は未実施。ローカルJSONストレージはCloud Runの永続保存に利用しない。

対象は既存プロジェクトjumpeicloud、asia-northeast1。サービスcyberlodarchive、非公開管理サービスcyberlodarchive-admin、Job cyberlodarchive-collector、Scheduler cyberlodarchive-scheduler、Artifact Registry cyberlodarchiveを他アプリと分離する。Firestoreコレクションにはcla_接頭辞を使用する。

初回の課金リソース作成、IAM設定、GitHub連携、本番デプロイ・初回pushは開発者承認後に実施。実行可能な構築スクリプトやデプロイWorkflowは現段階で有効化しない。

承認前に準備する内容：FirestoreRepository、Cloud Storage出力、期限とフェンシングを持つトランザクションロック、管理用IAM認証、非同期Jobs API起動、Secret Manager、最小権限サービスアカウント、予算・ログ保持設定、WIF、public/admin/jobの同一イメージ更新、失敗時の旧版継続とロールバック。

Schedulerは0 */6 * * *、Asia/Tokyo、専用サービスアカウントによるOAuthでJobを起動。GitHub Actionsはmain更新時にCI成功を条件に更新する設計とする。PRへクラウド秘密情報を渡さない。

構築後のCloud Shell実行例：

```bash
gcloud run jobs execute cyberlodarchive-collector --project=jumpeicloud --region=asia-northeast1
```

応募前にLODチャレンジ2026の最新要項と公開維持期間を再確認する。
## 追加開発の検証状況

ローカルの収集安定化、CVEリスク拡充、事件整理、OPEN DATA全形式、グラフ・統計を実装済み。collectは一つのローカルロックで全工程を実行し、版付きエクスポートを生成する。ただしこれは単一マシンのJSONストレージ用であり、分散ジョブのトランザクション/フェンシングやFirestore/Cloud Storageの本番実装を置き換えない。

新たにN3、jsonldをサーバー実行時依存とし、Cytoscape/Chart.jsはnode_modulesの必要な単一ファイルだけを公開サーバー経由で配信する。外部CDNは使用しない。Dockerfileはnpm ci --omit=devでこれらを取り込むが、今回ローカルDockerデーモンがないためコンテナ実行の検証は未実施。
