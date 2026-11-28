# LOD仕様

PUBLIC_BASE_URLを基準とし、記事メタデータ、CVE、CWE、製品、事件、分類、関係に安定したHTTP URIを与える。現時点はローカル開発であり、外部から参照できる固定HTTPS URIの設定と公開は本番構築時に行う。

| リソース | パス |
|---|---|
| 記事メタデータ | /id/article/{sourceIdと正規化URLのハッシュ} |
| CVE | /id/cve/{CVE-ID} |
| CWE | /id/cwe/{CWE-ID} |
| 製品 | /id/product/{CPEのハッシュ} |
| 事件 | /id/incident/{情報源と事案IDのハッシュ} |
| 分類 | /id/classification/{分類ID} |
| 関係 | /id/relation/{関係ID} |
| データセット | /dataset |
| 語彙 | /vocab/ と /vocab/{term} |

## 出力

JSON-LDとTurtleは同じRDFグラフ。jsonldとN3で変換し、正規化したRDFを比較して同値検証する。CSVはsubject/predicate/object/evidence/status/methodの関係一覧。DCATメタデータには配布先、更新時刻、版、ライセンス範囲を記載する。

- /lod/dataset.jsonld : application/ld+json
- /lod/dataset.ttl : text/turtle
- /lod/dataset.csv : text/csv
- /lod/metadata.jsonld : データセットメタデータ
- /lod/cve/{CVE-ID} : 対象CVEの部分グラフ

個別URI・語彙URIはAcceptヘッダーによりJSON-LD、Turtle、HTMLを返す。未指定ではJSON-LD。ブラウザでは説明ページを表示する。CVE個別データには関連する入方向の関係も含める。CORSと120リクエスト/分/IPの制限を設ける。

## モデル

- cla:ArticleRecordはCLAの記事レコード。cla:describesArticleで原記事URLを参照する。原記事URLはschema:NewsArticleとして別に扱う。
- 原記事URL -- schema:mentions --> CLAのCVE URI。CVEへの言及であり悪用の断定ではない。
- CVE -- cla:hasWeakness --> CWE。根拠はNVDの説明ページ。
- CVE -- cla:affectsProduct --> CPEで識別した製品。根拠はNVD。
- 原記事URL -- cla:reportsIncident --> 事件。根拠は配信元の事案IDとURL。
- 各関係をrdf:Statementで表し、rdf:subject/predicate/object、prov:wasDerivedFrom、cla:assertionStatus、cla:extractionMethodを付ける。
- 分類はSKOS ConceptとConceptSchemeで識別し、日本語ラベル・定義を公開する。
- NVD/CWEの説明ページはschema:subjectOfで参照する。説明ページを脆弱性そのものと同一視せず、owl:sameAsは使用しない。

公開されるのは有効ソース、factsPublic/lodExportが真、reported/confirmed、未撤回、publicExportAllowedのデータのみ。ソースを無効化した場合は記事・関連CVE・関係・個別URIも公開から除外する。分類・データセット説明はソース停止後も公開する。

## ライセンスの範囲

CC BY 4.0はCLAが独自に生成した関係性を対象とする。第三者の題名・本文・要約・配信元の事件属性・NVD/CWE説明文・EPSS等の原値は含めない。事件は識別子と出典だけをLOD化し、配信元の組織名・原因分類・被害件数は各条件の下でUI/APIに表示する。元のニュース記事をオープンデータとして再公開しない。

## ローカルの版管理

exportまたはcollectの最終段階で、公開可能な状態を一度読み、全形式を生成・RDF同値を検証する。data/exports/{content-policy-hash}/へ保存後、latest.jsonを原子的に切り替える。検証失敗時に旧マニフェストを変更しない。保存済みの同じ版を再選択する場合も最新ポインターを更新する。

保存版はローカルのみ。公開APIは現在の権限・撤回状態から生成する。古い保存版をWebから直接配信せず、停止済み情報源のデータが残ることを防ぐ。Cloud Storageへの保存・公開は未実装。
