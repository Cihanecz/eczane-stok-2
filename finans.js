/* 💰 Finans — yalnız Eczane 2. Tutarlar şifresiyle açılır.
   Veri: ayar tablosunda "finans" (tek liste, kayıt kayıt birleştirilir) ve "finans_arsiv" (eski programın tam kaydı).
   Tutarlar kuruş (tam sayı) tutulur. Borcun ödenen kısmı ayrıca saklanmaz, ödemelerden hesaplanır. */
const FIN = (()=>{
  let l = [], O = null, yuklu = false, sekme = "odenecek", ara = "", rx = null, rxT = 0, rxHata = "", kolay = null, arsiv = null, gelirAy = null, sonIslem = null, acikAy = new Set();
  const SEKME = [["odenecek","Ödenecekler"],["depo","Depolar ve faturalar"],["odenen","Ödenenler"],["firma","Firmalar"],["kart","Kartlar"],["sabit","Kira, maaş"],["gelir","Gelir"],["gecmis","Geçmiş ve yedek"]];
  const YONTEM = { havale:"Havale", kredi_karti:"Kredi kartı", nakit:"Nakit", cek:"Çek" };
  const AY = ["Ocak","Şubat","Mart","Nisan","Mayıs","Haziran","Temmuz","Ağustos","Eylül","Ekim","Kasım","Aralık"];
  const gunEk = n => n+"'"+(({10:"u",20:"si",30:"u"})[n]||["","i","si","ü","ü","i","sı","si","i","u"][n%10]);
  const KURAL = { ay:2, gun:17 };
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
  function unut(){ if(O && kirli(O)) return; l=[]; yuklu=false; rx=null; kolay=null; arsiv=null; gelirAy=null; sonIslem=null; ara=""; if(O) O.baz=null; }

  /* kira / maaş: vadesine 30 gün kala borç olarak yazılır; aynı ay iki kez yazılmaz */
  function tekrarUret(){ let n=0; const sinir=gunFarki;
    for(const r of var_("tekrar")){ if(!r.aktif || !r.sonraki) continue;
      for(let i=0;i<24 && sinir(r.sonraki)<=Math.max(30,r.once||0);i++){ const v=r.sonraki;
        if(!l.some(x=>x.t==="borc" && x.tekrar===r.id && x.vade===v)){ l.push({ id:"t_"+r.id+"_"+v, t:"borc", ad:r.ad, kat:r.kat||null, firma:r.firma||null, vade:v, tutar:r.tutar, tekrar:r.id, giris:bugun() }); }
        r.sonraki=gunle(ayEkle(v,1), r.gun); n++; } }
    return n; }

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

  /* Rx alışları (depo faturaları, KDV dahil) + Kolaysoft'tan gelen firma faturaları */
  async function rxOku(){
    if(rx && Date.now()-rxT<600000) return; rxHata="";
    try{
      const bas=ayEkle(bugun().slice(0,7),-4)+"-01", D={};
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
  function depoAylar(d){ const f=depoFirma(d), k=(f&&f.kural)||KURAL;
    return Object.entries(rx[d]).sort((a,b)=>a[0]<b[0]?1:-1).map(([a,x])=>{ const vade=gunle(ayEkle(a,k.ay),k.gun), kayitli=f?var_("borc").filter(b=>b.firma===f.id && b.vade.slice(0,7)===vade.slice(0,7)).reduce((t,b)=>t+b.tutar,0):0;
      return { a, x, vade, kayitli, fark:x.top-kayitli, f, bitti:a<bugun().slice(0,7) }; }); }

  /* ---------- ekran ---------- */
  const dug = (is,id,ad,sinif) => `<button type="button" class="${sinif||"ikincil"} fn-d" data-fn="${is}" data-id="${kacis(id||"")}">${ad}</button>`;
  const kutu = (ad,v,alt,renk) => `<div class="kart fn-kutu"><small>${ad}</small><b ${renk?`style="color:var(--${renk})"`:""}>${v}</b><span class="hkucuk">${alt||"&nbsp;"}</span></div>`;
  const bos = t => `<div class="bilgi-not">${t}</div>`;
  const uyar = t => !ara || araMetni(t).includes(araMetni(ara));
  const gYaz = g => g===0?"bugün":g===1?"yarın":g===-1?"dün":g>0?g+" gün sonra":(-g)+" gün geçti";
  function borcSatir(x){ const b=x.b, alt=borcAlt(b);
    return `<div class="fn-s"><div class="fn-ad"><b>${kacis(borcAd(b))}</b>${alt?`<small>${kacis(alt)}</small>`:""}</div>
      <div class="fn-t">${tarih(b.vade)}<small class="${x.g<0?"fn-kir":x.g<=7?"fn-amb":""}">${gYaz(x.g)}</small></div>
      <div class="fn-p"><b>${kr(x.kalan)}</b>${x.odenen?`<small>${kr(x.odenen)} ödendi</small>`:""}</div>
      <div class="fn-b">${dug("ode",b.id,"✓ Ödendi","fn-yes")}${dug("kismi",b.id,"Kısmi")}${dug("borc",b.id,"✏️")}</div></div>`; }
  function cOdenecek(){ const A=acik(), S=A.filter(x=>uyar(borcAd(x.b)+" "+borcAlt(x.b))), t=f=>A.filter(f).reduce((n,x)=>n+x.kalan,0), n=f=>A.filter(f).length+" kalem";
    const G=[["Gecikmiş",x=>x.g<0],["Bugün",x=>x.g===0],["7 gün içinde",x=>x.g>0&&x.g<=7],["30 gün içinde",x=>x.g>7&&x.g<=30],["Daha sonra",x=>x.g>30]];
    return `<div class="fn-kutular">${kutu("Gecikmiş",kr(t(x=>x.g<0)),n(x=>x.g<0),A.some(x=>x.g<0)?"kirmizi":"")}${kutu("Bugün + 7 gün",kr(t(x=>x.g>=0&&x.g<=7)),n(x=>x.g>=0&&x.g<=7),"amber")}${kutu("30 gün içinde",kr(t(x=>x.g>=0&&x.g<=30)),n(x=>x.g>=0&&x.g<=30))}${kutu("Toplam ödenecek",kr(t(()=>true)),A.length+" kalem")}</div>`
      + (S.length ? G.map(([ad,f])=>{ const s=S.filter(f); return s.length?`<div class="fn-bas"><h2>${ad}</h2><b>${kr(s.reduce((n,x)=>n+x.kalan,0))}</b></div><div class="tablo">${s.map(borcSatir).join("")}</div>`:""; }).join("") : bos(ara?"Aramaya uyan ödenecek yok.":"Ödenecek borç yok.")); }
  function cDepo(){
    let h="";
    if(rxHata) h+=bos("Rx alışları okunamadı: "+kacis(rxHata)+" "+dug("rx","","Tekrar dene"));
    else if(!rx) h+=`<div class="yukleniyor">Rx alışları okunuyor…</div>`;
    else { const D=Object.keys(rx).filter(uyar).sort((a,b)=>Object.values(rx[b]).reduce((t,x)=>t+x.top,0)-Object.values(rx[a]).reduce((t,x)=>t+x.top,0));
      h+=`<p class="hkucuk">Rx'e girilen depo faturaları, KDV dahil. Vade Rx'ten gelmediği için kuralla hesaplanır; kuralı depo ekstresine göre bir kez düzelt.</p>`;
      h+=D.map(d=>{ const A=depoAylar(d), f=A[0].f, k=(f&&f.kural)||KURAL;
        return `<div class="fn-bas"><h2>${kacis(d)}${f && araMetni(f.ad)!==araMetni(d)?` <span class="hkucuk">→ ${kacis(f.ad)}</span>`:""}</h2>${dug("kural",d,`Vade: ${k.ay===0?"aynı ay":k.ay+" ay sonra"}, ayın ${gunEk(k.gun)}${f&&f.kural?"":" (tahmin)"} ✏️`)}</div>
        <div class="tablo">${A.map(m=>{ const ac=acikAy.has(d+"|"+m.a), gec=gunFarki(m.vade)<0;
          return `<div class="fn-s"><div class="fn-ad"><b>${ayAd(m.a)}</b><small>${m.x.f.size} fatura${m.x.iade?` · ${kr(m.x.iade)} iade düşüldü`:""}${m.bitti?"":" · ay bitmedi"}</small></div>
            <div class="fn-t">${tarih(m.vade)}<small>vade</small></div><div class="fn-p"><b>${kr(m.x.top)}</b><small>${m.kayitli?"borçta kayıtlı: "+kr(m.kayitli):"borçta kayıt yok"}</small></div>
            <div class="fn-b">${gec?`<span class="hkucuk">vadesi geçti</span>`:m.fark>100?dug("rxborc",d+"|"+m.a,"＋ "+kr(m.fark)+" borca ekle","fn-yes"):m.fark<-100?`<span class="hkucuk">kayıt ${kr(-m.fark)} fazla</span>`:`<span class="hkucuk">✓ borçta</span>`}${dug("rxac",d+"|"+m.a,ac?"▴":"▾")}</div>
            ${ac?`<div class="fn-ic">${[...m.x.f].sort((a,b)=>a[0]<b[0]?1:-1).map(([n,t])=>{ const [g,no]=n.split("|"); return `<div><span>${tarih(g)} · ${kacis(no||"no yok")}</span><b>${kr(t)}</b></div>`; }).join("")}</div>`:""}</div>`; }).join("")}</div>`; }).join("") || bos("Son aylarda depo alışı bulunamadı."); }
    if(kolay && rx){ const eklenen=new Set(l.filter(x=>x.ettn).map(x=>x.ettn)), dep=new Set(Object.keys(rx).map(ilkKelime));
      const K=kolay.filter(k=>!k.kisisel && gunFarki(k.tarih)>=-60 && !dep.has(ilkKelime(k.ad)) && !eklenen.has(k.id) && uyar(k.ad)).sort((a,b)=>a.tarih<b.tarih?1:-1), son=kolay.reduce((a,k)=>k.tarih>a?k.tarih:a,"");
      h+=`<div class="fn-bas"><h2>Firma faturaları (Kolaysoft)</h2><span class="hkucuk">${son?"en son gelen: "+tarih(son):""}</span></div>`+(K.length?`<div class="tablo">${K.slice(0,60).map(k=>`<div class="fn-s"><div class="fn-ad"><b>${kacis(k.ad)}</b><small>${kacis(k.no)}</small></div><div class="fn-t">${tarih(k.tarih)}</div><div class="fn-p"><b>${kr(k.tutar)}</b></div><div class="fn-b">${dug("kolay",k.id,"＋ Borca ekle")}</div></div>`).join("")}</div>`:bos(kolay.length?"Son 60 günde eklenmemiş firma faturası yok.":"Kolaysoft'tan fatura gelmemiş.")); }
    return h; }
  function cOdenen(){ const P=var_("odeme").filter(p=>uyar(odemeAd(p)+" "+katAd(p.kat))).sort((a,b)=>a.tarih<b.tarih?1:a.tarih>b.tarih?-1:0), M=new Map(); for(const p of P){ const a=p.tarih.slice(0,7); M.set(a,[...(M.get(a)||[]),p]); }
    return [...M].map(([a,s])=>`<div class="fn-bas"><h2>${ayAd(a)}</h2><b>${kr(s.reduce((t,p)=>t+p.tutar,0))}</b></div><div class="tablo">${s.map(p=>`<div class="fn-s"><div class="fn-ad"><b>${kacis(odemeAd(p))}</b><small>${kacis([katAd(p.kat),p.not].filter(Boolean).join(" · "))}</small></div><div class="fn-t">${tarih(p.tarih)}<small>${YONTEM[p.yontem]||""}</small></div><div class="fn-p"><b>${kr(p.tutar)}</b></div><div class="fn-b">${dug("odemesil",p.id,"Geri al")}</div></div>`).join("")}</div>`).join("") || bos("Ödeme kaydı yok."); }
  const odemeAd = p => firmaAd(p.firma) || [...new Set((p.dagit||[]).map(d=>{ const b=bul(d.b); return b?borcAd(b):""; }).filter(Boolean))].join(", ") || p.not || "Ödeme";
  function cFirma(){ const A=acik(), yil=bugun().slice(0,4), o=hesap(); const F=var_("firma").filter(f=>uyar(f.ad)).map(f=>{ const bl=var_("borc").filter(b=>b.firma===f.id); return { f, ac:A.filter(x=>x.b.firma===f.id).reduce((t,x)=>t+x.kalan,0), od:bl.reduce((t,b)=>t+(o.get(b.id)||0),0) }; }).sort((a,b)=>b.ac-a.ac||b.od-a.od);
    return F.length?`<div class="tablo">${F.map(x=>`<div class="fn-s"><div class="fn-ad"><b>${kacis(x.f.ad)}</b><small>${kacis(katAd(x.f.kat))}</small></div><div class="fn-t">${kr(x.od)}<small>şimdiye kadar ödenen</small></div><div class="fn-p"><b>${kr(x.ac)}</b><small>açık borç</small></div><div class="fn-b">${dug("firmaode",x.f.id,"Borçları")}${dug("firma",x.f.id,"✏️")}</div></div>`).join("")}</div>`:bos("Firma yok."); }
  function cKart(){ const K=var_("kart").filter(k=>uyar(k.ad)); return `<div class="fn-kutular">${kutu("Toplam kart borcu",kr(K.reduce((t,k)=>t+k.borc,0)),K.length+" kart")}</div><p class="hkucuk">Kart borcu elle güncellenir; bankadan otomatik gelmez. Ödenecekler toplamına katılmaz.</p>`
    +(K.length?`<div class="tablo">${K.map(k=>`<div class="fn-s"><div class="fn-ad"><b>${kacis(k.ad)}</b><small>${k.limit?"limit "+kr(k.limit)+" · ":""}${k.kesim?"kesim ayın "+gunEk(k.kesim)+" · ":""}${gunFarki(k.guncel)<-30?`<span class="fn-amb">son güncelleme ${tarih(k.guncel)}</span>`:"güncelleme "+tarih(k.guncel)}</small></div><div class="fn-t">${k.son?tarih(k.son):"—"}<small>son ödeme</small></div><div class="fn-p"><b>${kr(k.borc)}</b></div><div class="fn-b">${dug("kart",k.id,"✏️ Güncelle")}</div></div>`).join("")}</div>`:"")+dug("kart","","＋ Kart ekle"); }
  function cSabit(){ const R=var_("tekrar").filter(r=>uyar(r.ad)); return `<div class="fn-kutular">${kutu("Her ay",kr(R.filter(r=>r.aktif).reduce((t,r)=>t+r.tutar,0)),R.filter(r=>r.aktif).length+" sabit gider")}</div><p class="hkucuk">Vadesine 30 gün kala Ödenecekler'e kendiliğinden yazılır.</p>`
    +(R.length?`<div class="tablo">${R.map(r=>`<div class="fn-s"><div class="fn-ad"><b>${kacis(r.ad)}</b><small>${kacis(katAd(r.kat))}</small></div><div class="fn-t">her ayın ${gunEk(r.gun)}<small>${r.aktif?"sıradaki "+tarih(r.sonraki):"durduruldu"}</small></div><div class="fn-p"><b>${kr(r.tutar)}</b></div><div class="fn-b">${dug("tekrar",r.id,"✏️")}</div></div>`).join("")}</div>`:"")+dug("tekrar","","＋ Sabit gider ekle"); }
  function cGelir(){ const I=var_("gelir").sort((a,b)=>a.tarih<b.tarih?1:-1), M={}; for(const i of I) M[i.tarih.slice(0,7)]=(M[i.tarih.slice(0,7)]||0)+i.tutar;
    const Od={}; for(const p of var_("odeme")) Od[p.tarih.slice(0,7)]=(Od[p.tarih.slice(0,7)]||0)+p.tutar;
    return `<div class="fn-bas"><h2>Aylık ciro (Rx'ten kendiliğinden)</h2></div>`+(gelirAy===null?`<div class="yukleniyor">Okunuyor…</div>`:gelirAy.length?`<div class="tablo">${gelirAy.slice().reverse().map(a=>{ const m=String(a.ay||a.gun).slice(0,7); return `<div class="fn-s"><div class="fn-ad"><b>${ayAd(m)}</b><small>alış ${tl(a.alis)}</small></div><div class="fn-t">${tl(a.kar)}<small>brüt kâr</small></div><div class="fn-p"><b>${tl(a.ciro)}</b><small>ciro</small></div><div class="fn-t">${Od[m]?kr(Od[m]):"—"}<small>o ay ödenen</small></div></div>`; }).join("")}</div>`:bos("Ciro bilgisi okunamadı."))
    +`<div class="fn-bas"><h2>Elle girilen gelirler</h2>${dug("gelir","","＋ Gelir ekle")}</div>`+(I.length?`<div class="tablo">${I.map((i,n)=>(n===0||I[n-1].tarih.slice(0,7)!==i.tarih.slice(0,7)?`<div class="fn-ayb">${ayAd(i.tarih.slice(0,7))} <b>${kr(M[i.tarih.slice(0,7)])}</b></div>`:"")+`<div class="fn-s"><div class="fn-ad"><b>${kacis(firmaAd(i.firma)||katAd(i.kat)||"Gelir")}</b><small>${kacis(i.not||"")}</small></div><div class="fn-t">${tarih(i.tarih)}</div><div class="fn-p"><b>${kr(i.tutar)}</b></div><div class="fn-b">${dug("gelir",i.id,"✏️")}</div></div>`).join("")}</div>`:bos("Kayıt yok.")); }
  function cGecmis(){ const S=l.filter(x=>x.sil).sort((a,b)=>a.sil<b.sil?1:-1), tur={ borc:"Borç", odeme:"Ödeme", firma:"Firma", kart:"Kart", tekrar:"Sabit gider", gelir:"Gelir" };
    let h=`<div class="fn-bas"><h2>Yedek</h2></div><div class="fn-d2">${dug("indir","","⬇ Yedek indir")}${dug("yukle","","📂 Eski programın yedeğini yükle")}</div><div class="fn-bas"><h2>Silinenler</h2></div>`
      +(S.length?`<div class="tablo">${S.slice(0,100).map(x=>`<div class="fn-s"><div class="fn-ad"><b>${kacis(x.t==="borc"?borcAd(x):x.t==="odeme"?odemeAd(x):x.ad||"")}</b><small>${tur[x.t]||x.t}</small></div><div class="fn-t">${tarih(x.sil)}<small>silindi</small></div><div class="fn-p"><b>${x.tutar!=null?kr(x.tutar):""}</b></div><div class="fn-b">${dug("gerigetir",x.id,"Geri getir")}</div></div>`).join("")}</div>`:bos("Silinen kayıt yok."));
    h+=`<div class="fn-bas"><h2>Eski programdaki işlemler</h2></div>`;
    if(arsiv===null) h+=`<div class="yukleniyor">Okunuyor…</div>`; else if(!arsiv) h+=bos("Eski yedek yüklenmemiş.");
    else { const L=(arsiv.ham.audit_logs||[]).filter(x=>uyar(x.summary)).sort((a,b)=>a.created_at<b.created_at?1:-1); h+=`<p class="hkucuk">Yedek tarihi ${tarihSaat(arsiv.yedek)} · ${L.length} işlem. Silinmiş kayıtlar ve bildirimler de arşivde saklı, "Yedek indir" ile hepsi iner.</p><div class="tablo">${L.map(x=>`<div class="fn-s fn-ince"><div class="fn-ad">${kacis(x.summary||"")}</div><div class="fn-t">${tarihSaat(x.created_at)}</div></div>`).join("")}</div>`; }
    return h; }
  const CIZ = { odenecek:cOdenecek, depo:cDepo, odenen:cOdenen, firma:cFirma, kart:cKart, sabit:cSabit, gelir:cGelir, gecmis:cGecmis };
  function govde(){ const e=document.getElementById("fnGovde"); if(!e) return; e.innerHTML=CIZ[sekme]();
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
    if(s==="depo" && !(rx && Date.now()-rxT<600000)) await rxOku();
    else if(s==="gelir" && gelirAy===null){ try{ let p=ANA && ANA.P; if(!p){ const r=await db.rpc("panel"); if(r.error) throw r.error; p=r.data; } gelirAy=(p && p.aylik)||[]; }catch(e){ gelirAy=[]; } }
    else if(s==="gecmis" && arsiv===null){ try{ const r=await ayarOku("finans_arsiv"); arsiv=r?JSON.parse(r.deger):false; }catch(e){ return; } }
    else return;
    if(yon===YON && sekme===s && !kilitli()) govde(); }

  /* ---------- pencere ---------- */
  function pencere(baslik, alanlar, ok, silFn){
    document.getElementById("fnPerde")?.remove(); const p=document.createElement("div"); p.className="perde"; p.id="fnPerde";
    p.innerHTML=`<form autocomplete="off"><h2>${baslik}</h2>${alanlar.map(a=>`<label class="alan"><span>${a.ad}</span>${a.sec?`<select name="${a.k}">${a.sec.map(([v,t])=>`<option value="${kacis(v)}" ${String(v)===String(a.v??"")?"selected":""}>${kacis(t)}</option>`).join("")}</select>`:`<input name="${a.k}" type="${a.tur||"text"}" ${a.para?'inputmode="decimal"':""} value="${kacis(a.v??"")}" ${a.liste?`list="fnL_${a.k}"`:""}>${a.liste?`<datalist id="fnL_${a.k}">${a.liste.map(x=>`<option value="${kacis(x)}">`).join("")}</datalist>`:""}`}</label>`).join("")}
      <div class="hata" role="alert"></div><button class="ana-dugme" type="submit">Kaydet</button><div class="yan"><button class="ikincil" type="button" data-kapat>Vazgeç</button>${silFn?'<button class="ikincil fn-kir" type="button" data-sil>Sil</button>':""}</div></form>`;
    document.body.appendChild(p); const f=p.querySelector("form"), hata=p.querySelector(".hata"), kapat=()=>p.remove();
    p.querySelector("[data-kapat]").onclick=kapat; if(silFn){ const s=p.querySelector("[data-sil]"); let e=false; s.onclick=()=>{ if(!e){ e=true; s.textContent="Emin misin? Sil"; return; } silFn(); kapat(); kaydet(); ciz(); }; }
    f.onsubmit=e=>{ e.preventDefault(); const v={}; for(const a of alanlar){ v[a.k]=f.elements[a.k].value.trim(); if(a.para){ const k=v[a.k]===""&&a.bos?0:kurus(v[a.k]); if(k===null||(!k&&!a.bos)){ hata.textContent=a.ad+" yazılmalı."; f.elements[a.k].focus(); return; } v[a.k]=k; } else if(a.sart && !v[a.k]){ hata.textContent=a.ad+" yazılmalı."; f.elements[a.k].focus(); return; } }
      const h=ok(v); if(typeof h==="string"){ hata.textContent=h; return; } kapat(); kaydet(); if(!document.getElementById("fnKok")) return; ciz(); };
    setTimeout(()=>{ const i=f.querySelector("input"); if(i){ i.focus(); i.select&&i.select(); } },30); }
  const katSec = yon => [["","—"],...var_("kat").filter(k=>k.yon===yon).map(k=>[k.id,k.ad])];
  function firmaBul(ad){ const n=araMetni(ad); if(!n) return null; let f=var_("firma").find(x=>araMetni(x.ad)===n); if(!f){ f={ id:yeniId(), t:"firma", ad:ad.trim(), tur:"firma", kat:null }; l.push(f); } return f; }
  const silici = x => x ? ()=>{ x.sil=new Date().toISOString(); } : null;
  function borcPen(b, on){ const y=b||on||{}, od=b?(hesap().get(b.id)||0):0; pencere(b?"Borcu düzenle":"Borç ekle",[{k:"firma",ad:"Firma",v:firmaAd(y.firma)||y.firmaAd||"",liste:var_("firma").map(f=>f.ad)},{k:"ad",ad:"Açıklama",v:y.ad||""},{k:"tutar",ad:"Tutar (₺)",para:1,v:y.tutar?yaz(y.tutar):""},{k:"vade",ad:"Vade",tur:"date",v:y.vade||bugun(),sart:1},{k:"kat",ad:"Tür",sec:katSec("gider"),v:y.kat||""}],v=>{
      if(!v.firma && !v.ad) return "Firma ya da açıklama yaz."; if(v.tutar<od) return "Bu borcun "+kr(od)+" kısmı ödenmiş, tutar bundan az olamaz.";
      const f=firmaBul(v.firma), x=b||{ id:yeniId(), t:"borc", giris:bugun() }; Object.assign(x,{ firma:f?f.id:null, ad:v.ad, tutar:v.tutar, vade:v.vade, kat:v.kat||(f&&f.kat)||null }); if(!b){ if(on&&on.ettn){ x.ettn=on.ettn; x.fatno=on.fatno; } l.push(x); } }, b && !od ? silici(b) : null); }
  function ode(b,k,tarihi,yontem,not){ const p={ id:yeniId(), t:"odeme", tarih:tarihi||bugun(), tutar:k, yontem:yontem||"havale", firma:b.firma||null, kat:b.kat||null, not:not||null, dagit:[{ b:b.id, k }] }; l.push(p); sonIslem={ id:p.id, ad:borcAd(b), k }; }
  const kalan = b => b.tutar-(hesap().get(b.id)||0);
  const IS = {
    sekme(id){ sekme=id; sonIslem=null; govde(); sekmeVeri(); },
    ode(id){ const b=bul(id), k=b?kalan(b):0; if(k<=0) return ciz(); ode(b,k); kaydet(); govde(); },
    kismi(id){ const b=bul(id); if(!b) return; const k=kalan(b); pencere(kacis(borcAd(b))+" ödemesi",[{k:"tutar",ad:"Ödenen (₺)",para:1,v:yaz(k)},{k:"tarih",ad:"Tarih",tur:"date",v:bugun(),sart:1},{k:"yontem",ad:"Nasıl",sec:Object.entries(YONTEM),v:"havale"},{k:"not",ad:"Not"}],v=>{ const g=kalan(b); if(v.tutar>g) return "Kalan borç "+kr(g)+". Bundan fazla yazılamaz."; ode(b,v.tutar,v.tarih,v.yontem,v.not); }); },
    odemesil(id){ const p=bul(id); if(p) p.sil=new Date().toISOString(); if(sonIslem&&sonIslem.id===id) sonIslem=null; kaydet(); govde(); },
    borc(id){ borcPen(id?bul(id):null); },
    firma(id){ const f=bul(id); pencere("Firma",[{k:"ad",ad:"Ad",v:f.ad,sart:1},{k:"kat",ad:"Tür",sec:katSec("gider"),v:f.kat||""}],v=>{ f.ad=v.ad; f.kat=v.kat||null; }, l.some(x=>!x.sil && x.firma===id)?null:silici(f)); },
    firmaode(id){ ara=firmaAd(id); sekme="odenecek"; ciz(); },
    kart(id){ const k=id?bul(id):null, y=k||{}; pencere(k?"Kartı güncelle":"Kart ekle",[{k:"ad",ad:"Kart adı",v:y.ad,sart:1},{k:"borc",ad:"Güncel borç (₺)",para:1,bos:1,v:yaz(y.borc)},{k:"limit",ad:"Limit (₺)",para:1,bos:1,v:yaz(y.limit)},{k:"kesim",ad:"Hesap kesim günü",tur:"number",v:y.kesim},{k:"son",ad:"Son ödeme tarihi",tur:"date",v:y.son}],v=>{ const x=k||{ id:yeniId(), t:"kart" }; Object.assign(x,{ ad:v.ad, borc:v.borc, limit:v.limit, kesim:+v.kesim||null, son:v.son||null, guncel:bugun() }); if(!k) l.push(x); }, silici(k)); },
    tekrar(id){ const r=id?bul(id):null, y=r||{}; pencere(r?"Sabit gideri düzenle":"Sabit gider ekle",[{k:"ad",ad:"Ad (kira, maaş…)",v:y.ad,sart:1},{k:"tutar",ad:"Aylık tutar (₺)",para:1,v:y.tutar?yaz(y.tutar):""},{k:"sonraki",ad:"Sıradaki vade",tur:"date",v:y.sonraki||bugun(),sart:1},{k:"kat",ad:"Tür",sec:katSec("gider"),v:y.kat||""},{k:"aktif",ad:"Durum",sec:[["1","Devam ediyor"],["","Durduruldu"]],v:r?(y.aktif?"1":""):"1"}],v=>{ const x=r||{ id:yeniId(), t:"tekrar", once:30 }; Object.assign(x,{ ad:v.ad, tutar:v.tutar, gun:x.sonraki===v.sonraki&&x.gun?x.gun:+v.sonraki.slice(8,10), sonraki:v.sonraki, kat:v.kat||null, aktif:!!v.aktif }); if(!r) l.push(x); tekrarUret(); }, silici(r)); },
    gelir(id){ const i=id?bul(id):null, y=i||{}; pencere(i?"Geliri düzenle":"Gelir ekle",[{k:"tutar",ad:"Tutar (₺)",para:1,v:y.tutar?yaz(y.tutar):""},{k:"tarih",ad:"Tarih",tur:"date",v:y.tarih||bugun(),sart:1},{k:"kat",ad:"Tür",sec:katSec("gelir"),v:y.kat||""},{k:"not",ad:"Not",v:y.not}],v=>{ const x=i||{ id:yeniId(), t:"gelir" }; Object.assign(x,{ tutar:v.tutar, tarih:v.tarih, kat:v.kat||null, not:v.not||null }); if(!i) l.push(x); }, silici(i)); },
    kural(d){ const f=depoFirma(d), k=(f&&f.kural)||KURAL; pencere(kacis(d)+" vadesi",[{k:"ay",ad:"Fatura ayından kaç ay sonra",sec:[0,1,2,3,4,5,6].map(n=>[n,n?n+" ay sonra":"aynı ay"]),v:k.ay},{k:"gun",ad:"Ayın kaçı",tur:"number",v:k.gun}],v=>{ const g=+v.gun; if(!(g>=1&&g<=31)) return "Gün 1 ile 31 arasında olmalı."; const x=f||rxFirma(d); x.rx=d; x.kural={ ay:+v.ay, gun:g }; }); },
    rxborc(id){ const i=id.lastIndexOf("|"), d=id.slice(0,i), a=id.slice(i+1), m=depoAylar(d).find(x=>x.a===a); if(!m || m.fark<=0) return govde(); const f=m.f||rxFirma(d); f.rx=f.rx||d; const v=var_("borc").find(b=>b.rxAy===a && b.firma===f.id && b.vade===m.vade && !hesap().get(b.id));
      if(v) v.tutar+=m.fark; else l.push({ id:yeniId(), t:"borc", firma:f.id, kat:f.kat||(var_("kat").find(k=>/depo/i.test(k.ad))||{}).id||null, ad:ayAd(a)+" faturaları (Rx)", vade:m.vade, tutar:m.fark, rxAy:a, giris:bugun() }); kaydet(); govde(); },
    rxac(id){ acikAy.has(id)?acikAy.delete(id):acikAy.add(id); govde(); }, rx(){ rx=null; govde(); sekmeVeri(); },
    kolay(id){ const k=(kolay||[]).find(x=>x.id===id); if(k) borcPen(null,{ firmaAd:k.ad, tutar:k.tutar, ettn:k.id, fatno:k.no, vade:bugun() }); },
    gerigetir(id){ const x=bul(id); if(!x) return; if(x.t==="odeme"){ const o=hesap(); if((x.dagit||[]).some(d=>{ const b=bul(d.b); return !b || b.sil || (o.get(d.b)||0)+d.k>b.tutar; })) return alert("Bu ödeme geri getirilemiyor: borç silinmiş ya da başka ödemeyle kapanmış."); } delete x.sil; kaydet(); govde(); },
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
  function tikla(e){ const b=e.target.closest("[data-fn]"); if(b && IS[b.dataset.fn]) IS[b.dataset.fn](b.dataset.id); }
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
@media(max-width:760px){.fn-s{grid-template-columns:minmax(0,1fr) auto;gap:6px 12px}.fn-s .fn-t{grid-column:1;grid-row:2;font-size:14px}.fn-s .fn-t small{display:inline;margin-left:6px}.fn-s .fn-p{grid-column:2;grid-row:1}.fn-s .fn-b{grid-column:1/-1}.fn-ince{display:block}}`; document.head.appendChild(s); }

  async function sayfa(){
    stil(); hazirla(); document.getElementById("fnPerde")?.remove(); document.getElementById("finansDugme")?.classList.add("aktif"); const ic=document.getElementById("icerik"), yon=YON;
    if(kilitli()){ unut(); ic.innerHTML=`<div class="kart" style="max-width:440px;margin:30px auto;text-align:center"><h1 style="font-size:22px;margin:0 0 8px">💰 Finans</h1><p>Bu bölüm <b>Tutarlar</b> şifresiyle açılır.</p><button class="ana-dugme" type="button" id="fnAc">🔓 Şifreyle aç</button></div>`; document.getElementById("fnAc").onclick=()=>perdeAc("ac"); return; }
    if(yuklu) ciz(); else yukleniyor();
    try{ const an=ortakAn(), once=JSON.stringify(l), r=await ayarOku("finans"); if(kilitli()) return; await ortakTazele(O, r, an); if(kilitli()){ unut(); return; } const ilk=!yuklu; yuklu=true;
      if(tekrarUret()) kaydet(); if(yon!==YON) return; if(ilk) ciz(); else if(JSON.stringify(l)!==once && !document.getElementById("fnPerde")){ const s=document.activeElement, a=s && s.id==="fnAra"; if(a) govde(); else ciz(); }
    }catch(e){ if(yon===YON && !yuklu) hataGoster(e); }
  }
  return { sayfa, unut, _:{ cevir, yukle, kurus, liste:()=>l, acik, tekrarUret } };
})();
