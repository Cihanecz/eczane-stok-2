# SEPET BEKCISI (Eczane 2): "sepete ekle" ve "depolarda ara" isteklerini isleyen surekli dongu acik mi bakar, degilse acar.
# EczaneStok-Sepet gorevi 2 dakikada bir cagirir. Rx'e ve ekrana dokunmaz.
$KOK = "C:\EczaneStok"
if (-not (Test-Path (Join-Path $KOK "giris.dat")) -or -not (Test-Path (Join-Path $KOK "toplayici.ps1"))) { return }
$m = $null
try { if ([Threading.Mutex]::TryOpenExisting("Global\EczaneStokSepet", [ref]$m)) { $m.Dispose(); return } } catch { return }   # dongu zaten acik
$null = (New-Object -ComObject WScript.Shell).Run("powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$KOK\toplayici.ps1`" -Asama sepetdongu", 0, $false)
