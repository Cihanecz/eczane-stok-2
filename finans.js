/* 💰 Finans — yalnız Eczane 2. Tutarlar şifresiyle açılır.
   Veri: ayar tablosunda "finans" (tek liste, kayıt kayıt birleştirilir) ve "finans_arsiv" (eski programın tam kaydı).
   Tutarlar kuruş (tam sayı) tutulur. Borcun ödenen kısmı ayrıca saklanmaz, ödemelerden hesaplanır. */
const FIN = (()=>{
  let l = [], O = null, yuklu = false, sekme = "odenecek", ara = "", rx = null, rxT = 0, rxHata = "", kolay = null, arsiv = null, gelirAy = null, sonIslem = null, acikAy = new Set(), ayF = null, vurgu = null, tkAy = null, tkGun = null, gdAy = null, sgkF = null, sgkT = 0, sgkHata = "", sgkTani = null, kzB = null, kzS = null, gunC = [], satAy = {}, kzHata = "", sonTik = 0, gelirT = 0;
  const SEKME = [["odenecek","📌 Ödenecekler"],["takvim","📅 Takvim"],["karzarar","📈 Kâr zarar"],["odenen","✅ Ödenenler"],["aylar","📊 Aylar"],["depo","🚚 Depolar"],["sgk","⚖️ SGK ve depo"],["sabit","🔁 Kira, maaş"],["gelir","💵 Gelir"],["firma","🏢 Firmalar"],["kart","💳 Kartlar"],["gecmis","🗂 Geçmiş"]];
  const YONTEM = { havale:"Havale", kredi_karti:"Kredi kartı", nakit:"Nakit", cek:"Çek" };
  const AY = ["Ocak","Şubat","Mart","Nisan","Mayıs","Haziran","Temmuz","Ağustos","Eylül","Ekim","Kasım","Aralık"];
  const gunEk = n => n+"'"+(({10:"u",20:"si",30:"u"})[n]||["","i","si","ü","ü","i","sı","si","i","u"][n%10]);
  const KURAL = { ay:3, gun:15 };   // aralık faturası → 15 mart
  const bugun = () => gunStr(new Date()), kr = k => tl((k||0)/100), yeniId = () => "f"+Date.now().toString(36)+Math.random().toString(36).slice(2,8);
  const ayAd = a => AY[+a.slice(5,7)-1]+" "+a.slice(0,4);
  const ayEkle = (a,n) => { const t=(+a.slice(0,4))*12+(+a.slice(5,7))-1+n; return Math.floor(t/12)+"-"+String(t%12+1).padStart(2,"0"); };
  const gunle = (a,g) => { const son=new Date(+a.slice(0,4), +a.slice(5,7), 0).getDate(); return a+"-"+String(Math.min(g,son)).padStart(2,"0"); };
  const var_ = t => l.filter(x=>x.t===t && !x.sil), bul = id => l.find(x=>x.id===id);
  const firmaAd = id => (bul(id)||{}).ad || "", katAd = id => (bul(id)||{}).ad || "";
  const borcAd = b => firmaAd(b.firma) || b.ad || katAd(b.kat) || "Borç", borcAlt = b => [katAd(b.kat), b.firma ? b.ad : "", b.fatno ? "Fatura "+b.fatno : ""].filter(x=>String(x||"").trim()).join(" · ");
  // "1.250,50" · "52.000" · "1250.5" → kuruş; okunamazsa null
  function kurus(s){ s=String(s||"").replace(/[^\d.,]/g,""); if(!s) return null;
    if(s.includes(",")) s=s.replace(/\./g,"").replace(",","."); else if(/^\d{1,3}(\.\d{3})+$/.test(s)) s=s.replace(/\./g,"");
    const n=Number(s); return isFinite(n) && n>=0 ? Math.round(n*100) : null; }
  const yaz = k => ((k||0)/100).toLocaleString("tr-TR",{ minimumFractionDigits:k%100?2:0, maximumFractionDigits:2 });
  function hesap(){ const o=new Map(); for(const p of var_("odeme")) for(const d of p.dagit||[]) o.set(d.b,(o.get(d.b)||0)+d.k); return o; }
  function acik(){ const o=hesap(); return var_("borc").map(b=>({ b, kalan:b.tutar-(o.get(b.id)||0), odenen:o.get(b.id)||0, g:gunFarki(b.vade) })).filter(x=>x.kalan>0).sort((a,b)=>a.b.vade<b.b.vade?-1:a.b.vade>b.b.vade?1:0); }
  const kaydet = () => arkadaKaydet(O);
  function hazirla(){ if(!O) O = ortak({ ad:"finans", al:()=>l, koy:y=>{ l=y; }, coz:y=>(Array.isArray(y)?y:[]).filter(x=>x && x.id && x.t), paket:()=>l }); }
  function unut(){ if(O && kirli(O)) return; l=[]; yuklu=false; rx=null; kolay=null; arsiv=null; gelirAy=null; sgkF=null; sgkTani=null; gunC=[]; satAy={}; sonIslem=null; ara=""; if(O) O.baz=null; }

  /* kira / maaş: yalnız EKLENDİKTEN SONRAKİ günler. Vadesine 30 gün kala borç yazılır; aynı ay iki kez yazılmaz */
  function sonrakiVade(gun){ const b=bugun(), v=gunle(b.slice(0,7),gun); return v>b ? v : gunle(ayEkle(b,1),gun); }
  const dogum = r => r.giris || (/^f[0-9a-z]{14}$/.test(r.id) ? gunStr(new Date(parseInt(r.id.slice(1,9),36))) : null);
  function tekrarUret(){ let n=0; const o=hesap();
    for(const r of var_("tekrar")){ const d=dogum(r);
      if(d) for(const b of var_("borc")) if(b.tekrar===r.id && b.vade<=d && !b.tmz && !o.get(b.id)){ b.sil=new Date().toISOString(); n++; }   // eklenmeden önceki güne yazılmış, ödenmemiş
      if(!r.aktif || !r.sonraki) continue;
      for(let i=0;i<24 && gunFarki(r.sonraki)<=Math.max(30,r.once||0);i++){ const v=r.sonraki;
        if((!d || v>d) && !l.some(x=>x.t==="borc" && x.tekrar===r.id && x.vade.slice(0,7)===v.slice(0,7))) l.push({ id:"t_"+r.id+"_"+v, t:"borc", ad:r.ad, kat:r.kat||null, firma:r.firma||null, vade:v, tutar:r.tutar, tekrar:r.id, giris:bugun() });
        r.sonraki=gunle(ayEkle(v,1), r.gun); n++; } }
    return n; }
  // henüz borca yazılmamış kira/maaş (takvim ve ay görünümü için); kaydedilmez
  function planli(a){ const s=[]; for(const r of var_("tekrar")){ if(!r.aktif || !r.sonraki) continue; const v=gunle(a,r.gun); if(v>=r.sonraki && !l.some(x=>x.t==="borc" && x.tekrar===r.id && x.vade.slice(0,7)===a)) s.push({ r, vade:v, k:r.tutar }); } return s; }
  const gelenecek = r => l.filter(b=>b.t==="borc" && !b.sil && b.tekrar===r.id && b.vade>bugun() && !hesap().get(b.id));

  /* eski programın yedeği → bizim kayıtlar. Şifre ve hesap bilgileri ALINMAZ. */
  function cevir(y){
    if(!y || y.format!=="istiklal-ustun-eczanesi-backup" || !y.tables || !Array.isArray(y.tables.debts)) throw new Error("Bu dosya Finans programının yedeği değil.");
    const T=y.tables, s=[], g=x=>x?String(x).slice(0,10):null, d=(n)=>(T[n]||[]).filter(x=>!x.deleted_at);
    for(const n in y.counts||{}) if(Array.isArray(T[n]) && T[n].length!==y.counts[n]) throw new Error("Yedek eksik görünüyor ("+n+").");
    for(const k of d("categories")) s.push({ id:k.id, t:"kat", ad:k.name, yon:k.kind==="income"?"gelir":"gider" });
    for(const c of d("counterparties")) s.push({ id:c.id, t:"firma", ad:c.name, tur:c.type, kat:c.default_category_id||null });
    for(const b of d("debts")) s.push({ id:b.id, t:"borc", firma:b.counterparty_id||null, kat:b.category_id||null, ad:b.description||"", vade:g(b.due_date), tutar:b.amount_kurus, tekrar:b.recurring_id||null, fatno:b.invoice_no||null, not:b.notes||null, giris:g(b.created_at) });
    const dg={}; for(const a of T.payment_allocations||[]) (dg[a.payment_id]=dg[a.payment_id]||[]).push({ b:a.debt_id, k:a.amount_kurus });
    for(const p of d("payments")) s.push({ id:p.id, t:"odeme", tarih:g(p.payment_date), tutar:p.amount_kurus, yontem:p.method, firma:p.counterparty_id||null, kat:p.category_id||null, not:p.description||p.notes||null, dagit:dg[p.id]||[] });
    for(const k of d("credit_cards")) s.push({ id:k.id, t:"kart", ad:k.name, limit:k.limit_kurus, borc:k.current_debt_kurus, kesim:k.statement_day||null, son:g(k.due_date), guncel:g(k.updated_at) });
    for(const r of d("recurring_transactions")) s.push({ id:r.id, t:"tekrar", ad:r.name, kat:r.category_id||null, firma:r.counterparty_id||null, tutar:r.amount_kurus, gun:+String(r.next_date||r.start_date).slice(8,10), sonraki:g(r.next_date), once:r.lead_days||0, aktif:!!r.is_active });
    for(const i of d("incomes")) s.push({ id:i.id, t:"gelir", tarih:g(i.received_date||i.income_date), tutar:i.amount_kurus, firma:i.counterparty_id||null, kat:i.category_id||null, not:i.description||i.notes||null });
    // denetim: eski programın "ödenen" rakamı ile bizim hesap aynı mı
    const o={}; for(const x of s) if(x.t==="odeme") for(const a of x.dagit) o[a.b]=(o[a.b]||0)+a.k;
    const fark=d("debts").filter(b=>(o[b.id]||0)!==b.paid_kurus).length;
    const temiz=x=>{ if(Array.isArray(x)) return x.map(temiz); if(x && typeof x==="object"){ const c={}; for(const k in x) if(!/pass|hash|salt|iterations|email|token|secret/i.test(k)) c[k]=temiz(x[k]); return c; }
      return typeof x==="string" && /^\s*\{/.test(x) && /pass|hash|salt|token|secret/i.test(x) ? "" : x; };
    const ham={}; for(const n in T) if(n!=="users") ham[n]=temiz(n==="settings" ? T[n].filter(a=>!/lock|hash|salt|iterations/i.test(a.key)) : T[n]);
    return { s, fark, arsiv:{ yedek:y.created_at, yuklendi:new Date().toISOString(), ham } };
  }

  /* ---------- SGK faturaları (Kolaysoft → kendiliğinden) ----------
     normal: ağustos faturası → 15 kasım.  kan ürünü: ayın ortasında kesilen → o ayın son günü, ay sonunda kesilen → sonraki ayın 15'i.
     Ayın ilk 7 gününde kesilen, önceki ayın sonu sayılır. Hesaplanan hiçbir şey kaydedilmez; yalnız kullanıcının düzeltmesi (sgf_…) kaydedilir. */
  const ayKoy = t => +t.slice(8,10)<=7 ? ayEkle(t.slice(0,7),-1) : t.slice(0,7), sonGun = a => gunle(a,31);
  const ortada = t => +t.slice(8,10)>7 && +t.slice(8,10)<=22;
  const sgkGun = (t,kan) => !kan ? gunle(ayEkle(ayKoy(t),3),15) : ortada(t) ? sonGun(t.slice(0,7)) : gunle(ayEkle(ayKoy(t),1),15);
  const kanYazi = v => { let s; try{ s=JSON.stringify(v); }catch(e){ return false; } return /kan[\s_-]*[uü]r[uü]n/.test(s.toLocaleLowerCase("tr").replace(/ı/g,"i")); };
  const duzAd = t => String(t||"").toLocaleLowerCase("tr").replace(/ı/g,"i").replace(/ü/g,"u").replace(/ö/g,"o").replace(/ş/g,"s").replace(/ç/g,"c").replace(/ğ/g,"g").replace(/\s+/g," ").trim();
  const aliciKey = o => { const v=String(o.destinationId||"").replace(/\D/g,""); return v.length>=10?"v"+v:"u"+String(o.destinationTitle||"").toLocaleLowerCase("tr").trim(); };
  function fatTarih(o){ for(const h of [o.documentIssueDate,o.documentDate,o.receivedDate]){ if(h==null||h==="") continue; const t=String(h), m=t.match(/(\d{4})-(\d\d)-(\d\d)/), n=t.match(/(\d\d)[.\/-](\d\d)[.\/-](\d{4})/); if(m) return m[0]; if(n) return n[3]+"-"+n[2]+"-"+n[1]; const d=new Date(/^\d{12,}$/.test(t)?+t:t); if(!isNaN(d) && d.getFullYear()>2000) return gunStr(d); } return null; }
  const fatTutar = o => { for(const w of [o.invoiceTotal,o.taxInclusiveAmount,o.payableAmount]){ const k=typeof w==="number"?Math.round(w*100):kurus(w)||0; if(k>0) return k; } return 0; };
  async function sgkOku(){ if(sgkF && Date.now()-sgkT<600000) return false; sgkHata="";
    try{ const cr=await ayarOku("muh_cari").catch(()=>null), dr=await ayarOku("muh_kopru_durum").catch(()=>null), G=new Map(), A=new Map(), sec=new Set((bul("ayar_sgk")||{}).al||[]); let cari={}, zaman=null, say=0, ilk=null, son=null;
      try{ cari=cr?JSON.parse(cr.deger):{}; }catch(e){} try{ zaman=dr?JSON.parse(dr.deger).zaman:null; }catch(e){}
      for(const ad of ["muh_ham_giden","muh_ham_diger","muh_ham_earsiv"]){ if(G.size) break; const g=await ayarOku(ad); if(!g) continue;
        for(const o of JSON.parse(g.deger)){ if(!o || o.isCancelled==1 || o.isCancelled===true) continue; const t=fatTarih(o), k=fatTutar(o), key=aliciKey(o), id=String(o.documentUuid||o.documentId||o.recordId||"");
          if(ad==="muh_ham_giden"){ say++; if(t){ if(!ilk||t<ilk) ilk=t; if(!son||t>son) son=t; } }
          const sgk=/(^|[^a-z])sgk([^a-z]|$)|sosyal guvenlik|medula/.test(duzAd(o.destinationTitle)) || (cari[key]&&cari[key].kategori==="SGK") || sec.has(key);
          if(sgk){ if(t && k>0 && id) G.set(id,{ id, no:String(o.documentId||""), tarih:t, tutar:k, kanOto:kanYazi(o), key }); }
          else if(ad!=="muh_ham_earsiv" && o.destinationTitle){ const x=A.get(key)||{ key, ad:String(o.destinationTitle).trim(), n:0, k:0 }; x.n++; x.k+=k; A.set(key,x); } } }
      sgkF=[...G.values()].sort((a,b)=>a.tarih<b.tarih?1:-1); sgkTani={ say, ilk, son, zaman, alici:[...A.values()].sort((a,b)=>b.k-a.k).slice(0,12) }; sgkT=Date.now(); }catch(e){ sgkHata=hataMetni(e); if(!sgkF) sgkF=[]; }
    return true; }
  // fatura neden yok: kullanıcının kendi başına çözebileceği şekilde söyler
  function sgkNeden(){ const T=sgkTani; if(!T || sgkHata) return ""; const by=bugun().slice(0,7), ek=[1,2,3].map(i=>ayEkle(by,-i)).filter(a=>!elleSgk(a) && !sgkF.some(f=>ayKoy(f.tarih)===a)).reverse(), gun=T.zaman?Math.floor((Date.now()-new Date(T.zaman))/86400000):null;
    if(!ek.length && sgkF.length && !(gun>2)) return "";
    return `<div class="kart sgk-neden"><b>${ek.length?ek.map(a=>AY[+a.slice(5,7)-1]).join(", ")+" SGK faturası gelmemiş":"Kolaysoft bağlantısı durmuş olabilir"}</b><p class="hkucuk">Kolaysoft'tan bugüne kadar ${T.say} giden fatura geldi${T.ilk?` (${tarih(T.ilk)} – ${tarih(T.son)})`:""}. ${gun===null?"Bağlantı hiç kurulmamış.":"Son bağlantı: "+tarihSaat(T.zaman)+(gun>2?" · "+gun+" gündür bağlanmamış.":".")}</p>
      <p class="hkucuk"><b>Getirmek için:</b> Kolaysoft eklentisi olan bilgisayarda Kolaysoft'a gir, <b>Giden faturalar</b>'da o ayı seç, SGK faturası ekranda görününce buraya kendiliğinden gelir. Beklemek istemezsen elle yaz:</p><div class="fn-d2">${ek.map(a=>dug("sgk",a,"✏️ "+AY[+a.slice(5,7)-1]+" tutarını yaz","fn-yes")).join("")}</div>
      ${T.alici.length?`<details class="sgk-det" ${sgkF.length?"":"open"}><summary>Fatura gelmiş ama başka adla mı? Listeden SGK olanı seç</summary><div class="tablo">${T.alici.map(x=>`<div class="fn-s"><div class="fn-ad"><b>${kacis(x.ad)}</b><small>${x.n} fatura</small></div><div class="fn-t"></div><div class="fn-p"><b>${kr(x.k)}</b></div><div class="fn-b">${dug("sgkbu",x.key,"SGK bu")}</div></div>`).join("")}</div></details>`:""}</div>`; }
  const elleSgk = a => { const g=bul("sgk_"+a); return g&&!g.sil?g:null; };
  function sgkListe(){ const gl=new Set(var_("gelir").flatMap(g=>g.sgf||[])); return (sgkF||[]).map(f=>{ const x=bul("sgf_"+f.id)||{}, kan=x.kan===undefined?f.kanOto:x.kan, a=ayKoy(f.tarih);
      return { ...f, kan, a, yok:!!x.yok, sor:!kan && x.kan===undefined && ortada(f.tarih), vade:x.vade||sgkGun(f.tarih,kan), geldi:gl.has(f.id), elle:!kan && !!elleSgk(a) }; }); }
  // aynı gün yatacak faturalar tek ödeme sayılır; elle yazılmış ay varsa o ayın normal faturalarının yerine geçer
  function sgkOdeme(){ const M=new Map(); for(const f of sgkListe()){ if(f.yok || f.elle) continue; const k=f.vade+"|"+(f.kan?1:0)+"|"+(f.geldi?1:0), g=M.get(k)||{ k, vade:f.vade, kan:f.kan, geldi:f.geldi, tutar:0, F:[], ad:"SGK "+(f.kan?"kan ürünü":AY[+f.a.slice(5,7)-1]) }; g.tutar+=f.tutar; g.F.push(f); M.set(k,g); }
    for(const g of var_("sgk")) M.set("m|"+g.ay,{ k:"m|"+g.ay, vade:g.tarih, kan:false, geldi:!!sgkGeldi(g.ay), tutar:g.tutar, F:[], elle:g.ay, ad:"SGK "+AY[+g.ay.slice(5,7)-1] });
    return [...M.values()].sort((a,b)=>a.vade<b.vade?-1:1); }
  const sgkBekl = a => sgkOdeme().filter(g=>!g.geldi && g.vade.slice(0,7)===a), sgkTop = a => sgkBekl(a).reduce((t,g)=>t+g.tutar,0);

  /* Rx alışları (depo faturaları, KDV dahil) + Kolaysoft'tan gelen firma faturaları */
  async function rxOku(){
    if(rx && Date.now()-rxT<600000) return; rxHata="";
    try{
      const bas=ayEkle(bugun().slice(0,7),-5)+"-01", D={};
      for(let i=0;i<60000;i+=1000){ const { data, error } = await db.from("alis").select("fat_tarih,fat_no,depo,top_brut").gte("fat_tarih",bas).order("satir_kodu").range(i,i+999); if(error) throw error;
        for(const r of data){ const d=String(r.depo||"").trim()||"Depo yazmıyor", a=r.fat_tarih.slice(0,7), k=(D[d]=D[d]||{}), x=(k[a]=k[a]||{ top:0, iade:0, f:new Map() }), t=Math.round(Number(r.top_brut||0)*100);
          x.top+=t; if(t<0) x.iade-=t; const fk=r.fat_tarih+"|"+(r.fat_no||""); x.f.set(fk,(x.f.get(fk)||0)+t); }
        if(data.length<1000) break; }
      rx=D; rxT=Date.now();
    }catch(e){ rxHata=hataMetni(e); }
    try{ const [g,c]=await Promise.all([ayarOku("muh_ham_gelen"), ayarOku("muh_cari")]), cari=c?JSON.parse(c.deger):{};
      kolay = !g ? [] : JSON.parse(g.deger).filter(o=>!(o.isCancelled==1||o.isCancelled===true)).map(o=>{ const v=String(o.sourceId||"").replace(/\D/g,""), u=String(o.sourceTitle||"-").trim();
        const ck=cari[v.length>=10?"v"+v:"u"+u.toLocaleLowerCase("tr")], tm=String(o.documentIssueDate||o.receivedDate||"").match(/(\d{4})-(\d\d)-(\d\d)/)||null, tt=String(o.documentIssueDate||o.receivedDate||"").match(/(\d\d)[.\/-](\d\d)[.\/-](\d{4})/);
        const h=o.invoiceTotal??o.taxInclusiveAmount??o.payableAmount; return { id:String(o.documentUuid||o.documentId||o.recordId||""), no:o.documentId||"", ad:u, kisisel:!!(ck&&ck.kisisel), tarih:tm?tm[0]:tt?tt[3]+"-"+tt[2]+"-"+tt[1]:null, tutar:typeof h==="number"?Math.round(h*100):kurus(h)||0 }; }).filter(x=>x.id && x.tarih && x.tutar);
    }catch(e){ kolay=[]; }
  }
  const ilkKelime = s => araMetni(s).split(" ").filter(w=>w && !/^(ecza|deposu|depo|as|ltd|sti|tic)$/.test(w))[0] || araMetni(s);
  const depoFirma = d => var_("firma").find(f=>f.rx===d) || var_("firma").find(f=>!f.rx && ilkKelime(f.ad)===ilkKelime(d));
  const oneri = (a,n) => gunle(ayEkle(a,n),15), gunAy = v => +v.slice(8,10)+" "+AY[+v.slice(5,7)-1];
  function depoAylar(d){ const f=depoFirma(d), k=KURAL;
    return Object.entries(rx[d]).sort((a,b)=>a[0]<b[0]?1:-1).map(([a,x])=>{ const vade=gunle(ayEkle(a,k.ay),k.gun), kayitli=var_("borc").filter(b=>b.rxDepo ? b.rxDepo===d && b.rxAy===a : f && b.firma===f.id && (b.rxAy ? b.rxAy===a : b.vade.slice(0,7)===vade.slice(0,7))).reduce((t,b)=>t+b.tutar,0), eks=bul("eks_"+d+"_"+a);
      return { a, x, vade, kayitli, eks, V:[...new Set(var_("borc").filter(b=>b.rxDepo===d && b.rxAy===a).map(b=>b.vade))].sort(), fark:(eks?eks.tutar:x.top)-kayitli, f, bitti:a<bugun().slice(0,7) }; }); }

  /* ---------- ekran ---------- */
  const dug = (is,id,ad,sinif) => `<button type="button" class="${sinif||"ikincil"} fn-d" data-fn="${is}" data-id="${kacis(id||"")}">${ad}</button>`;
  const kutu = (ad,v,alt,renk) => `<div class="kart fn-kutu"><small>${ad}</small><b ${renk?`style="color:var(--${renk})"`:""}>${v}</b><span class="hkucuk">${alt||"&nbsp;"}</span></div>`;
  const bos = t => `<div class="bilgi-not">${t}</div>`;
  const uyar = t => !ara || araMetni(t).includes(araMetni(ara));
  const gYaz = g => g===0?"bugün":g===1?"yarın":g===-1?"dün":g>0?g+" gün sonra":(-g)+" gün geçti";
  // bir ayın giderleri: VADESİ o ayda olan her şey (ödenmiş + ödenmemiş + henüz yazılmamış kira/maaş)
  const ayBorc = a => var_("borc").filter(b=>b.vade.slice(0,7)===a);
  function ayGider(a){ const o=hesap(), B=ayBorc(a), t=B.reduce((n,b)=>n+b.tutar,0)+planli(a).reduce((n,p)=>n+p.k,0), od=B.reduce((n,b)=>n+Math.min(b.tutar,o.get(b.id)||0),0); return { t, od, kal:t-od }; }
  /* öz kazanç = o ayın kârı − işletme giderleri. Kârda malın alış parası zaten düşülmüş olduğundan depo/firma alışları,
     içinde ne olduğu bilinmediğinden kart ödemeleri başlangıçta düşülmez; kullanıcı türleri kendisi seçebilir. */
  const MAL = /depo|ila[cç]|firma|dermo|kozmetik|kredi kart/i;
  const turu = b => { const f=bul(b.firma); if(b.kat && bul(b.kat)) return { id:b.kat, ad:katAd(b.kat), dus:!MAL.test(katAd(b.kat)) }; if(b.rxDepo || (f&&f.tur==="depo")) return { id:"depo", ad:"Ecza deposu (türsüz)", dus:false };
    const ad=/maa[sş]/i.test(b.ad||"")?"Maaş (türsüz)":/kira/i.test(b.ad||"")?"Kira (türsüz)":"Türü yazılmamış"; return { id:"yok:"+ad, ad, dus:true }; };
  /* gelecek ayın kârı bilinmez; öz kazanç = o ay yatacak SGK − o ayın giderleri. SGK parasının içinde malın alış parası da olduğundan
     burada depo ve kart ödemeleri de düşülür; seçim, kârdan yapılan hesaptan ayrı saklanır (dusN). */
  const nakitMi = a => a>bugun().slice(0,7) || (a===bugun().slice(0,7) && gelirAy!==null && !ayCiro(a));
  function ozGider(a){ const nk=nakitMi(a), sec=(bul("ayar_oz")||{})[nk?"dusN":"dus"]||{}, M=new Map(); for(const x of [...ayBorc(a).map(b=>({ b, k:b.tutar })),...planli(a).map(p=>({ b:p.r, k:p.k }))]){ const t=turu(x.b), m=M.get(t.id)||{ ...t, dus:sec[t.id]===undefined?(nk||t.dus):sec[t.id], k:0 }; m.k+=x.k; M.set(t.id,m); }
    const L=[...M.values()].sort((x,y)=>y.k-x.k); return { L, t:L.filter(x=>x.dus).reduce((n,x)=>n+x.k,0) }; }
  function ayCiro(a){ const x=(gelirAy||[]).find(y=>String(y.ay||y.gun).slice(0,7)===a); return x && (Number(x.ciro)||Number(x.kar)) ? { ciro:Math.round(Number(x.ciro||0)*100), kar:Math.round(Number(x.kar||0)*100) } : null; }
  function ciroKutular(a){ const ad=AY[+a.slice(5,7)-1], c=ayCiro(a), g=ozGider(a), bu=a===bugun().slice(0,7), bek=gelirAy===null?"okunuyor…":a>bugun().slice(0,7)?"ay gelmedi":"kayıt yok", nk=nakitMi(a), sg=sgkOdeme().filter(x=>x.vade.slice(0,7)===a).reduce((t,x)=>t+x.tutar,0), oz=nk?sg-g.t:c?c.kar-g.t:0, var1=nk?sgkF!==null:!!c;
    const kay=ayEkle(a,-3), eksik=sgkF!==null && a>=bugun().slice(0,7) && !elleSgk(kay) && !sgkListe().some(f=>f.a===kay && !f.kan && !f.yok), kad=AY[+kay.slice(5,7)-1].toLocaleLowerCase("tr"), sgAlt=sgkBekl(a).map(x=>+x.vade.slice(8,10)+" "+ad+(x.kan?" (kan)":"")).join(", ");
    return `<div class="fn-kutular tk-ozet">${kutu(ad+" cirosu",c?kr(c.ciro):"—",c?(bu?"bugüne kadar":""):bek)}${kutu(ad+" kârı",c?kr(c.kar):"—",c?(c.ciro?"kâr oranı %"+Math.round(c.kar/c.ciro*100):""):bek,"yesil")}${kutu(nk?"Öz kazanç (tahmini)":"Öz kazanç",var1?(oz<0?"−":"")+kr(Math.abs(oz)):"—",nk?(var1?"SGK "+kr(sg)+" − "+kr(g.t)+" gider":"SGK okunuyor…"):c?"kâr − "+kr(g.t)+" gider":bek,var1?(oz<0?"kirmizi":"yesil"):"")}${kutu(ad+"'"+([0,1,2,4,7,11].includes(+a.slice(5,7)-1)?"ta":[8,9].includes(+a.slice(5,7)-1)?"de":"da")+" SGK'dan gelecek",sgkF===null?"—":kr(sgkTop(a)),sgkF===null?"okunuyor…":eksik?(sgAlt?sgAlt+" · ":"")+(kay>=bugun().slice(0,7)?kad+" faturası daha kesilmedi ":kad+" faturası Kolaysoft'tan gelmemiş ")+dug("sgk",kay,"✏️ Elle yaz"):sgAlt||"beklenen yok","mavi")}</div>
      <div class="tk-dus"><span class="hkucuk">${nk?"Kâr belli olmadığı için SGK'dan bu giderler düşüldü, elden satış dahil değil (dokun, değiştir):":"Öz kazançtan düşülen giderler (dokun, değiştir):"}</span>${g.L.map(x=>`<button type="button" class="hcip ${x.dus?"secili":""}" data-fn="dus" data-id="${kacis(x.id)}" aria-pressed="${x.dus}">${x.dus?"✓ ":""}${kacis(x.ad)} ${kr(x.k)}</button>`).join("")||'<span class="hkucuk">bu ayda gider yok</span>'}</div>`; }
  function borcSatir(x){ const b=x.b, alt=borcAlt(b);
    return `<div class="fn-s ${b.id===vurgu?"fn-yeni":""}"><div class="fn-ad"><b>${kacis(borcAd(b))}</b>${alt?`<small>${kacis(alt)}</small>`:""}</div>
      <div class="fn-t">${tarih(b.vade)}<small class="${x.g<0?"fn-kir":x.g<=7?"fn-amb":""}">${gYaz(x.g)}</small></div>
      <div class="fn-p"><b>${kr(x.kalan)}</b>${x.odenen?`<small>${kr(x.odenen)} ödendi</small>`:""}</div>
      <div class="fn-b">${dug("ode",b.id,"✓ Ödendi","fn-yes")}${dug("kismi",b.id,"Kısmi")}${dug("borc",b.id,"✏️")}</div></div>`; }
  function planSatir(p){ const g=gunFarki(p.vade), id=p.r.id+"|"+p.vade; return `<div class="fn-s"><div class="fn-ad"><b>${kacis(p.r.ad)}</b><small>🔁 her ay${p.r.kat?" · "+kacis(katAd(p.r.kat)):""}</small></div><div class="fn-t">${tarih(p.vade)}<small class="${g<=7?"fn-amb":""}">${gYaz(g)}</small></div><div class="fn-p"><b>${kr(p.k)}</b></div><div class="fn-b">${dug("planode",id,"✓ Ödendi","fn-yes")}${dug("tekrar",p.r.id,"✏️")}</div></div>`; }
  function cOdenecek(){ const A=acik(), P=[0,1,2,3,4,5].flatMap(i=>planli(ayEkle(bugun().slice(0,7),i))), PS=P.filter(p=>uyar(p.r.ad+" "+katAd(p.r.kat)) && (!ayF || p.vade.slice(0,7)===ayF)), pt=f=>P.filter(f).reduce((n,p)=>n+p.k,0), S=A.filter(x=>uyar(borcAd(x.b)+" "+borcAlt(x.b)) && (!ayF || x.b.vade.slice(0,7)===ayF)), aylar=[...new Set([bugun().slice(0,7),...A.map(x=>x.b.vade.slice(0,7)),...P.map(p=>p.vade.slice(0,7))])].sort(), t=f=>A.filter(f).reduce((n,x)=>n+x.kalan,0), n=f=>A.filter(f).length+" kalem";
    const by=bugun().slice(0,7), ag=ayGider(by), G=[["Gecikmiş",x=>x.g<0],["Bugün",x=>x.g===0],["7 gün içinde",x=>x.g>0&&x.g<=7],...aylar.map(a=>[ayAd(a),x=>x.g>7&&x.b.vade.slice(0,7)===a])], H=[...S,...PS.map(p=>({ plan:p, b:{ vade:p.vade }, kalan:p.k, g:gunFarki(p.vade) }))].sort((x,y)=>x.b.vade<y.b.vade?-1:x.b.vade>y.b.vade?1:0);
    return `<div class="fn-kutular">${kutu("Gecikmiş",kr(t(x=>x.g<0)),n(x=>x.g<0),A.some(x=>x.g<0)?"kirmizi":"")}${kutu("Bugün + 7 gün",kr(t(x=>x.g>=0&&x.g<=7)+pt(p=>gunFarki(p.vade)<=7)),A.filter(x=>x.g>=0&&x.g<=7).length+P.filter(p=>gunFarki(p.vade)<=7).length+" kalem","amber")}${kutu(AY[+by.slice(5,7)-1]+" giderleri",kr(ag.t),kr(ag.od)+" ödendi · "+kr(ag.kal)+" kaldı")}${kutu("Toplam ödenecek",kr(t(()=>true)),A.length+" kalem"+(P.length?" · ayrıca "+kr(pt(()=>true))+" ileriki kira, maaş":""))}</div><div class="hcipler" style="margin-bottom:6px">${[null,...aylar].map(a=>`<button type="button" class="hcip ${ayF===a?"secili":""}" data-fn="ayf" data-id="${a||""}">${a?ayAd(a)+` <b>${kr(t(x=>x.b.vade.slice(0,7)===a)+pt(p=>p.vade.slice(0,7)===a))}</b>`:"Tümü"}</button>`).join("")}</div>`
      + (H.length ? G.map(([ad,f])=>{ const s=H.filter(f); return s.length?`<div class="fn-bas"><h2>${ad}</h2><b>${kr(s.reduce((n,x)=>n+x.kalan,0))}</b></div><div class="tablo">${s.map(x=>x.plan?planSatir(x.plan):borcSatir(x)).join("")}</div>`:""; }).join("") : bos(ara?"Aramaya uyan ödenecek yok. "+dug("temizle","","Aramayı temizle"):ayF?"Bu ayda ödenecek yok.":"Ödenecek borç yok. 🎉")); }
  function cDepo(){
    let h="";
    if(rxHata) h+=bos("Rx alışları okunamadı: "+kacis(rxHata)+" "+dug("rx","","Tekrar dene"));
    else if(!rx) h+=`<div class="yukleniyor">Rx alışları okunuyor…</div>`;
    else { const D=Object.keys(rx).filter(uyar).sort((a,b)=>Object.values(rx[b]).reduce((t,x)=>t+x.top,0)-Object.values(rx[a]).reduce((t,x)=>t+x.top,0));
      h+=`<p class="hkucuk">Rx'e girilen depo faturaları, KDV dahil. Vadeyi sen seçersin, program yalnız öneri gösterir. <b>Borca yaz</b>'a bas; tutarı ve günü gir. Bir ayın bir kısmı 2 ay, bir kısmı 3 ay sonraysa iki seferde yaz.</p>`;
      h+=D.map(d=>{ const A=depoAylar(d), f=A[0].f;
        return `<div class="fn-bas"><h2>${kacis(d)}${f && araMetni(f.ad)!==araMetni(d)?` <span class="hkucuk">→ ${kacis(f.ad)}</span>`:""}</h2></div>
        <div class="tablo">${A.map(m=>{ const ac=acikAy.has(d+"|"+m.a), gec=gunFarki(m.vade)<0;
          return `<div class="fn-s"><div class="fn-ad"><b>${ayAd(m.a)}</b><small>${m.x.f.size} fatura${m.x.iade?` · ${kr(m.x.iade)} iade düşüldü`:""}${m.bitti?"":" · ay bitmedi"}</small></div>
            <div class="fn-t">${m.V.length?m.V.map(v=>tarih(v)).join("<br>")+"<small>yazdığın vade</small>":`<small>öneri: ${gunAy(oneri(m.a,2))} ya da ${gunAy(oneri(m.a,3))}</small>`}</div><div class="fn-p"><b>${kr(m.x.top)}</b><small>${m.kayitli?"borçta kayıtlı: "+kr(m.kayitli):"borçta kayıt yok"}</small>${m.eks?`<small class="${Math.abs(m.eks.tutar-m.x.top)>100?"fn-kir":""}">${ekstreYazi(m.eks.tutar,m.x.top)}</small>`:""}</div>
            <div class="fn-b">${gec?`<span class="hkucuk">vadesi geçti</span>`:Math.abs(m.fark)<=100?`<span class="hkucuk">✓ borçta</span>`:""}${dug("rxborc",d+"|"+m.a,"✍️ Borca yaz",!gec&&m.fark>100?"fn-yes":"")}${dug("rxac",d+"|"+m.a,ac?"▴":"▾")}</div>
            ${ac?`<div class="fn-ic">${[...m.x.f].sort((a,b)=>a[0]<b[0]?1:-1).map(([n,t])=>{ const [g,no]=n.split("|"); return `<div><span>${tarih(g)} · ${kacis(no||"no yok")}</span><b>${kr(t)}</b></div>`; }).join("")}</div>`:""}</div>`; }).join("")}</div>`; }).join("") || bos("Son aylarda depo alışı bulunamadı."); }
    if(kolay && rx){ const eklenen=new Set(l.filter(x=>x.ettn).map(x=>x.ettn)), dep=new Set(Object.keys(rx).map(ilkKelime));
      const K=kolay.filter(k=>!k.kisisel && gunFarki(k.tarih)>=-60 && !dep.has(ilkKelime(k.ad)) && !eklenen.has(k.id) && uyar(k.ad)).sort((a,b)=>a.tarih<b.tarih?1:-1), son=kolay.reduce((a,k)=>k.tarih>a?k.tarih:a,"");
      h+=`<div class="fn-bas"><h2>Firma faturaları (Kolaysoft)</h2><span class="hkucuk">${son?"en son gelen: "+tarih(son):""}</span></div>`+(K.length?`<div class="tablo">${K.slice(0,60).map(k=>`<div class="fn-s"><div class="fn-ad"><b>${kacis(k.ad)}</b><small>${kacis(k.no)}</small></div><div class="fn-t">${tarih(k.tarih)}</div><div class="fn-p"><b>${kr(k.tutar)}</b></div><div class="fn-b">${dug("kolay",k.id,"＋ Borca ekle")}</div></div>`).join("")}</div>`:bos(kolay.length?"Son 60 günde eklenmemiş firma faturası yok.":"Kolaysoft'tan fatura gelmemiş.")); }
    return h; }
  const ekstreYazi = (e,r) => { const f=e-r; return Math.abs(f)<=100 ? "✓ ekstre Rx ile aynı" : "ekstre "+kr(e)+", Rx'ten "+kr(Math.abs(f))+(f>0?" fazla":" az"); };
  function cOdenen(){ const P=var_("odeme").filter(p=>uyar(odemeAd(p)+" "+katAd(p.kat))).sort((a,b)=>a.tarih<b.tarih?1:a.tarih>b.tarih?-1:0), M=new Map(); for(const p of P){ const a=p.tarih.slice(0,7); M.set(a,[...(M.get(a)||[]),p]); }
    const tp=f=>P.filter(f).reduce((t,p)=>t+p.tutar,0), yil=bugun().slice(0,4), by=bugun().slice(0,7), ilk=P.length?P[P.length-1].tarih:null;
    return `<div class="fn-kutular">${kutu(ara?"Aradığına ödenen toplam":"Bugüne kadar ödenen",kr(tp(()=>true)),P.length+" ödeme"+(ilk?" · "+ayAd(ilk.slice(0,7))+"'dan beri".replace("dan",/[eiöü][^aeıioöuü]*$/.test(AY[+ilk.slice(5,7)-1])?"den":"dan"):""),"yesil")}${kutu(yil+" yılında",kr(tp(p=>p.tarih.slice(0,4)===yil)),P.filter(p=>p.tarih.slice(0,4)===yil).length+" ödeme")}${kutu("Bu ay",kr(tp(p=>p.tarih.slice(0,7)===by)),P.filter(p=>p.tarih.slice(0,7)===by).length+" ödeme")}</div>`+([...M].map(([a,s])=>`<div class="fn-bas"><h2>${ayAd(a)}</h2><b>${kr(s.reduce((t,p)=>t+p.tutar,0))}</b></div><div class="tablo">${s.map(p=>`<div class="fn-s"><div class="fn-ad"><b>${kacis(odemeAd(p))}</b><small>${kacis([katAd(p.kat),p.not].filter(Boolean).join(" · "))}</small></div><div class="fn-t">${tarih(p.tarih)}<small>${YONTEM[p.yontem]||""}</small></div><div class="fn-p"><b>${kr(p.tutar)}</b></div><div class="fn-b">${dug("odemesil",p.id,"Geri al")}</div></div>`).join("")}</div>`).join("") || bos("Ödeme kaydı yok.")); }
  const odemeAd = p => firmaAd(p.firma) || [...new Set((p.dagit||[]).map(d=>{ const b=bul(d.b); return b?borcAd(b):""; }).filter(Boolean))].join(", ") || p.not || "Ödeme";
  function cFirma(){ const A=acik(), yil=bugun().slice(0,4), o=hesap(); const F=var_("firma").filter(f=>uyar(f.ad)).map(f=>{ const bl=var_("borc").filter(b=>b.firma===f.id); return { f, ac:A.filter(x=>x.b.firma===f.id).reduce((t,x)=>t+x.kalan,0), od:bl.reduce((t,b)=>t+(o.get(b.id)||0),0) }; }).sort((a,b)=>b.ac-a.ac||b.od-a.od);
    return F.length?`<div class="tablo">${F.map(x=>`<div class="fn-s"><div class="fn-ad"><b>${kacis(x.f.ad)}</b><small>${kacis(katAd(x.f.kat))}</small></div><div class="fn-t">${kr(x.od)}<small>şimdiye kadar ödenen</small></div><div class="fn-p"><b>${kr(x.ac)}</b><small>açık borç</small></div><div class="fn-b">${dug("firmaode",x.f.id,"Borçları")}${dug("firma",x.f.id,"✏️")}</div></div>`).join("")}</div>`:bos("Firma yok."); }
  function cKart(){ const K=var_("kart").filter(k=>uyar(k.ad)); return `<div class="fn-kutular">${kutu("Toplam kart borcu",kr(K.reduce((t,k)=>t+k.borc,0)),K.length+" kart")}</div><p class="hkucuk">Kart borcu elle güncellenir; bankadan otomatik gelmez. Ödenecekler toplamına katılmaz.</p>`
    +(K.length?`<div class="tablo">${K.map(k=>`<div class="fn-s"><div class="fn-ad"><b>${kacis(k.ad)}</b><small>${k.limit?"limit "+kr(k.limit)+" · ":""}${k.kesim?"kesim ayın "+gunEk(k.kesim)+" · ":""}${gunFarki(k.guncel)<-30?`<span class="fn-amb">son güncelleme ${tarih(k.guncel)}</span>`:"güncelleme "+tarih(k.guncel)}</small></div><div class="fn-t">${k.son?tarih(k.son):"—"}<small>son ödeme</small></div><div class="fn-p"><b>${kr(k.borc)}</b></div><div class="fn-b">${dug("kart",k.id,"✏️ Güncelle")}</div></div>`).join("")}</div>`:"")+dug("kart","","＋ Kart ekle"); }
  const SIMGE = [[/kira/i,"🏠"],[/maa[sş]|personel/i,"👤"],[/elektrik/i,"💡"],[/do[gğ]al|gaz/i,"🔥"],[/internet|telefon/i,"🌐"],[/muhasebe/i,"🧾"],[/sigorta|sgk/i,"🛡️"],[/\bsu\b/i,"💧"]], simge = ad => (SIMGE.find(x=>x[0].test(ad||""))||[0,"🔁"])[1];
  function cSabit(){ const R=var_("tekrar").filter(r=>uyar(r.ad)).sort((a,b)=>(b.aktif?1:0)-(a.aktif?1:0)||a.gun-b.gun), o=hesap(), bek=acik();
    return `<div class="fn-bas" style="margin-top:4px"><h2>Her ay ödenenler</h2><b>${kr(R.filter(r=>r.aktif).reduce((t,r)=>t+r.tutar,0))} / ay</b></div>
      <div class="fn-hizli">${["Kira","Maaş","Elektrik","Su","İnternet","Muhasebeci"].map(a=>`<button type="button" class="hcip" data-fn="hizli" data-id="${a}">${simge(a)} ${a}</button>`).join("")}<button type="button" class="hcip" data-fn="hizli" data-id="">＋ Başka</button></div>
      <div class="fn-kartlar">${R.map(r=>{ const b=bek.find(x=>x.b.tekrar===r.id), son=var_("borc").filter(x=>x.tekrar===r.id && (o.get(x.id)||0)>=x.tutar).sort((a,c)=>a.vade<c.vade?1:-1)[0];
        return `<div class="kart fn-sk ${r.aktif?"":"fn-dur"} ${r.id===vurgu?"fn-yeni":""}"><div class="fn-sk-u"><span class="fn-sim">${simge(r.ad+" "+katAd(r.kat))}</span><div class="fn-ad"><b>${kacis(r.ad)}</b><small>her ayın ${gunEk(r.gun)}</small></div>${dug("tekrar",r.id,"✏️")}</div>
          <div class="fn-tut">${kr(r.tutar)}</div><div class="fn-sk-a">${!r.aktif?"<span>⏸ durduruldu</span>":b?`<span class="${b.g<0?"fn-kir":b.g<=7?"fn-amb":""}">${tarih(b.b.vade)} · ${gYaz(b.g)}</span>${dug("ode",b.b.id,"✓ Ödendi","fn-yes")}`:`<span>sıradaki ${tarih(r.sonraki)}</span>`}</div>${son?`<small class="hkucuk">✓ ${ayAd(son.vade.slice(0,7))} ödendi</small>`:""}</div>`; }).join("")||bos("Henüz yok. Yukarıdan birini seç.")}</div>`; }
  /* ---------- takvim ---------- */
  function gunler(a){ const G={}, ek=(v,x)=>{ if(v && v.slice(0,7)===a) (G[v]=G[v]||[]).push(x); };
    for(const x of acik()) ek(x.b.vade,{ ad:borcAd(x.b), k:x.kalan, c:x.g<0?"gec":x.g<=7?"yak":"bek", x });
    for(const p of planli(a)) ek(p.vade,{ ad:p.r.ad, k:p.k, c:"plan", pl:p.r.id+"|"+p.vade });
    for(const p of var_("odeme")) ek(p.tarih,{ ad:odemeAd(p), k:p.tutar, c:"ode", p });
    for(const k of var_("kart")) ek(k.son,{ ad:k.ad+" son ödeme", k:0, c:"krt" });
    for(const g of sgkOdeme()) if(!g.geldi) ek(g.vade,{ ad:g.ad, k:g.tutar, c:"gel", yon:1, sg:g.k });
    for(const g of var_("gelir")) ek(g.tarih,{ ad:firmaAd(g.firma)||katAd(g.kat)||"Gelir", k:g.tutar, c:"gel", yon:1 });
    const sr={ gec:0,yak:1,bek:2,plan:3,krt:4,gel:5,ode:6 }; for(const g in G) G[g].sort((x,y)=>sr[x.c]-sr[y.c]||y.k-x.k); return G; }
  function cTakvim(){ const a=tkAy||(tkAy=bugun().slice(0,7)), G=gunler(a), n=new Date(+a.slice(0,4),+a.slice(5,7),0).getDate(), bas=(new Date(+a.slice(0,4),+a.slice(5,7)-1,1).getDay()+6)%7, hep=Object.values(G).flat(), tp=c=>hep.filter(x=>c.includes(x.c)).reduce((t,x)=>t+x.k,0);
    let h=ciroKutular(a)+`<div class="tk-ust">${dug("tkay","-1","‹")}<h2>${ayAd(a)}</h2>${dug("tkay","1","›")}${a!==bugun().slice(0,7)?dug("tkay","0","Bugün"):""}<span class="tk-oz">Ödenecek <b>${kr(tp(["gec","yak","bek","plan"]))}</b> · Ödenen <b class="tk-yes">${kr(tp(["ode"]))}</b></span></div><div class="tk">${["Pzt","Sal","Çar","Per","Cum","Cmt","Paz"].map(x=>`<div class="tk-b">${x}</div>`).join("")}${"<div></div>".repeat(bas)}`;
    for(let i=1;i<=n;i++){ const v=gunle(a,i), s=G[v]||[], od=s.filter(x=>["gec","yak","bek","plan"].includes(x.c)).reduce((t,x)=>t+x.k,0);
      h+=`<button type="button" class="tk-g ${v===bugun()?"tk-bug":""} ${v===tkGun?"tk-sec":""}" data-fn="tkgun" data-id="${v}"><span class="tk-n">${i}</span>${s.slice(0,3).map(x=>`<span class="tk-i tk-${x.c}"><i>${x.c==="ode"?"✓ ":x.c==="krt"?"💳 ":""}${kacis(x.ad)}</i>${x.k?`<b>${x.yon?"+":""}${tlKisa(x.k/100)}</b>`:""}</span>`).join("")}${s.length>3?`<span class="tk-d">+${s.length-3} daha</span>`:""}<span class="tk-m">${od?`<b class="tk-${s[0].c}">${tlKisa(od/100)}</b>`:s.length?`<b class="tk-${s[0].c}">${s[0].c==="ode"?"✓":s[0].c==="krt"?"💳":"+"}</b>`:""}</span></button>`; }
    h+=`</div><div class="tk-ac"><span class="tk-gec">gecikmiş</span><span class="tk-yak">7 gün içinde</span><span class="tk-bek">ödenecek</span><span class="tk-plan">ileriki kira, maaş</span><span class="tk-ode">ödendi</span><span class="tk-gel">gelen para</span></div>`;
    if(tkGun && tkGun.slice(0,7)===a){ const s=G[tkGun]||[]; h+=`<div class="fn-bas" id="tkDetay"><h2>${tarih(tkGun)}</h2>${dug("borcgun",tkGun,"＋ Bu güne borç ekle","fn-yes")}</div>`+(s.length?`<div class="tablo">${s.map(x=>x.x?borcSatir(x.x):`<div class="fn-s"><div class="fn-ad"><b>${kacis(x.ad)}</b><small>${{plan:"her ay ödenen",ode:"ödendi",krt:"kartın son ödeme günü",gel:x.sg?"SGK'dan beklenen":"gelen para"}[x.c]}</small></div><div class="fn-t"></div><div class="fn-p"><b>${x.k?(x.yon?"+":"")+kr(x.k):""}</b></div><div class="fn-b">${x.p?dug("odemesil",x.p.id,"Geri al"):x.sg?dug("sgkgrup",x.sg,"✓ Para geldi","fn-yes"):x.pl?dug("planode",x.pl,"✓ Ödendi","fn-yes"):""}</div></div>`).join("")}</div>`:bos("Bu günde kayıt yok.")); }
    else h+=bos("Bir güne tıkla, o günün ödemeleri burada açılsın.");
    return h; }
  /* ---------- kâr zarar: her ay kendi içinde, aralık toplamı üstte ----------
     Tam ay: ana ekranla aynı aylık ciro/kâr. Yarım ay: gün gün (son 30 gün panelden, öncesi satış kayıtlarından).
     Gelecek ay toplama KATILMAZ: orada yatacak SGK, eski satışların parasıdır ve o ayların kârında zaten sayılmıştır. */
  const sonrakiAy1 = a => ayEkle(a,1)+"-01";
  function gunlukVar(b){ return gunC.length && b>=gunC[0].g; }
  function kzParca(a,b,e){ const by=bugun().slice(0,7), tam=b===a+"-01" && (e===sonGun(a) || (a===by && e>=bugun()));
    if(a>by) return { gel:true }; if(tam){ if(gelirAy===null) return { bek:true }; const c=ayCiro(a); return c||{ yok:true }; }
    const G=gunlukVar(b)?gunC:satAy[a]; if(!G) return { bek:!kzHata, yok:!!kzHata, oku:a }; const L=G.filter(x=>x.g>=b && x.g<=e); return { ciro:L.reduce((t,x)=>t+x.c,0), kar:L.reduce((t,x)=>t+x.k,0) }; }
  function kzGider(a,b,e,nk){ const sec=(bul("ayar_oz")||{})[nk?"dusN":"dus"]||{}; return [...ayBorc(a).map(x=>({ b:x, v:x.vade, k:x.tutar })),...planli(a).map(p=>({ b:p.r, v:p.vade, k:p.k }))].filter(x=>x.v>=b && x.v<=e).reduce((t,x)=>{ const q=turu(x.b); return t+((sec[q.id]===undefined?(nk||q.dus):sec[q.id])?x.k:0); },0); }
  function kzAylar(){ const L=[]; for(let a=kzB.slice(0,7);a<=kzS.slice(0,7) && L.length<60;a=ayEkle(a,1)){ const b=a===kzB.slice(0,7)?kzB:a+"-01", e=a===kzS.slice(0,7)?kzS:sonGun(a), p=kzParca(a,b,e), g=kzGider(a,b,e,!!p.gel), sg=p.gel?sgkOdeme().filter(x=>x.vade>=b && x.vade<=e).reduce((t,x)=>t+x.tutar,0):0; L.push({ a,b,e,...p,g,sg, oz:p.gel?sg-g:p.ciro!=null?p.kar-g:null }); } return L; }
  async function kzOku(){ if(!kzB) return false; kzHata=""; let y=false; for(const x of kzAylar()) if(x.oku && !satAy[x.a]){ try{ const M={}; for(let i=0;i<100000;i+=1000){ const { data, error }=await db.from("satis").select("tarih,top_satis,kar").gte("tarih",x.a+"-01").lt("tarih",sonrakiAy1(x.a)).order("satir_kodu").range(i,i+999); if(error) throw error; for(const r of data){ const g=String(r.tarih).slice(0,10), m=M[g]=M[g]||{ g, c:0, k:0 }; m.c+=Number(r.top_satis||0); m.k+=Number(r.kar||0); } if(data.length<1000) break; }
        satAy[x.a]=Object.values(M).map(m=>({ g:m.g, c:Math.round(m.c*100), k:Math.round(m.k*100) })); y=true; }catch(e){ kzHata=hataMetni(e); return true; } } return y; }
  const kzHazir = () => { const b=bugun(), by=b.slice(0,7); return [["buay","Bu ay",by+"-01",b],["gecen","Geçen ay",ayEkle(by,-1)+"-01",sonGun(ayEkle(by,-1))],["uc","Son 3 ay",ayEkle(by,-2)+"-01",b],["alti","Son 6 ay",ayEkle(by,-5)+"-01",b],["yil","Bu yıl",b.slice(0,4)+"-01-01",b]]; };
  const ek = k => (k<0?"−":"")+kr(Math.abs(k));
  function cKarzarar(){ if(!kzB){ const h=kzHazir()[2]; kzB=h[2]; kzS=h[3]; } const L=kzAylar(), D=L.filter(x=>x.ciro!=null), Gl=L.filter(x=>x.gel), bek=L.some(x=>x.bek), T=(M,k)=>M.reduce((t,x)=>t+x[k],0), ilk=var_("borc").reduce((m,b)=>!m||b.vade<m?b.vade:m,null), kis=D.filter(x=>ilk && x.e<ilk), oz=T(D,"oz"), yz=v=>bek?"okunuyor…":D.length?v:"—";
    return `<div class="kz-ust"><label>Başlangıç <input type="date" id="kzB" value="${kzB}"></label><label>Bitiş <input type="date" id="kzS" value="${kzS}"></label><div class="hcipler">${kzHazir().map(h=>`<button type="button" class="hcip ${h[2]===kzB&&h[3]===kzS?"secili":""}" data-fn="kzcip" data-id="${h[0]}">${h[1]}</button>`).join("")}</div></div>`
      +`<div class="fn-kutular">${kutu("Toplam ciro",yz(kr(T(D,"ciro"))),D.length?D.length+" ay":"")}${kutu("Toplam kâr",yz(ek(T(D,"kar"))),D.length&&T(D,"ciro")?"kâr oranı %"+Math.round(T(D,"kar")/T(D,"ciro")*100):"","yesil")}${kutu("Toplam gider",yz(kr(T(D,"g"))),"kira, maaş, fatura gibi")}${kutu("Toplam öz kazanç",yz(ek(oz)),"kâr − gider",oz<0?"kirmizi":"yesil")}</div>`
      +(kzHata?bos("Satışlar okunamadı: "+kacis(kzHata)+" "+dug("kztekrar","","Tekrar dene")):"")
      +`<div class="fn-bas"><h2>Ay ay</h2><span class="hkucuk">her ay yalnız kendi rakamı, sonraki aya devretmez</span></div><div class="tablo kz-t"><div class="kz-s kz-b"><span>Ay</span><span>Ciro</span><span>Kâr</span><span>Gider</span><span>Öz kazanç</span></div>${L.map(x=>{ const yarim=!(x.b===x.a+"-01" && (x.e===sonGun(x.a)||x.e===bugun())), v=k=>x.bek?"…":x.ciro==null?"—":k; return `<div class="kz-s ${x.gel?"kz-gel":""}"><span><b>${ayAd(x.a)}</b><small>${[yarim||x.a===bugun().slice(0,7)?+x.b.slice(8)+"–"+(+x.e.slice(8))+" arası":"",x.gel?"tahmini, toplama katılmaz":"",kis.includes(x)?"o zaman gider yazılmamış":""].filter(Boolean).join(" · ")}</small></span><span data-ad="Ciro">${x.gel?"SGK "+kr(x.sg):v(kr(x.ciro||0))}</span><span data-ad="Kâr">${x.gel?"—":v(ek(x.kar||0))}</span><span data-ad="Gider">${kr(x.g)}</span><span data-ad="Öz kazanç"><b class="${x.oz==null?"":x.oz<0?"fn-kir":"tk-yes"}">${x.oz==null?(x.bek?"…":"—"):ek(x.oz)}</b></span></div>`; }).join("")}</div>`
      +(Gl.length?`<p class="hkucuk">Gelecek aylarda yatacak SGK, geçmiş satışların parasıdır ve o ayların kârında zaten vardır. İki kez sayılmasın diye üstteki toplama katılmaz.</p>`:"")+(kis.length?`<p class="hkucuk">Gider kayıtları ${ayAd(ilk.slice(0,7))} ayında başlıyor. Ondan önceki ayların öz kazancı, giderler bilinmediği için olduğundan yüksek görünür.</p>`:"")
      +`<p class="hkucuk">Depo, firma ve kart ödemeleri gidere katılmaz, çünkü ilacın alış parası kârdan zaten düşülmüştür. Neyin düşüleceğini Takvim'in üstündeki düğmelerden değiştirebilirsin.</p>`; }
  /* ---------- aylar: yük + gider dağılımı ---------- */
  function cAylar(){ const by=bugun().slice(0,7), A=acik(), c=(gelirAy||[]).map(x=>({ a:String(x.ay||x.gun).slice(0,7), c:Number(x.ciro||0) })).filter(x=>x.a<by && x.c>0).slice(-3), ort=c.length?Math.round(c.reduce((t,x)=>t+x.c,0)/c.length*100):0;
    const Y=[0,1,2,3,4,5].map(i=>{ const a=ayEkle(by,i), k=A.filter(x=>x.b.vade.slice(0,7)===a || (i===0 && x.b.vade.slice(0,7)<a)).reduce((t,x)=>t+x.kalan,0), p=planli(a).reduce((t,x)=>t+x.k,0), g=sgkTop(a); return { a,k,p,g }; }), en=Math.max(1,ort,...Y.map(y=>y.k+y.p));
    const g=gdAy||(gdAy=by), D={}; for(const p of var_("odeme")) if(p.tarih.slice(0,7)===g){ const b0=(p.dagit||[]).map(d=>bul(d.b)).find(Boolean), ad=katAd(p.kat)||katAd(b0&&b0.kat)||(/maa[sş]/i.test((b0&&b0.ad)||"")?"Personel / Maaş":/kira/i.test((b0&&b0.ad)||"")?"Kira":"Diğer"); D[ad]=(D[ad]||0)+p.tutar; } const L=Object.entries(D).sort((x,y)=>y[1]-x[1]), tp=L.reduce((t,x)=>t+x[1],0), RENK=["#2B78C8","#1E9E6E","#E3A33B","#B48CF2","#F07FA8","#6E8780"];
    return `<div class="fn-bas" style="margin-top:4px"><h2>Önümüzdeki aylar</h2><span class="hkucuk">${ort?"aylık ortalama ciro "+kr(ort)+" (son "+c.length+" tam ay)":gelirAy===null?"ciro okunuyor…":""}</span></div><div class="kart">${Y.map(y=>{ const t=y.k+y.p; return `<button type="button" class="ay-s" data-fn="ayagit" data-id="${y.a}"><span>${ayAd(y.a)}</span><span class="ay-c"><i style="width:${y.k/en*100}%"></i><i class="ay-p" style="width:${y.p/en*100}%"></i>${ort?`<u style="left:${ort/en*100}%"></u>`:""}</span><b>${kr(t)}<small>${[ort&&t?"cironun %"+Math.round(t/ort*100)+" kadarı":"",y.g?"SGK'dan gelecek "+kr(y.g):""].filter(Boolean).join(" · ")||"&nbsp;"}</small></b></button>`; }).join("")}<p class="hkucuk" style="margin:10px 0 0">Koyu: borca yazılmış. Açık: ileride yazılacak kira ve maaş.${ort?" Çizgi: ortalama ciro.":""} Depo faturaları borca yazıldıkça ileriki aylar dolar.</p></div>
      <div class="fn-bas"><h2>Para nereye gitti</h2><span class="tk-ust" style="margin:0">${dug("gday","-1","‹")}<b>${ayAd(g)}</b>${dug("gday","1","›")}</span></div><div class="kart">${L.length?L.map(([ad,k],i)=>`<div class="ay-s"><span>${kacis(ad)}</span><span class="ay-c"><i style="width:${k/L[0][1]*100}%;background:${RENK[i%6]}"></i></span><b>${kr(k)}<small>%${Math.round(k/tp*100)}</small></b></div>`).join("")+`<div class="ay-s ay-t"><span>Toplam</span><span></span><b>${kr(tp)}</b></div>`:bos("Bu ay ödeme yok.")}</div>`; }
  /* ---------- SGK ve depo ---------- */
  const sgkGeldi = ay => var_("gelir").find(g=>g.sgk===ay), sgkVade = ay => gunle(ayEkle(ay,3),15);
  function sgkSatir(g){ return `<div class="fn-bas"><h2>${tarih(g.vade)} <span class="hkucuk">· ${g.ad}${g.elle?" (elle yazılan)":""} · ${gYaz(gunFarki(g.vade))}</span></h2><span class="sgk-sag"><b class="tk-yes">${kr(g.tutar)}</b>${g.geldi?'<span class="tk-yes">✓ geldi</span>':dug("sgkgrup",g.k,"✓ Para geldi","fn-yes")}</span></div>`
      + (g.F.length?`<div class="tablo">${g.F.map(f=>`<div class="fn-s"><div class="fn-ad"><b>${tarih(f.tarih)} faturası</b><small>${kacis(f.no)}${f.sor?' · <span class="fn-amb">ay ortasında kesilmiş, kan ürünü mü?</span>':""}</small></div><div class="fn-t">${tarih(f.vade)}<small>yatacağı gün</small></div><div class="fn-p"><b>${kr(f.tutar)}</b></div><div class="fn-b">${dug("sgkkan",f.id,f.kan?"🩸 Kan ürünü ✓":"🩸 Kan ürünü yap",f.kan?"fn-yes":"")}${dug("sgkduz",f.id,"✏️")}</div></div>`).join("")}</div>`:""); }
  function cSgk(){ if(!sgkF) return `<div class="yukleniyor">SGK faturaları okunuyor…</div>`; const b=bugun(), by=b.slice(0,7), O_=sgkOdeme(), bek=O_.filter(g=>!g.geldi&&g.vade>=b), gec=O_.filter(g=>!g.geldi&&g.vade<b).reverse(), gel=O_.filter(g=>g.geldi).reverse(), yok=sgkListe().filter(f=>f.yok), T=L=>L.reduce((t,g)=>t+g.tutar,0);
    return `<div class="fn-kutular">${kutu("Sıradaki ödeme",bek[0]?kr(T(bek.filter(g=>g.vade===bek[0].vade))):"—",bek[0]?tarih(bek[0].vade)+" · "+gYaz(gunFarki(bek[0].vade)):"","yesil")}${kutu(AY[+by.slice(5,7)-1]+" içinde gelecek",kr(T(bek.filter(g=>g.vade.slice(0,7)===by))),"bugünden ay sonuna")}${kutu("Toplam beklenen",kr(T(bek)),bek.length+" ödeme")}</div>
      <p class="hkucuk">Faturalar Kolaysoft'tan kendiliğinden gelir. Normal fatura: ağustos → 15 kasım. Kan ürünü: ay ortasında kesilen o ayın son günü, ay sonunda kesilen sonraki ayın 15'i. Günü yanlışsa ✏️ ile düzelt.${sgkF.length?" En son gelen fatura: "+tarih(sgkF[0].tarih)+".":""}</p>`
      + (sgkHata?bos("SGK faturaları okunamadı. "+dug("rx","","Tekrar dene")):sgkNeden())
      + bek.map(sgkSatir).join("")
      + (gec.length?`<details class="sgk-det"><summary>Tarihi geçmiş, "geldi" denmemiş: ${gec.length} ödeme, ${kr(T(gec))}</summary>${gec.map(sgkSatir).join("")}</details>`:"") + (gel.length?`<details class="sgk-det"><summary>Gelenler: ${gel.length} ödeme</summary>${gel.map(sgkSatir).join("")}</details>`:"")
      + (yok.length?`<details class="sgk-det"><summary>Hesaba katılmayan: ${yok.length} fatura</summary><div class="tablo">${yok.map(f=>`<div class="fn-s"><div class="fn-ad"><b>${tarih(f.tarih)} faturası</b><small>${kacis(f.no)}</small></div><div class="fn-t"></div><div class="fn-p"><b>${kr(f.tutar)}</b></div><div class="fn-b">${dug("sgkduz",f.id,"✏️")}</div></div>`).join("")}</div></details>`:"")
      + `<div class="fn-bas" style="margin-top:26px"><h2>SGK ve depo, ay ay</h2></div>${rxHata?bos("Rx alışları okunamadı. "+dug("rx","","Tekrar dene")):""}<div class="fn-kartlar">${[0,1,2,3,4,5].map(i=>{ const a=ayEkle(by,-i), S=elleSgk(a), L=sgkListe().filter(f=>f.a===a && !f.yok && !f.elle), n=S?S.tutar:T(L.filter(f=>!f.kan)), kn=T(L.filter(f=>f.kan)), t=n+kn, d=rx?Object.values(rx).reduce((q,x)=>q+(x[a]?x[a].top:0),0):0, f=t-d;
      return `<div class="kart fn-sk"><div class="fn-ad"><b>${ayAd(a)}</b><small>${i?"o ay kesilen faturalar":"ay bitmedi"}${S?" · elle yazıldı":""}</small></div>
        <div class="sg"><span>SGK faturası</span><b class="tk-yes">${n?kr(n):"—"}</b></div>${kn?`<div class="sg"><span>🩸 Kan ürünü</span><b class="tk-yes">${kr(kn)}</b></div>`:""}<div class="sg"><span>Depolardan alış (Rx)</span><b>${rx?kr(d):rxHata?"—":"okunuyor…"}</b></div>${t&&rx?`<div class="sg sg-f"><span>${f>=0?"Artan":"Eksik"}</span><b class="${f>=0?"tk-yes":"fn-kir"}">${kr(Math.abs(f))}</b></div>`:""}
        <div class="fn-sk-a">${dug("sgk",a,S?"✏️ Değiştir":"Elle yaz")}</div></div>`; }).join("")}</div>`; }
  function cGelir(){ const I=var_("gelir").sort((a,b)=>a.tarih<b.tarih?1:-1), M={}; for(const i of I) M[i.tarih.slice(0,7)]=(M[i.tarih.slice(0,7)]||0)+i.tutar;
    const Od={}; for(const p of var_("odeme")) Od[p.tarih.slice(0,7)]=(Od[p.tarih.slice(0,7)]||0)+p.tutar;
    return `<div class="fn-bas"><h2>Aylık ciro (Rx'ten kendiliğinden)</h2></div>`+(gelirAy===null?`<div class="yukleniyor">Okunuyor…</div>`:gelirAy.length?`<div class="tablo">${gelirAy.slice().reverse().map(a=>{ const m=String(a.ay||a.gun).slice(0,7); return `<div class="fn-s"><div class="fn-ad"><b>${ayAd(m)}</b><small>alış ${tl(a.alis)}</small></div><div class="fn-t">${tl(a.kar)}<small>brüt kâr</small></div><div class="fn-p"><b>${tl(a.ciro)}</b><small>ciro</small></div><div class="fn-t">${Od[m]?kr(Od[m]):"—"}<small>o ay ödenen</small></div></div>`; }).join("")}</div>`:bos("Ciro bilgisi okunamadı."))
    +`<div class="fn-bas"><h2>Elle girilen gelirler</h2>${dug("gelir","","＋ Gelir ekle")}</div>`+(I.length?`<div class="tablo">${I.map((i,n)=>(n===0||I[n-1].tarih.slice(0,7)!==i.tarih.slice(0,7)?`<div class="fn-ayb">${ayAd(i.tarih.slice(0,7))} <b>${kr(M[i.tarih.slice(0,7)])}</b></div>`:"")+`<div class="fn-s"><div class="fn-ad"><b>${kacis(firmaAd(i.firma)||katAd(i.kat)||"Gelir")}</b><small>${kacis(i.not||"")}</small></div><div class="fn-t">${tarih(i.tarih)}</div><div class="fn-p"><b>${kr(i.tutar)}</b></div><div class="fn-b">${dug("gelir",i.id,"✏️")}</div></div>`).join("")}</div>`:bos("Kayıt yok.")); }
  function cGecmis(){ const S=l.filter(x=>x.sil).sort((a,b)=>a.sil<b.sil?1:-1), tur={ borc:"Borç", odeme:"Ödeme", firma:"Firma", kart:"Kart", tekrar:"Her ay ödenen", gelir:"Gelir", sgk:"SGK (elle)" };
    let h=`<div class="fn-bas"><h2>Yedek</h2></div><div class="fn-d2">${dug("indir","","⬇ Yedek indir")}${dug("yukle","","📂 Eski programın yedeğini yükle")}</div><div class="fn-bas"><h2>Silinenler</h2></div>`
      +(S.length?`<div class="tablo">${S.slice(0,100).map(x=>`<div class="fn-s"><div class="fn-ad"><b>${kacis(x.t==="borc"?borcAd(x):x.t==="odeme"?odemeAd(x):x.ad||"")}</b><small>${tur[x.t]||x.t}</small></div><div class="fn-t">${tarih(x.sil)}<small>silindi</small></div><div class="fn-p"><b>${x.tutar!=null?kr(x.tutar):""}</b></div><div class="fn-b">${dug("gerigetir",x.id,"Geri getir")}</div></div>`).join("")}</div>`:bos("Silinen kayıt yok."));
    h+=`<div class="fn-bas"><h2>Eski programdaki işlemler</h2></div>`;
    if(arsiv===null) h+=`<div class="yukleniyor">Okunuyor…</div>`; else if(!arsiv) h+=bos("Eski yedek yüklenmemiş.");
    else { const L=(arsiv.ham.audit_logs||[]).filter(x=>uyar(x.summary)).sort((a,b)=>a.created_at<b.created_at?1:-1); h+=`<p class="hkucuk">Yedek tarihi ${tarihSaat(arsiv.yedek)} · ${L.length} işlem. Silinmiş kayıtlar ve bildirimler de arşivde saklı, "Yedek indir" ile hepsi iner.</p><div class="tablo">${L.map(x=>`<div class="fn-s fn-ince"><div class="fn-ad">${kacis(x.summary||"")}</div><div class="fn-t">${tarihSaat(x.created_at)}</div></div>`).join("")}</div>`; }
    return h; }
  const CIZ = { karzarar:cKarzarar, takvim:cTakvim, aylar:cAylar, sgk:cSgk, odenecek:cOdenecek, depo:cDepo, odenen:cOdenen, firma:cFirma, kart:cKart, sabit:cSabit, gelir:cGelir, gecmis:cGecmis };
  function govde(){ const e=document.getElementById("fnGovde"); if(!e) return; const A=document.getElementById("fnAra"); if(A && A.value!==ara) A.value=ara; if(A) A.style.display=/^(takvim|aylar|sgk|karzarar)$/.test(sekme)?"none":""; e.innerHTML=CIZ[sekme]();
    // tarih yazılırken ekran yenilenip imleç kaçmasın: yıl tamamlanınca ve kutudan çıkınca uygulanır
    if(sekme==="karzarar") for(const id of ["kzB","kzS"]){ const i=document.getElementById(id); if(i) i.onchange=()=>{ const uy=()=>kzSec(document.getElementById("kzB").value,document.getElementById("kzS").value); clearTimeout(i._z); i._z=setTimeout(()=>{ if(i.isConnected && i.value) uy(); },document.activeElement===i?900:0); }; }
    if(vurgu){ const y=e.querySelector(".fn-yeni"); if(y) y.scrollIntoView({ block:"center" }); vurgu=null; }
    document.querySelectorAll("#fnSekme [data-id]").forEach(b=>b.classList.toggle("secili",b.dataset.id===sekme));
    const m=document.getElementById("fnMesaj"); m.innerHTML=sonIslem?`<div class="fn-mesaj">✓ ${kacis(sonIslem.ad)} · ${kr(sonIslem.k)} ödendi olarak yazıldı. ${dug("odemesil",sonIslem.id,"Geri al")}</div>`:""; }
  function ciz(){
    const ic=document.getElementById("icerik");
    if(!l.some(x=>x.t!=="kat")){ ic.innerHTML=`<div id="fnKok"><h1>💰 Finans</h1><div class="kart" style="max-width:560px"><h2 style="margin:0 0 8px;font-size:18px">Eski kayıtları yükle</h2><p>Finans programından indirdiğin <b>yedek.json</b> dosyasını seç. Borçlar, ödemeler, firmalar, kartlar, kira ve gelirlerin hepsi gelir.</p>${dug("yukle","","📂 Yedek dosyasını seç","ana-dugme")}<p style="margin:14px 0 0">${dug("borc","","Yedeksiz başla: borç ekle")}</p></div></div>`; }
    else { ic.innerHTML=`<div id="fnKok"><button class="geri" type="button" onclick="location.hash=''">‹ Ana ekran</button>
      <div class="liste-ust"><h1>💰 Finans</h1>${dug("borc","","＋ Borç ekle","fn-yes")}</div>
      <input id="fnAra" type="search" autocomplete="off" placeholder="🔍 Firma ya da açıklama ara" aria-label="Finansta ara">
      <div class="h-sekmeler" id="fnSekme">${SEKME.map(([s,ad])=>`<button type="button" class="h-sekme" data-fn="sekme" data-id="${s}">${ad}</button>`).join("")}</div><div id="fnMesaj"></div><div id="fnGovde"></div></div>`;
      const a=document.getElementById("fnAra"); a.value=ara; a.addEventListener("input",()=>{ ara=a.value; govde(); }); govde(); }
    document.getElementById("fnKok").addEventListener("click", tikla); sekmeVeri();
  }
  async function sekmeVeri(){ const yon=YON, s=sekme;
    if(/^(sgk|takvim|aylar|karzarar)$/.test(s)) sgkOku().then(y=>{ if(y && yon===YON && sekme===s && !kilitli() && yuklu) govde(); });
    if((s==="depo"||s==="sgk") && !(rx && Date.now()-rxT<600000)) await rxOku();
    else if((s==="gelir"||s==="aylar"||s==="takvim"||s==="karzarar") && (gelirAy===null || Date.now()-gelirT>600000)){ try{
        const ta=ANA && Date.now()-ANA.t<600000, [p,o]=ta && ANA.P ? [ANA.P,ANA.a] : await Promise.all(["panel","ana_ekran"].map(async n=>{ const r=await db.rpc(n); if(r.error) throw r.error; return r.data; }));
        const by=bugun().slice(0,7), L=((p && p.aylik)||[]).slice(); if(o && o.bu_ay_ciro!=null){ const i=L.findIndex(x=>String(x.ay||x.gun).slice(0,7)===by), y={ ...(i<0?{ ay:by+"-01", alis:o.bu_ay_alis||0 }:L[i]), ciro:o.bu_ay_ciro, kar:o.bu_ay_kar }; if(i<0) L.push(y); else L[i]=y; }
        gunC=((p && p.gunluk)||[]).map(x=>({ g:String(x.gun).slice(0,10), c:Math.round(Number(x.ciro||0)*100), k:Math.round(Number(x.kar||0)*100) })).sort((x,y)=>x.g<y.g?-1:1);
        gelirAy=L; gelirT=Date.now(); }catch(e){ if(gelirAy===null) gelirAy=[]; } if(s==="karzarar") await kzOku(); }
    else if(s==="karzarar"){ if(!await kzOku()) return; }
    else if(s==="gecmis" && arsiv===null){ try{ const r=await ayarOku("finans_arsiv"); arsiv=r?JSON.parse(r.deger):false; }catch(e){ return; } }
    else return;
    if(yon===YON && sekme===s && !kilitli()) govde(); }

  /* ---------- pencere ---------- */
  function pencere(baslik, alanlar, ok, silFn, canli){
    document.getElementById("fnPerde")?.remove(); const p=document.createElement("div"); p.className="perde"; p.id="fnPerde";
    p.innerHTML=`<form autocomplete="off"><h2>${baslik}</h2>${alanlar.map(a=>`<label class="alan"><span>${a.ad}</span>${a.sec?`<select name="${a.k}">${a.sec.map(([v,t])=>`<option value="${kacis(v)}" ${String(v)===String(a.v??"")?"selected":""}>${kacis(t)}</option>`).join("")}</select>`:`<input name="${a.k}" type="${a.tur||"text"}" ${a.para?'inputmode="decimal"':""} value="${kacis(a.v??"")}" ${a.liste?`list="fnL_${a.k}"`:""}>${a.liste?`<datalist id="fnL_${a.k}">${a.liste.map(x=>`<option value="${kacis(x)}">`).join("")}</datalist>`:""}`}</label>`).join("")}
      <p class="fn-ip"></p><div class="hata" role="alert"></div><button class="ana-dugme" type="submit">Kaydet</button><div class="yan"><button class="ikincil" type="button" data-kapat>Vazgeç</button>${silFn?'<button class="ikincil fn-kir" type="button" data-sil>Sil</button>':""}</div></form>`;
    document.body.appendChild(p); const f=p.querySelector("form"), hata=p.querySelector(".hata"), kapat=()=>p.remove();
    p.querySelector("[data-kapat]").onclick=kapat; if(silFn){ const s=p.querySelector("[data-sil]"); let e=false; s.onclick=()=>{ if(!e){ e=true; s.textContent="Emin misin? Sil"; return; } silFn(); kapat(); kaydet(); govde(); }; }
    if(canli){ const c=e=>{ p.querySelector(".fn-ip").innerHTML=canli(f,e&&e.target&&e.target.name)||""; }; f.addEventListener("input",c); c(); p.querySelector(".fn-ip").onclick=e=>{ const b=e.target.closest("[data-koy]"); if(b) f.elements.vade.value=b.dataset.koy; }; }
    f.onsubmit=e=>{ e.preventDefault(); const v={}; for(const a of alanlar){ v[a.k]=f.elements[a.k].value.trim(); if(a.para){ const k=v[a.k]===""&&a.bos?0:kurus(v[a.k]); if(k===null||(!k&&!a.bos)){ hata.textContent=a.ad+" yazılmalı."; f.elements[a.k].focus(); return; } v[a.k]=k; } else if(a.sart && !v[a.k]){ hata.textContent=a.ad+" yazılmalı."; f.elements[a.k].focus(); return; } }
      const h=ok(v); if(typeof h==="string"){ hata.textContent=h; return; } kapat(); kaydet(); if(!document.getElementById("fnKok")) return; if(document.getElementById("fnGovde")) govde(); else ciz(); };
    setTimeout(()=>{ const i=f.querySelector("input"); if(i){ i.focus(); i.select&&i.select(); } },30); }
  const katSec = yon => [["","—"],...var_("kat").filter(k=>k.yon===yon).map(k=>[k.id,k.ad])];
  function firmaBul(ad){ const n=araMetni(ad); if(!n) return null; let f=var_("firma").find(x=>araMetni(x.ad)===n); if(!f){ f={ id:yeniId(), t:"firma", ad:ad.trim(), tur:"firma", kat:null }; l.push(f); } return f; }
  // yeni yazılan kayıt her zaman ekranda görünsün: arama ve süzgeç kalkar, satır işaretlenir
  function goster(b){ vurgu=b.id; ara=""; if(sekme==="takvim"){ tkAy=b.vade.slice(0,7); tkGun=b.vade; } else if(sekme!=="depo"){ sekme="odenecek"; ayF=null; } }
  function anim(tur,k){ document.getElementById("fnAnim")?.remove(); const e=document.createElement("div"); e.id="fnAnim"; e.setAttribute("aria-hidden","true"); const iyi=tur==="iyi";
    e.innerHTML=`<div class="an-k ${iyi?"an-iyi":"an-kot"}"><span class="an-y">${iyi?"🥳":"🥺"}</span><b>${iyi?"+":"−"}${kr(k)}</b></div>`+Array.from({length:iyi?14:4},(_,i)=>`<i class="${iyi?"an-p":"an-u"}" style="left:${iyi?6+i*6.6:38+i*8}%;animation-delay:${(i*(iyi?53:140))%600}ms">${iyi?["🪙","✨","💚","🎉"][i%4]:"💸"}</i>`).join("");
    document.body.appendChild(e); setTimeout(()=>e.remove(),2100); }
  function sgkAyar(id,y){ let x=bul("sgf_"+id); if(!x) l.push(x={ id:"sgf_"+id, t:"sgkf" }); for(const k in y) if(y[k]===null) delete x[k]; else x[k]=y[k]; }
  function kzSec(b,e){ if(!/^20\d\d-\d\d-\d\d$/.test(b) || !/^20\d\d-\d\d-\d\d$/.test(e)) return; if(b>e) [b,e]=[e,b]; kzB=b; kzS=e; kzHata=""; govde(); sekmeVeri(); }
  const silici = x => x ? ()=>{ x.sil=new Date().toISOString(); } : null;
  function borcPen(b0, on){ const b=b0||null, y=b||on||{}, od=b?(hesap().get(b.id)||0):0; pencere(b?"Borcu düzenle":"Borç ekle",[{k:"firma",ad:"Firma",v:firmaAd(y.firma)||y.firmaAd||"",liste:var_("firma").map(f=>f.ad)},{k:"ad",ad:"Açıklama",v:y.ad||""},{k:"tutar",ad:"Tutar (₺)",para:1,v:y.tutar?yaz(y.tutar):""},{k:"vade",ad:"Vade",tur:"date",v:y.vade||bugun(),sart:1},{k:"kat",ad:"Tür",sec:katSec("gider"),v:y.kat||""}],v=>{
      if(!v.firma && !v.ad) return "Firma ya da açıklama yaz."; if(v.tutar<od) return "Bu borcun "+kr(od)+" kısmı ödenmiş, tutar bundan az olamaz.";
      const f=firmaBul(v.firma), x=b||{ id:yeniId(), t:"borc", giris:bugun() }; Object.assign(x,{ firma:f?f.id:null, ad:v.ad, tutar:v.tutar, vade:v.vade, kat:v.kat||(f&&f.kat)||null }); if(!b){ if(on&&on.ettn){ x.ettn=on.ettn; x.fatno=on.fatno; } l.push(x); goster(x); anim("kot",x.tutar); } }, b && !od ? silici(b) : null); }
  function ode(b,k,tarihi,yontem,not){ const p={ id:yeniId(), t:"odeme", tarih:tarihi||bugun(), tutar:k, yontem:yontem||"havale", firma:b.firma||null, kat:b.kat||null, not:not||null, dagit:[{ b:b.id, k }] }; l.push(p); sonIslem={ id:p.id, ad:borcAd(b), k }; }
  const kalan = b => b.tutar-(hesap().get(b.id)||0);
  const IS = {
    // henüz yazılmamış kira/maaş erkenden ödenirse önce borç yazılır, sonra ödenir (aynı ay ikinci kez yazılmaz)
    planode(id){ const [r,v]=id.split("|"), p=planli(v.slice(0,7)).find(x=>x.r.id===r && x.vade===v); if(!p) return; const b={ id:"t_"+r+"_"+v, t:"borc", ad:p.r.ad, kat:p.r.kat||null, firma:p.r.firma||null, vade:v, tutar:p.k, tekrar:r, giris:bugun() }, e=bul(b.id); if(e){ delete e.sil; Object.assign(e,b); } else l.push(b); IS.ode(b.id); },
    sgkbu(k){ let x=bul("ayar_sgk"); if(!x) l.push(x={ id:"ayar_sgk", t:"ayar", al:[] }); x.al=[...new Set([...(x.al||[]),k])]; sgkF=null; kaydet(); govde(); sekmeVeri(); },
    kzcip(id){ const h=kzHazir().find(x=>x[0]===id); if(h) kzSec(h[2],h[3]); }, kztekrar(){ kzHata=""; govde(); sekmeVeri(); },
    ayf(id){ ayF=id||null; govde(); }, temizle(){ ara=""; govde(); }, ayagit(id){ ayF=id; ara=""; sekme="odenecek"; govde(); },
    tkay(n){ tkAy=n==="0"?bugun().slice(0,7):ayEkle(tkAy,+n); tkGun=n==="0"?bugun():null; govde(); }, tkgun(v){ tkGun=v; govde(); document.getElementById("tkDetay")?.scrollIntoView({ block:"nearest" }); }, borcgun(v){ borcPen(null,{ vade:v }); },
    dus(id){ const g=ozGider(tkAy).L.find(x=>x.id===id); if(!g) return; let x=bul("ayar_oz"); if(!x) l.push(x={ id:"ayar_oz", t:"ayar", dus:{} }); const h=nakitMi(tkAy)?"dusN":"dus"; x[h]={ ...x[h], [id]:!g.dus }; kaydet(); govde(); },
    gday(n){ gdAy=ayEkle(gdAy,+n); govde(); },
    hizli(ad){ IS.tekrar("",ad); },
    sgk(a){ const S=elleSgk(a), T=sgkListe().filter(f=>f.a===a && !f.kan && !f.yok).reduce((t,f)=>t+f.tutar,0); pencere(ayAd(a)+" SGK tutarı",[{k:"tutar",ad:"SGK'dan gelecek tutar (₺)",para:1,v:S?yaz(S.tutar):T?yaz(T):""},{k:"tarih",ad:"Ne zaman yatacak",tur:"date",v:S?S.tarih:sgkVade(a),sart:1}],v=>{ let x=bul("sgk_"+a); if(!x) l.push(x={ id:"sgk_"+a, t:"sgk", ay:a }); delete x.sil; x.tutar=v.tutar; x.tarih=v.tarih; }, S?()=>{ const x=bul("sgk_"+a); if(x) x.sil=new Date().toISOString(); }:null, ()=>"Yazdığın tutar, bu ayın normal SGK faturalarının yerine geçer. Kan ürünü ayrı kalır."); },
    sgkkan(id){ const f=sgkListe().find(x=>x.id===id); if(!f) return; sgkAyar(id,{ kan:!f.kan, vade:null }); kaydet(); govde(); },
    sgkduz(id){ const f=sgkListe().find(x=>x.id===id); if(!f) return; let son=f.kan?"1":""; pencere(tarih(f.tarih)+" faturası · "+kr(f.tutar),[{k:"tur",ad:"Fatura türü",sec:[["","Normal"],["1","Kan ürünü"],["x","Hesaba katma"]],v:f.yok?"x":f.kan?"1":""},{k:"vade",ad:"Yatacağı gün",tur:"date",v:f.vade,sart:1}],v=>{ if(v.tur==="x") return void sgkAyar(id,{ yok:1 }); const kan=v.tur==="1"; sgkAyar(id,{ yok:null, kan, vade:v.vade===sgkGun(f.tarih,kan)?null:v.vade }); }, null,
        (p,ad)=>{ const t=p.elements.tur.value; if(ad==="tur" && t!=="x" && t!==son){ son=t; p.elements.vade.value=sgkGun(f.tarih,t==="1"); } return t==="x"?"Bu fatura gelecek paraya eklenmez.":""; }); },
    sgkgrup(k){ const g=sgkOdeme().find(x=>x.k===k && !x.geldi); if(!g) return; const ids=g.F.map(f=>f.id); pencere(g.ad+" parası geldi",[{k:"tutar",ad:"Gelen tutar (₺)",para:1,v:yaz(g.tutar)},{k:"tarih",ad:"Geldiği gün",tur:"date",v:g.vade<bugun()?g.vade:bugun(),sart:1}],v=>{ const gl=new Set(var_("gelir").flatMap(x=>x.sgf||[])); if(g.elle?sgkGeldi(g.elle):ids.some(i=>gl.has(i))) return;
        l.push({ id:yeniId(), t:"gelir", tarih:v.tarih, tutar:v.tutar, ...(g.elle?{ sgk:g.elle }:{ sgf:ids }), kat:(var_("kat").find(q=>q.yon==="gelir"&&/sgk/i.test(q.ad))||{}).id||null, not:g.ad }); anim("iyi",v.tutar); }); },
    sekme(id){ sekme=id; sonIslem=null; ayF=null; if(id==="takvim" && !tkGun) tkGun=bugun(); govde(); sekmeVeri(); },
    ode(id){ const b=bul(id), k=b?kalan(b):0; if(k<=0) return ciz(); ode(b,k); kaydet(); govde(); },
    kismi(id){ const b=bul(id); if(!b) return; const k=kalan(b); pencere(kacis(borcAd(b))+" ödemesi",[{k:"tutar",ad:"Ödenen (₺)",para:1,v:yaz(k)},{k:"tarih",ad:"Tarih",tur:"date",v:bugun(),sart:1},{k:"yontem",ad:"Nasıl",sec:Object.entries(YONTEM),v:"havale"},{k:"not",ad:"Not"}],v=>{ const g=kalan(b); if(v.tutar>g) return "Kalan borç "+kr(g)+". Bundan fazla yazılamaz."; ode(b,v.tutar,v.tarih,v.yontem,v.not); }); },
    odemesil(id){ const p=bul(id); if(p) p.sil=new Date().toISOString(); if(sonIslem&&sonIslem.id===id) sonIslem=null; kaydet(); govde(); },
    borc(id){ borcPen(id?bul(id):null); },
    firma(id){ const f=bul(id); pencere("Firma",[{k:"ad",ad:"Ad",v:f.ad,sart:1},{k:"kat",ad:"Tür",sec:katSec("gider"),v:f.kat||""}],v=>{ f.ad=v.ad; f.kat=v.kat||null; }, l.some(x=>!x.sil && x.firma===id)?null:silici(f)); },
    firmaode(id){ ara=firmaAd(id); sekme="odenecek"; ciz(); },
    kart(id){ const k=id?bul(id):null, y=k||{}; pencere(k?"Kartı güncelle":"Kart ekle",[{k:"ad",ad:"Kart adı",v:y.ad,sart:1},{k:"borc",ad:"Güncel borç (₺)",para:1,bos:1,v:yaz(y.borc)},{k:"limit",ad:"Limit (₺)",para:1,bos:1,v:yaz(y.limit)},{k:"kesim",ad:"Hesap kesim günü",tur:"number",v:y.kesim},{k:"son",ad:"Son ödeme tarihi",tur:"date",v:y.son}],v=>{ const x=k||{ id:yeniId(), t:"kart" }; Object.assign(x,{ ad:v.ad, borc:v.borc, limit:v.limit, kesim:+v.kesim||null, son:v.son||null, guncel:bugun() }); if(!k) l.push(x); }, silici(k)); },
    tekrar(id,ad){ const r=id?bul(id):null, y=r||{ ad:ad||"" }; const kt=y.kat||(ad&&(var_("kat").find(k=>k.yon==="gider"&&araMetni(k.ad).includes(araMetni(ad)))||{}).id)||"";
      pencere(r?"Düzenle":"Her ay ödenecek",[{k:"ad",ad:"Ne ödemesi",v:y.ad,sart:1},{k:"tutar",ad:"Aylık tutar (₺)",para:1,v:y.tutar?yaz(y.tutar):""},{k:"gun",ad:"Ayın kaçında",sec:Array.from({length:31},(_,i)=>[i+1,gunEk(i+1)]),v:y.gun||1},{k:"kat",ad:"Tür",sec:katSec("gider"),v:kt},...(r?[{k:"aktif",ad:"Durum",sec:[["1","Devam ediyor"],["","Durduruldu"]],v:r.aktif?"1":""}]:[])],v=>{ const g=+v.gun, x=r?bul(id):{ id:yeniId(), t:"tekrar", once:30, giris:bugun() }, eski=x.tutar, vardi=x.aktif, ak=r?!!v.aktif:true;
        if(!r){ x.sonraki=sonrakiVade(g); l.push(x); vurgu=x.id; ara=""; }
        else if(!ak){ const sil=new Set(gelenecek(x).map(b=>b.id)); l=l.filter(b=>!sil.has(b.id)); }
        else { for(const b of gelenecek(x)){ if(b.tutar===eski) b.tutar=v.tutar; b.ad=v.ad; b.kat=v.kat||null; const nv=gunle(b.vade.slice(0,7),g); if(x.gun!==g && nv>bugun()) b.vade=nv; } if(!vardi || !x.sonraki) x.sonraki=sonrakiVade(g); else if(x.gun!==g){ const nv=gunle(x.sonraki.slice(0,7),g); x.sonraki=nv>bugun()?nv:sonrakiVade(g); } }
        Object.assign(x,{ ad:v.ad, tutar:v.tutar, gun:g, kat:v.kat||null, aktif:ak }); tekrarUret(); if(!r) anim("kot",v.tutar); }, r?()=>{ const x=bul(id), sil=new Set(gelenecek(x).map(b=>b.id)); x.sil=new Date().toISOString(); l=l.filter(b=>!sil.has(b.id)); }:null,
        f=>{ if(f.elements.aktif && !f.elements.aktif.value) return "Durdurunca ileriki ödenmemiş ayları da listeden kalkar."; const g=+f.elements.gun.value; return r?"Değişiklik bundan sonraki ödenmemiş aylara da uygulanır.":"İlk ödeme: <b>"+tarih(sonrakiVade(g))+"</b>. Geçmiş aylar yazılmaz."; }); },
    gelir(id){ const i=id?bul(id):null, y=i||{}; pencere(i?"Geliri düzenle":"Gelir ekle",[{k:"tutar",ad:"Tutar (₺)",para:1,v:y.tutar?yaz(y.tutar):""},{k:"tarih",ad:"Tarih",tur:"date",v:y.tarih||bugun(),sart:1},{k:"kat",ad:"Tür",sec:katSec("gelir"),v:y.kat||""},{k:"not",ad:"Not",v:y.not}],v=>{ const x=i||{ id:yeniId(), t:"gelir" }; Object.assign(x,{ tutar:v.tutar, tarih:v.tarih, kat:v.kat||null, not:v.not||null }); if(!i){ l.push(x); ara=""; anim("iyi",v.tutar); } }, silici(i)); },
    rxborc(id){ const i=id.lastIndexOf("|"), d=id.slice(0,i), a=id.slice(i+1), m=depoAylar(d).find(x=>x.a===a); if(!m) return; const gec=gunFarki(m.vade)<0; let elle=false;
      pencere(kacis(d)+" · "+ayAd(a),[{k:"eks",ad:"Depo ekstresindeki tutar (yoksa boş bırak)",para:1,bos:1,v:m.eks?yaz(m.eks.tutar):""},{k:"tutar",ad:"Borca yazılacak (₺)",para:1,bos:1,v:!gec&&m.fark>100?yaz(m.fark):""},{k:"vade",ad:"Vade (günü sen seç)",tur:"date",v:""}],v=>{ if(v.tutar && !v.vade) return "Vadeyi seç. Önerilerden birine de dokunabilirsin.";
        const e="eks_"+d+"_"+a; if(v.eks){ let x=bul(e); if(!x) l.push(x={ id:e, t:"ekstre", depo:d, ay:a }); delete x.sil; x.tutar=v.eks; } else l=l.filter(x=>x.id!==e);
        if(v.tutar){ const f=depoFirma(d)||rxFirma(d); f.rx=f.rx||d; const b={ id:yeniId(), t:"borc", firma:f.id, kat:f.kat||(var_("kat").find(k=>/depo/i.test(k.ad))||{}).id||null, ad:ayAd(a)+" faturaları", vade:v.vade, tutar:v.tutar, rxDepo:d, rxAy:a, giris:bugun() }; l.push(b); anim("kot",b.tutar); } }, null,
        (f,ad)=>{ if(ad==="tutar") elle=true; const e=kurus(f.elements.eks.value), t=e||m.x.top; if(ad==="eks" && !elle && !gec) f.elements.tutar.value=t-m.kayitli>100?yaz(t-m.kayitli):""; const dg=m.f?var_("borc").filter(b=>b.firma===m.f.id && !b.rxAy && [2,3].some(n=>b.vade.slice(0,7)===ayEkle(a,n))):[]; return "Öneri: "+[2,3].map(n=>"<button type='button' class='hcip' data-koy='"+oneri(a,n)+"'>"+n+" ay sonra: "+gunAy(oneri(a,n))+"</button>").join(" ")+"<br>Rx'teki faturalar: <b>"+kr(m.x.top)+"</b><br>Borçta kayıtlı: <b>"+kr(m.kayitli)+"</b>"+(e?"<br><b class='"+(Math.abs(e-m.x.top)>100?"fn-kir":"tk-yes")+"'>"+ekstreYazi(e,m.x.top)+"</b>":"")+(dg.length?"<br>Önceden yazılmış, aynı olabilir: "+dg.map(b=>tarih(b.vade)+" "+kr(b.tutar)).join(", "):""); }); },
    rxac(id){ acikAy.has(id)?acikAy.delete(id):acikAy.add(id); govde(); }, rx(){ rx=null; if(sgkHata) sgkF=null; govde(); sekmeVeri(); },
    kolay(id){ const k=(kolay||[]).find(x=>x.id===id); if(k) borcPen(null,{ firmaAd:k.ad, tutar:k.tutar, ettn:k.id, fatno:k.no, vade:bugun() }); },
    gerigetir(id){ const x=bul(id); if(!x) return; if(x.t==="odeme"){ const o=hesap(); if((x.dagit||[]).some(d=>{ const b=bul(d.b); return !b || b.sil || (o.get(d.b)||0)+d.k>b.tutar; })) return alert("Bu ödeme geri getirilemiyor: borç silinmiş ya da başka ödemeyle kapanmış."); } delete x.sil; x.tmz=1; if(x.t==="tekrar"){ x.sonraki=sonrakiVade(x.gun); tekrarUret(); } kaydet(); govde(); },
    async indir(){ if(arsiv===null){ try{ const r=await ayarOku("finans_arsiv"); arsiv=r?JSON.parse(r.deger):false; }catch(e){ return alert("Arşiv okunamadı: "+hataMetni(e)); } } const a=document.createElement("a"); a.href=URL.createObjectURL(new Blob([JSON.stringify({ format:"eczane2-finans", zaman:new Date().toISOString(), kayit:l, arsiv:arsiv||null })],{ type:"application/json" })); a.download="finans-yedek-"+bugun()+".json"; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),5000); },
    yukle(){ const i=document.createElement("input"); i.type="file"; i.accept=".json,application/json"; i.onchange=()=>i.files[0]&&i.files[0].text().then(yukle); i.click(); }
  };
  function rxFirma(d){ const f={ id:yeniId(), t:"firma", ad:d, tur:"depo", kat:(var_("kat").find(k=>/depo/i.test(k.ad))||{}).id||null, rx:d }; l.push(f); return f; }
  function yukle(metin){ let c; try{ c=cevir(JSON.parse(String(metin).replace(/^\uFEFF/,""))); }catch(e){ return alert(e instanceof SyntaxError?"Dosya okunamadı, yedek dosyası değil.":e.message); }
    const var2=new Set(l.map(x=>x.id)), yeni=c.s.filter(x=>!var2.has(x.id)), s=t=>yeni.filter(x=>x.t===t).length, od={}; for(const x of c.s) if(x.t==="odeme") for(const a of x.dagit) od[a.b]=(od[a.b]||0)+a.k;
    const top=c.s.filter(x=>x.t==="borc").reduce((t,b)=>t+b.tutar-(od[b.id]||0),0);
    pencere("Yedek hazır",[],()=>{},null); const f=document.querySelector("#fnPerde form"), d=f.querySelector(".ana-dugme"); f.querySelector("h2").insertAdjacentHTML("afterend",`<p>${s("borc")} borç, ${s("odeme")} ödeme, ${s("firma")} firma, ${s("kart")} kart, ${s("tekrar")} sabit gider, ${s("gelir")} gelir eklenecek.<br>Yedekteki ödenecek toplam: <b>${kr(top)}</b>${c.fark?`<br><b class="fn-kir">${c.fark} borcun ödemesi yedekte tutmuyor.</b>`:""}<br>Programda zaten olan kayıtlara dokunulmaz.</p>`);
    d.textContent="Yükle"; f.onsubmit=async e=>{ e.preventDefault(); d.disabled=true; d.textContent="Yükleniyor…";
      try{ await ayarYaz("finans_arsiv", JSON.stringify(c.arsiv)); }catch(x){ d.disabled=false; d.textContent="Tekrar dene"; f.querySelector(".hata").textContent=hataMetni(x); return; }
      arsiv=c.arsiv; const v3=new Set(l.map(x=>x.id)); l.push(...c.s.filter(x=>!v3.has(x.id))); tekrarUret(); kaydet(); document.getElementById("fnPerde")?.remove(); sekme="odenecek"; if(document.body.dataset.ekran==="finans") ciz(); }; return c; }
  function tikla(e){ const b=e.target.closest("[data-fn]"); if(!b || !IS[b.dataset.fn]) return; const f=b.dataset.fn;
    if(/^(ode|planode|odemesil|gerigetir)$/.test(f)){ if(Date.now()-sonTik<600) return; sonTik=Date.now(); }   // çift tıklama alttaki satırı da ödendi yapmasın
    IS[f](b.dataset.id); }
  function stil(){ if(document.getElementById("fnStil")) return; const s=document.createElement("style"); s.id="fnStil"; s.textContent=`
#fnKok h1{margin:0 0 6px;font-size:24px}#fnAra{width:100%;padding:12px 14px;margin:0 0 10px;border:1px solid var(--cizgi);border-radius:12px;background:var(--giris);color:var(--murekkep);font:inherit}
.fn-kutular{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:0 0 14px}.fn-kutu small{color:var(--soluk);display:block}.fn-kutu b{display:block;font-size:21px;margin:4px 0 2px}
.fn-bas{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin:18px 2px 8px}.fn-bas h2{margin:0;font-size:16px}
.fn-s{display:grid;grid-template-columns:minmax(0,1fr) 130px 150px minmax(210px,auto);gap:12px;align-items:center;padding:11px 16px;border-top:1px solid var(--cizgi);content-visibility:auto;contain-intrinsic-size:auto 60px}.fn-s:first-child{border-top:0}
.fn-s small{display:block;font-size:12.5px;color:var(--soluk)}.fn-ad{min-width:0;overflow-wrap:anywhere}.fn-p{text-align:right}.fn-b{display:flex;gap:6px;justify-content:flex-end;align-items:center;flex-wrap:wrap}
.fn-ince{grid-template-columns:minmax(0,1fr) 170px;padding:7px 16px;font-size:14px}.fn-ayb{display:flex;justify-content:space-between;padding:8px 16px;background:var(--yuzey2);border-top:1px solid var(--cizgi);font-size:14px}
.fn-d{font-size:14px;padding:7px 11px;cursor:pointer}.fn-yes{background:var(--yesil-acik);color:var(--yesil);border:1px solid var(--yesil);border-radius:10px;font-weight:600}.ana-dugme.fn-d{padding:13px;font-size:16px}
#fnKok .fn-kir,#fnPerde .fn-kir,.fn-s .fn-kir{color:var(--kirmizi)}.fn-s .fn-amb{color:var(--amber)}.fn-ic{grid-column:1/-1;font-size:13.5px;color:var(--soluk)}.fn-ic div{display:flex;justify-content:space-between;padding:4px 0;border-top:1px dashed var(--cizgi)}
.fn-mesaj{background:var(--yesil-acik);color:var(--yesil);border-radius:12px;padding:10px 14px;margin:0 0 12px}.fn-d2{display:flex;gap:8px;flex-wrap:wrap}
#fnPerde form{max-width:400px;max-height:92vh;overflow:auto}#fnPerde input,#fnPerde select{letter-spacing:0;font-size:16px;color:var(--murekkep)}#fnPerde select{width:100%;padding:12px 14px;border:1px solid var(--cizgi);border-radius:10px;background:var(--giris)}
.fn-ip{margin:0 0 10px!important;line-height:1.5}.fn-ip:empty{display:none}.tk-yes{color:var(--yesil)}
@keyframes fnYeni{0%,60%{background:var(--yesil-acik)}100%{background:transparent}}.fn-s.fn-yeni{animation:fnYeni 2.6s ease-out;content-visibility:visible}.fn-sk.fn-yeni{outline:2px solid var(--yesil)}
.fn-hizli{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 14px}.fn-kartlar{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px}.fn-sk{display:flex;flex-direction:column;gap:8px}.fn-sk small{font-size:12.5px;color:var(--soluk);display:block}.fn-sk-u{display:flex;align-items:center;gap:10px}.fn-sk-u .fn-ad{flex:1}.fn-sim{font-size:24px}.fn-tut{font-size:24px;font-weight:700}.fn-sk-a{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:14px;flex-wrap:wrap;margin-top:auto}.fn-sk-a .fn-amb{color:var(--amber)}.fn-dur{opacity:.6}
.tk-ozet{margin-bottom:8px}.tk-dus{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:0 0 14px}.tk-dus .hcip{font-size:12.5px;padding:4px 10px}.tk-dus .hcip:not(.secili){color:var(--soluk)}
.sgk-sag{display:flex;align-items:center;gap:10px}.sgk-det{margin:16px 0}.sgk-det summary{cursor:pointer;color:var(--soluk);font-size:14px;padding:6px 0}.fn-ip .hcip{padding:4px 10px;margin:2px 0}
.kz-ust{display:flex;gap:12px;flex-wrap:wrap;align-items:center;margin:0 0 14px}.kz-ust label{font-size:14px;color:var(--soluk)}.kz-ust input{font:inherit;color:var(--murekkep);background:var(--giris);border:1px solid var(--cizgi);border-radius:10px;padding:8px 10px;margin-left:6px}.kz-s{display:grid;grid-template-columns:1.4fr 1fr 1fr 1fr 1fr;gap:10px;padding:11px 16px;border-top:1px solid var(--cizgi);align-items:center}.kz-s:first-child{border-top:0}.kz-s>span:not(:first-child){text-align:right}.kz-s small{display:block;font-size:12.5px;color:var(--soluk)}.kz-b{font-size:13px;color:var(--soluk)}.kz-gel{opacity:.75}.sgk-neden{margin:0 0 14px;border-color:var(--amber)}.sgk-neden p{margin:8px 0}
@media(max-width:760px){.kz-b{display:none}.kz-s{grid-template-columns:1fr 1fr}.kz-s>span:first-child{grid-column:1/-1}.kz-s>span:not(:first-child){text-align:left}.kz-s>span[data-ad]::before{content:attr(data-ad);display:block;font-size:12px;color:var(--soluk)}}
.sg{display:flex;justify-content:space-between;font-size:15px}.sg-f{border-top:1px solid var(--cizgi);padding-top:8px}
.tk-ust{display:flex;align-items:center;gap:8px;margin:0 0 10px;flex-wrap:wrap}.tk-ust h2{margin:0;font-size:18px;min-width:130px;text-align:center}.tk-oz{margin-left:auto;font-size:14px;color:var(--soluk)}.tk-oz b{color:var(--murekkep)}.tk-oz b.tk-yes{color:var(--yesil)}
.tk{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}.tk-b{font-size:12.5px;color:var(--soluk);text-align:center}.tk-g{display:flex;flex-direction:column;gap:3px;min-height:104px;padding:6px;background:var(--yuzey);border:1px solid var(--cizgi);border-radius:12px;cursor:pointer;text-align:left;font:inherit;color:inherit;min-width:0}.tk-g:hover{background:var(--hover)}.tk-n{font-size:13px;font-weight:600}.tk-bug{border-color:var(--yesil)}.tk-bug .tk-n{color:var(--yesil)}.tk-sec{box-shadow:0 0 0 2px var(--yesil)}
.tk-i{display:flex;justify-content:space-between;gap:4px;font-size:11.5px;border-radius:6px;padding:2px 5px;min-width:0}.tk-i i{font-style:normal;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tk-i b{white-space:nowrap}.tk-d{font-size:11px;color:var(--soluk)}.tk-m{display:none}
.tk-gec{background:var(--kirmizi-acik);color:var(--kirmizi)}.tk-yak{background:var(--amber-acik);color:var(--amber)}.tk-bek{background:var(--hover);color:var(--murekkep)}.tk-plan{border:1px dashed var(--cizgi);color:var(--soluk)}.tk-ode{background:var(--yesil-acik);color:var(--yesil)}.tk-krt{color:var(--mor)}.tk-gel{color:var(--mavi);border:1px solid var(--mavi)}.tk-ac{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0}.tk-ac span{font-size:12px;border-radius:6px;padding:2px 8px}
.ay-s{display:grid;grid-template-columns:120px minmax(0,1fr) 190px;gap:12px;align-items:center;width:100%;background:none;border:0;padding:7px 0;font:inherit;color:inherit;text-align:left}button.ay-s{cursor:pointer}.ay-s b{text-align:right}.ay-s small{display:block;font-weight:400;font-size:12px;color:var(--soluk)}.ay-c{position:relative;display:flex;height:16px;background:var(--hover);border-radius:8px}.ay-c i{background:var(--mavi);border-radius:8px}.ay-c .ay-p{opacity:.4}.ay-c u{position:absolute;top:-3px;bottom:-3px;width:2px;background:var(--yesil)}.ay-t{border-top:1px solid var(--cizgi)}
#fnAnim{position:fixed;inset:0;z-index:140;pointer-events:none;overflow:hidden}.an-k{position:absolute;left:50%;top:38%;transform:translate(-50%,-50%);background:var(--yuzey);border:1px solid var(--cizgi);border-radius:18px;padding:14px 24px;text-align:center;box-shadow:0 12px 40px rgba(0,0,0,.18);animation:anK 2s ease both}.an-y{display:block;font-size:46px;line-height:1.2}.an-k b{font-size:20px}.an-iyi b{color:var(--yesil)}.an-kot b{color:var(--kirmizi)}.an-iyi .an-y{animation:anZ .5s ease-in-out 3 alternate}.an-kot .an-y{animation:anS .7s ease-in-out 3 alternate}
.an-p,.an-u{position:absolute;font-style:normal;font-size:24px;opacity:0}.an-p{top:-30px;animation:anD 1.4s ease-in both}.an-u{top:44%;animation:anU 1.5s ease-out both}
@keyframes anK{0%{opacity:0;transform:translate(-50%,-40%) scale(.85)}15%,75%{opacity:1;transform:translate(-50%,-50%) scale(1)}100%{opacity:0;transform:translate(-50%,-55%)}}@keyframes anZ{to{transform:translateY(-9px) rotate(8deg)}}@keyframes anS{to{transform:translateY(4px) rotate(-7deg)}}@keyframes anD{10%{opacity:1}100%{opacity:0;transform:translateY(75vh) rotate(220deg)}}@keyframes anU{15%{opacity:.9}100%{opacity:0;transform:translate(26px,-190px) rotate(18deg)}}@media(prefers-reduced-motion:reduce){.an-p,.an-u{display:none}.an-y{animation:none!important}}
@media(max-width:760px){.tk{gap:3px}.tk-g{min-height:54px;padding:4px;border-radius:9px}.tk-i,.tk-d{display:none}.tk-m{display:block;font-size:10.5px;overflow:hidden}.tk-m b{border-radius:5px;padding:1px 3px;border:0}.tk-oz{margin-left:0;width:100%}.ay-s{grid-template-columns:1fr auto}.ay-s .ay-c{grid-column:1/-1;grid-row:2}#fnSekme{flex-wrap:nowrap;overflow-x:auto}#fnSekme .h-sekme{white-space:nowrap}
.fn-s{grid-template-columns:minmax(0,1fr) auto;gap:6px 12px}.fn-s .fn-t{grid-column:1;grid-row:2;font-size:14px}.fn-s .fn-t small{display:inline;margin-left:6px}.fn-s .fn-p{grid-column:2;grid-row:1}.fn-s .fn-b{grid-column:1/-1}.fn-ince{display:block}}`; document.head.appendChild(s); }

  let anaT=0, anaV=null;
  async function anaKutu(){ const yon=YON; try{
      if(Date.now()-anaT>300000 || yuklu){ const r=yuklu?null:await ayarOku("finans"), L=yuklu?l:r?JSON.parse(r.deger):[], o={}; for(const p of L) if(p.t==="odeme"&&!p.sil) for(const d of p.dagit||[]) o[d.b]=(o[d.b]||0)+d.k;
        const g=L.filter(b=>b.t==="borc"&&!b.sil&&b.tutar>(o[b.id]||0)).map(b=>gunFarki(b.vade)); anaV={ gec:g.filter(x=>x<0).length, bug:g.filter(x=>x===0).length, haf:g.filter(x=>x>0&&x<=7).length }; anaT=Date.now(); }
      const ic=document.getElementById("icerik"); if(yon!==YON || !ic || !anaV || !(anaV.gec+anaV.bug+anaV.haf) || document.getElementById("fnAna")) return;
      const k=document.createElement("button"); k.type="button"; k.id="fnAna"; k.className="kart"; k.style.cssText="display:flex;justify-content:space-between;align-items:center;gap:10px;width:100%;margin-bottom:14px;padding:12px 18px;cursor:pointer;text-align:left;font:inherit;color:inherit;border-color:var(--"+(anaV.gec?"kirmizi":"amber")+")";
      k.innerHTML="<span>💰 <b>Ödemeler:</b> "+[anaV.gec?anaV.gec+" gecikmiş":"",anaV.bug?"bugün "+anaV.bug:"",anaV.haf?"7 gün içinde "+anaV.haf:""].filter(Boolean).join(" · ")+"</span><span>›</span>"; k.onclick=()=>{ sekme="odenecek"; document.getElementById("finansDugme").click(); }; ic.prepend(k);
    }catch(e){} }
  async function sayfa(){
    stil(); hazirla(); document.getElementById("fnPerde")?.remove(); document.getElementById("finansDugme")?.classList.add("aktif"); const ic=document.getElementById("icerik"), yon=YON;
    if(kilitli()){ unut(); ic.innerHTML=`<div class="kart" style="max-width:440px;margin:30px auto;text-align:center"><h1 style="font-size:22px;margin:0 0 8px">💰 Finans</h1><p>Bu bölüm <b>Tutarlar</b> şifresiyle açılır.</p><button class="ana-dugme" type="button" id="fnAc">🔓 Şifreyle aç</button></div>`; document.getElementById("fnAc").onclick=()=>perdeAc("ac"); return; }
    if(yuklu) ciz(); else yukleniyor();
    try{ const an=ortakAn(), once=JSON.stringify(l), r=await ayarOku("finans"); if(kilitli()) return; await ortakTazele(O, r, an); if(kilitli()){ unut(); return; } const ilk=!yuklu; yuklu=true;
      if(tekrarUret()) kaydet(); if(yon!==YON) return; if(ilk) ciz(); else if(JSON.stringify(l)!==once && !document.getElementById("fnPerde")){ const s=document.activeElement, a=s && s.id==="fnAra"; if(a) govde(); else ciz(); }
    }catch(e){ if(yon===YON && !yuklu) hataGoster(e); }
  }
  return { sayfa, unut, anaKutu, _:{ sgkGun, sgkListe, sgkOdeme, cevir, yukle, kurus, liste:()=>l, acik, tekrarUret } };
})();
