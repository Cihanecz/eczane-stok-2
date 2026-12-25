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

# PENCERE PARLAMASIN: zamanlanmis gorev dogrudan powershell.exe calistirirsa siyah pencere bir an gorunur (-WindowStyle Hidden yetmez).
# Bize ait boyle gorevler wscript + gizli-gorev.vbs ile calisacak hale getirilir; saat, yetki ve ayarlari degismez, eski hali gorev-yedek klasorunde durur.
function GorevleriGizle {
  try {
    $vbs = Join-Path $KOK "gizli-gorev.vbs"
    $icerik = @'
Dim s, i, a
s = ""
For i = 1 To WScript.Arguments.Count - 1
  a = WScript.Arguments(i)
  If a = "" Or InStr(a, " ") > 0 Then a = """" & a & """"
  s = s & " " & a
Next
WScript.Quit CreateObject("WScript.Shell").Run("""" & WScript.Arguments(0) & """" & s, 0, True)
'@
    foreach ($t in @(Get-ScheduledTask -ErrorAction Stop | Where-Object { $_.TaskPath -notlike '\Microsoft\*' })) {
      try {
        $e = @($t.Actions); if ($e.Count -ne 1 -or "$($e[0].Execute)" -notmatch '(^|\\)(powershell|pwsh)(\.exe)?"?$') { continue }
        $arg = "$($e[0].Arguments)"; if ($arg -notmatch [regex]::Escape($KOK) -and "$($e[0].WorkingDirectory)".TrimEnd('\') -ne $KOK) { continue }
        if ($arg -match '-(c|command|e|enc|encodedcommand)\s' -or "$($t.Principal.LogonType)" -notmatch 'Interactive|Group') { continue }   # tirnakli komut satirina ve zaten gorunmeyen gorevlere dokunma
        if ($arg -match 'gozcu\.ps1' -and (Test-Path (Join-Path $KOK "baslat.vbs"))) { $yeni = "`"$KOK\baslat.vbs`"" }                # gozcu: beklemeden baslatir, guncelleme sonrasi yeniden acilabilsin
        else { if (-not (Test-Path $vbs)) { Set-Content -Path $vbs -Value $icerik -Encoding ASCII }; $yeni = "`"$vbs`" `"$("$($e[0].Execute)".Trim('"'))`" $arg" }
        $yd = Join-Path $KOK "gorev-yedek"; New-Item -ItemType Directory -Force -Path $yd | Out-Null
        $yf = Join-Path $yd (($t.TaskName -replace '[^\w\- ]', '_') + ".xml")
        if (-not (Test-Path $yf)) { Export-ScheduledTask -TaskName $t.TaskName -TaskPath $t.TaskPath -ErrorAction Stop | Set-Content -Path $yf -Encoding Unicode }
        $p = @{ Execute = (Join-Path $env:WINDIR "System32\wscript.exe"); Argument = $yeni }; if ($e[0].WorkingDirectory) { $p.WorkingDirectory = $e[0].WorkingDirectory }
        Set-ScheduledTask -TaskName $t.TaskName -TaskPath $t.TaskPath -Action (New-ScheduledTaskAction @p) -ErrorAction Stop | Out-Null
        GLog ("Gorev gizli baslatmaya cevrildi: " + $t.TaskName)
      } catch { GLog ("Gorev cevrilemedi: " + $t.TaskName + ": " + $_.Exception.Message) }
    }
  } catch { }
}
GorevleriGizle

# 3) YEDEK: gunde bir, 18:00'den sonra (dun alinamadiysa hemen). Buluttan yalniz okur; Rx'e ve ekrana dokunmaz.
try {
  $y = Join-Path $KOK "yedek"; $bu = Get-Date
  $var = { param($d) Test-Path (Join-Path $y ("yedek-" + $d.ToString("yyyy-MM-dd") + ".json.gz")) }
  if ((Test-Path (Join-Path $KOK "giris.dat")) -and (Test-Path (Join-Path $KOK "surum-tam.txt")) -and -not (& $var $bu) -and ($bu.Hour -ge 18 -or -not (& $var $bu.AddDays(-1)))) {
    $null = (New-Object -ComObject WScript.Shell).Run("powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$KOK\toplayici.ps1`" -Asama yedek", 0, $false)
  }
} catch { GLog ("Yedek: " + $_.Exception.Message) }
