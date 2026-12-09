param(
  [ValidateSet("phase1", "phase2", "phase3", "all-core")]
  [string]$Pack = "phase1",
  [string]$TextbookRoot = "D:\07.日语口语",
  [string]$OutBase = "D:\07.日语口语\_手机离线导入包"
)

$ErrorActionPreference = "Stop"

function CopyItemSafe([string]$Src, [string]$Dst) {
  if (-not (Test-Path -LiteralPath $Src)) {
    Write-Warning "跳过缺失路径：$Src"
    return
  }
  $parent = Split-Path -Parent $Dst
  New-Item -ItemType Directory -Force -Path $parent | Out-Null
  Copy-Item -LiteralPath $Src -Destination $Dst -Recurse -Force
  Write-Output ("[OK] " + (Split-Path $Src -Leaf))
}

$dest = Join-Path $OutBase $Pack
New-Item -ItemType Directory -Force -Path $dest | Out-Null
Write-Output "正在打包 [$Pack] 到：$dest"

# Always include the 9-page planning PDF
CopyItemSafe (Join-Path $TextbookRoot "日语口语10个月蜕变规划_COBOL云迁移赴日专版.pdf") (Join-Path $dest "00_10个月蜕变规划专版.pdf")

if ($Pack -eq "phase1" -or $Pack -eq "all-core") {
  $p1 = Join-Path $dest "Phase1_Shadowing初中级"
  CopyItemSafe (Join-Path $TextbookRoot "02.《シャドーイング もっと話せる日本語》口语\シャドーイング もっと話せる日本語 初～中級編 (古本裕美, 迫田久美子).pdf") (Join-Path $p1 "Shadowing_初中级.pdf")
  CopyItemSafe (Join-Path $TextbookRoot "02.《シャドーイング もっと話せる日本語》口语\初级") (Join-Path $p1 "mp3")

  $n2 = Join-Path $dest "Phase1_你好日语2"
  CopyItemSafe (Join-Path $TextbookRoot "01.《你好！日语》口语教材\你好！日语 _ 2.pdf") (Join-Path $n2 "你好日语2.pdf")
  CopyItemSafe (Join-Path $TextbookRoot "01.《你好！日语》口语教材\《你好！日语2》mp3") (Join-Path $n2 "mp3")
}

if ($Pack -eq "phase2" -or $Pack -eq "all-core") {
  $p2 = Join-Path $dest "Phase2_Shadowing中高级"
  CopyItemSafe (Join-Path $TextbookRoot "02.《シャドーイング もっと話せる日本語》口语\シャドーイング もっと話せる日本語 中～上級編 (古本裕美 , 迫田久美子) .pdf") (Join-Path $p2 "Shadowing_中高级.pdf")
  CopyItemSafe (Join-Path $TextbookRoot "02.《シャドーイング もっと話せる日本語》口语\中高级") (Join-Path $p2 "mp3")

  $dk = Join-Path $dest "Phase2_できる中级"
  CopyItemSafe (Join-Path $TextbookRoot "01.《你好！日语》口语教材\できる日本語　中級 (嶋田和子) (Z-Library).pdf") (Join-Path $dk "できる日本语_中级.pdf")
  CopyItemSafe (Join-Path $TextbookRoot "01.《你好！日语》口语教材\《你好！日语3》mp3") (Join-Path $dk "mp3")

  $b1 = Join-Path $dest "Phase2_まるごと中级1"
  CopyItemSafe (Join-Path $TextbookRoot "03.《まるごと》口语系列教材全9本PDF（含音频）\Maruゴト文化 中級1.pdf") (Join-Path $b1 "Marugoto_中级1.pdf")
  CopyItemSafe (Join-Path $TextbookRoot "03.《まるごと》口语系列教材全9本PDF（含音频）\B1") (Join-Path $b1 "mp3")
}

if ($Pack -eq "phase3" -or $Pack -eq "all-core") {
  $b2 = Join-Path $dest "Phase3_まるごと中级2"
  CopyItemSafe (Join-Path $TextbookRoot "03.《まるごと》口语系列教材全9本PDF（含音频）\Maruゴト 中級２.pdf") (Join-Path $b2 "Marugoto_中级2.pdf")
  CopyItemSafe (Join-Path $TextbookRoot "03.《まるごと》口语系列教材全9本PDF（含音频）\B1-2（中級2）") (Join-Path $b2 "mp3")
}

$totalMB = [math]::Round(((Get-ChildItem -LiteralPath $dest -Recurse -File | Measure-Object -Property Length -Sum).Sum / 1MB), 1)
Write-Output ""
Write-Output "=== 完成！总大小：${totalMB} MB ==="
Write-Output "将 $dest 拷贝到手机（USB / 微信 / 网盘），在 KoePath App「教材书架 → 离线导入」选择对应 PDF 和 mp3 即可彻底脱离电脑使用！"
