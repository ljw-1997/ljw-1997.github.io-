# Supabase Storage 单文件上传上限

知行台 V21.0.6 将图片和普通附件的单文件上限统一设置为 Supabase Free 套餐允许的最大值：

- 产品限制：50 MB
- 客户端/Storage Bucket 精确字节值：50 MiB = 52,428,800 bytes
- 限制范围：在线上传、离线本地暂存、旧 Base64 媒体迁移
- 适用对象：知识卡片内嵌图片和附件

## 必须设置 Supabase 项目全局限制

Supabase 的全局文件大小限制由项目设置管理，不能通过此项目的 SQL 文件自动更改。请在 Supabase Dashboard 中执行：

1. 打开项目 **Storage → Settings**。
2. 找到 **Global file size limit**。
3. 将其设为 **50 MB**（Free 套餐最高值）。
4. 保存设置。

Free 套餐的全局上限不能高于 50 MB。若项目全局值低于 50 MB，实际生效值仍是较低的全局值。

## 设置 Bucket 级限制

在 Dashboard 的 SQL Editor 中执行或重新执行：

```text
supabase/sql/storage-media.sql
```

该 SQL 将私有 `knowledge-media` Bucket 的 `file_size_limit` 设置为 `52428800` 字节，并保留用户 UUID 目录 RLS 策略。SQL 可重复执行。

## 应用层保护

应用会在读取文件/上传前先检查文件大小；同步客户端再次检查，且旧 Data URL 迁移调用同一校验。超限文件不会进入上传请求，也不会在离线模式写入正文。Supabase Storage 服务端还会按全局与 Bucket 限制拒绝超限对象。

## 注意事项

- 50 MB 是单个对象的最大大小，不是 Storage 总容量。Supabase Free 当前 Storage 总配额为 1 GB，和单文件上限是两项不同限制。
- 不建议用多个分片规避单文件限制；需要更大文件时，应升级套餐或调整产品存储方案。
- Supabase Free 的计划上限及项目实际 Global file size limit 可能随套餐/项目设置变化，部署前应在 Dashboard 核对。

## 官方依据

- [Supabase Storage upload limits](https://supabase.com/docs/guides/storage/uploads/file-limits)
- [Supabase Pricing](https://supabase.com/pricing)
- [Supabase Creating Buckets / restricting uploads](https://supabase.com/docs/guides/storage/buckets/creating-buckets)
