# =====================================================================
#  OTO-GUNCELLE (ECZANE 2) - eczane-stok-2 deposundaki .ps1 ve eklenti
#  dosyalarini GitHub'dan ceker. Son commit degistiyse indirir.
#  Ecz2 GOZCU KULLANMAZ (her is ayri Scheduled Task); bu yuzden gozcunun
#  yaptigi iki isi de burasi saglar: sepet dongusunun gorevi ve gunluk yedek.
#  EczaneStok-Guncelle gorevi ile 30 dk'da bir calisir (gizli.vbs).
#  Kendini de gunceller (listede).
#  NOT: yerel stok feed'leri (rx-satis, rx-kopru vb.) burada guncellenmez.
# =====================================================================
$ErrorActionPreference = "Stop"
$KOK  = "C:\EczaneStok"
$REPO = "Cihanecz/eczane-stok-2"
$dosyalar = "oto-guncelle.ps1", "rx-eksik.ps1", "rx-alim.ps1", "rx-kart.ps1", "rx-kesif.ps1", "sepet-bekci.ps1", "toplayici.ps1", "eklenti/arka.js", "eklenti/as.js", "eklenti/bek.js", "eklenti/bek-ana.js", "eklenti/sancak.js", "eklenti/sancak-ana.js", "eklenti/manifest.json"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
function GLog($m) { try { Add-Content -Path (Join-Path $KOK "guncelle.log") -Value ((Get-Date -Format "yyyy-MM-dd HH:mm:ss") + "  " + $m) -Encoding UTF8 } catch {} }
function Yol($d) { Join-Path $KOK ($d -replace '/', '\') }

# 1) DOSYALAR
try {
  $sha = "$(Invoke-RestMethod -Uri "https://api.github.com/repos/$REPO/commits/main" -Headers @{ Accept = "application/vnd.github.sha"; "User-Agent" = "EczaneStok" } -TimeoutSec 30)".Trim()
  $sf = Join-Path $KOK "surum-tam.txt"      # eski surum-feed.txt yalniz feed dosyalarini anlatiyordu
  $yerel = if (Test-Path $sf) { (Get-Content $sf -Raw).Trim() } else { "" }
  if ($sha -match '^[0-9a-f]{40}$' -and $yerel -ne $sha) {
    New-Item -ItemType Directory -Force -Path (Join-Path $KOK "eklenti") | Out-Null
    # Once hepsini .yeni olarak indir (yarida kalirsa eski dosyalar bozulmasin)
    foreach ($d in $dosyalar) {
      Invoke-WebRequest "https://raw.githubusercontent.com/$REPO/$sha/$d" -UseBasicParsing -OutFile ((Yol $d) + ".yeni") -TimeoutSec 60
      if ((Get-Item ((Yol $d) + ".yeni")).Length -lt 100) { throw "eksik indi: $d" }
    }
    # Degismeyen dosyaya dokunma: toplayici.ps1'in tarihi degisince sepet dongusu yeniden baslar
    $n = 0
    foreach ($d in $dosyalar) {
      $h = Yol $d
      if ((Test-Path $h) -and (Get-FileHash $h).Hash -eq (Get-FileHash "$h.yeni").Hash) { Remove-Item "$h.yeni" -Force } else { Move-Item -Force "$h.yeni" $h; $n++ }
    }
    Set-Content -Path $sf -Value $sha -Encoding ASCII
    GLog ("Guncellendi -> " + $sha.Substring(0, 7) + ", $n dosya")
  }
} catch { GLog ("Hata: " + $_.Exception.Message) }

# 2) SEPET GOREVI: bir kez kurulur; bu gorevin ayni kullanicisi ve ayni gizli baslatmasiyla, 2 dakikada bir bekciyi cagirir
try {
  if ((Test-Path (Yol "sepet-bekci.ps1")) -and -not (Get-ScheduledTask -TaskName "EczaneStok-Sepet" -ErrorAction SilentlyContinue)) {
    $g = Get-ScheduledTask -TaskName "EczaneStok-Guncelle"
    $e = @($g.Actions)[0]; $arg = "$($e.Arguments)" -replace 'oto-guncelle\.ps1', 'sepet-bekci.ps1'
    if ($arg -notmatch 'sepet-bekci\.ps1') { throw "gorev satiri taninmadi" }
    $p = @{ Execute = $e.Execute; Argument = $arg }; if ($e.WorkingDirectory) { $p.WorkingDirectory = $e.WorkingDirectory }
    $t = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 2)
    $s = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew
    Register-ScheduledTask -TaskName "EczaneStok-Sepet" -Action (New-ScheduledTaskAction @p) -Trigger $t -Settings $s -Principal $g.Principal | Out-Null
    GLog "Sepet gorevi kuruldu"
  }
} catch { GLog ("Sepet gorevi kurulamadi: " + $_.Exception.Message); try { & (Yol "sepet-bekci.ps1") } catch {} }

# 3) YEDEK: gunde bir, 18:00'den sonra (dun alinamadiysa hemen). Buluttan yalniz okur; Rx'e ve ekrana dokunmaz.
try {
  $y = Join-Path $KOK "yedek"; $bu = Get-Date
  $var = { param($d) Test-Path (Join-Path $y ("yedek-" + $d.ToString("yyyy-MM-dd") + ".json.gz")) }
  if ((Test-Path (Join-Path $KOK "giris.dat")) -and (Test-Path (Join-Path $KOK "surum-tam.txt")) -and -not (& $var $bu) -and ($bu.Hour -ge 18 -or -not (& $var $bu.AddDays(-1)))) {
    $null = (New-Object -ComObject WScript.Shell).Run("powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$KOK\toplayici.ps1`" -Asama yedek", 0, $false)
  }
} catch { GLog ("Yedek: " + $_.Exception.Message) }
