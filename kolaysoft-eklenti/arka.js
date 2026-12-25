// Kolaysoft Köprüsü - ARKA PLAN (günde BİR kez)
// Her gün Chrome açıldıktan birkaç dakika sonra kendi sekmesini arka planda açar, Giden / Gelen /
// e-Arşiv listelerine bakar ve sekmeyi KAPATIR (1-2 dakika). O gün bir daha açmaz.
// Kolaysoft oturumu kapalıysa hemen kapatır, ertesi güne kadar yeniden denemez.
// Yalnız kendi açtığı sekmeyi kapatır; kullanıcının Kolaysoft sekmelerine dokunmaz.
const SAYFALAR = [
  "https://portal.eczacikartfatura.com/accounting/eInvoiceOutbox#ksauto",
  "https://portal.eczacikartfatura.com/accounting/eInvoiceInbox#ksauto",
  "https://portal.eczacikartfatura.com/accounting/eAInvoice#ksauto"
];
const SAYFA_SN = 16;                       // liste gelsin + fatura programa yazılsın
const bekle = ms => new Promise(r => setTimeout(r, ms));
const bugun = () => { const d = new Date(); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); };

function kur() { chrome.alarms.create("ks-tara", { periodInMinutes: 30, delayInMinutes: 3 }); }  // yalnız "bugün bakıldı mı" sorusu
chrome.runtime.onInstalled.addListener(kur);
chrome.runtime.onStartup.addListener(kur);
chrome.alarms.onAlarm.addListener(a => { if (a.name === "ks-tara") gunluk(); });

let calisiyor = false;

// yarıda kalmış (Chrome arka planı durdurmuş) taramanın sekmesi açık kaldıysa kapat
async function artikKapat() {
  const { ks_sekme } = await chrome.storage.local.get("ks_sekme");
  if (ks_sekme == null) return;
  try { const t = await chrome.tabs.get(ks_sekme); if ((t.url || "").startsWith("https://portal.eczacikartfatura.com/") && !t.active) await chrome.tabs.remove(ks_sekme); } catch (e) { /* zaten kapalı */ }
  await chrome.storage.local.remove("ks_sekme");
}
async function yuklenmesiniBekle(id, sn = 40) {
  for (let i = 0; i < sn * 2; i++) {
    await bekle(500);
    const t = await chrome.tabs.get(id);   // sekmeyi kullanıcı kapattıysa hata verir, tarama biter
    if (t.status === "complete") return t;
  }
  return chrome.tabs.get(id);
}
async function gunluk() {
  if (calisiyor) return; calisiyor = true;
  let id = null;
  try {
    await artikKapat();
    const { ks_gun } = await chrome.storage.local.get("ks_gun");
    if (ks_gun === bugun()) return;
    await chrome.storage.local.set({ ks_gun: bugun() });          // önce yaz: ne olursa olsun günde tek deneme
    const t = await chrome.tabs.create({ url: SAYFALAR[0], active: false });
    id = t.id; await chrome.storage.local.set({ ks_sekme: id });
    for (let i = 0; i < SAYFALAR.length; i++) {
      if (i) await chrome.tabs.update(id, { url: SAYFALAR[i] });
      await yuklenmesiniBekle(id);
      await bekle(4000);
      const s = await chrome.tabs.get(id);
      if (!/\/accounting\//i.test(s.url || "")) break;            // giriş ekranına atmış: oturum kapalı
      for (let k = 0; k < SAYFA_SN - 4; k++) { await bekle(1000); await chrome.tabs.get(id); }
    }
  } catch (e) { /* sekme kapatılmış ya da internet yok: yarın yeniden */ }
  finally {
    if (id != null) { try { await chrome.tabs.remove(id); } catch (e) {} try { await chrome.storage.local.remove("ks_sekme"); } catch (e) {} }
    calisiyor = false;
  }
}
