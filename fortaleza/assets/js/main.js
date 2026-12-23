/* LP Fortaleza • Registro do contato no servidor e encaminhamento para o WhatsApp. */
(function () {
  'use strict';
  const cfg = JSON.parse(document.getElementById('unidade').textContent);
  const id = key => document.getElementById(key);
  const form = id('lead'), cel = id('f-cel'), msg = id('f-msg');
  const layer = window.dataLayer = window.dataLayer || [];
  const storageKey = 'amo_lp_medicao_v2_' + cfg.slug;
  const consent = id('consent');
  let enabled = false;
  const canMeasure = location.protocol === 'https:' &&
    location.origin === new URL(cfg.url).origin && location.pathname.replace(/\/index\.html$/,'/').replace(/\/?$/, '/') === new URL(cfg.url).pathname;
  function consentMode() { layer.push(arguments); }
  function event(name, pos) {
    if (enabled) layer.push({event:name, unidade:cfg.slug, local:pos, amo_lp_model:'v10'});
  }
  function remember(value) {
    try { localStorage.setItem(storageKey, value); } catch (_) {}
  }
  function enable() {
    consent.hidden = true;
    if (enabled || !canMeasure) return;
    enabled = true;
    consentMode('consent','update',{analytics_storage:'granted'});
    layer.push({unidade:cfg.slug, amo_lp_model:'v10'});
    if (/^GTM-[A-Z0-9]+$/.test(cfg.gtm)) {
    layer.push({'gtm.start':Date.now(), event:'gtm.js'});
    const tag = document.createElement('script');
    tag.async = true;
    tag.src = 'https://www.googletagmanager.com/gtm.js?id=' + encodeURIComponent(cfg.gtm);
    document.head.appendChild(tag);
    }
    event('lp_view','pagina');
  }
  if (canMeasure) {
    let saved;
    try { saved = localStorage.getItem(storageKey); } catch (_) {}
    consentMode('consent','default',{analytics_storage:'denied', ad_storage:'denied', ad_user_data:'denied', ad_personalization:'denied'});
    if (saved === 'granted') enable();
    else if (saved !== 'denied') consent.hidden = false;
    id('preferencias').hidden = false;
    id('cookies').onclick = function (e) { e.preventDefault(); consent.hidden = false; id('c-ok').focus(); };
    id('c-ok').onclick = function () { remember('granted'); enable(); };
    id('c-no').onclick = function () {
      remember('denied'); consent.hidden = true;
      if (!enabled) return;
      enabled = false;
      consentMode('consent','update',{analytics_storage:'denied', ad_storage:'denied', ad_user_data:'denied', ad_personalization:'denied'});
      location.reload();
    };
  }
  document.querySelectorAll('[data-wa]').forEach(a => { if (a.id !== 'f-direct') a.addEventListener('click',() => event('amo_whatsapp_click',a.dataset.wa)); });
  document.querySelectorAll('[data-track]').forEach(a => a.addEventListener('click',() => event(a.dataset.track, a.dataset.local || 'contato')));
  // Vídeo e mapa são incorporados diretamente no HTML (v4).
  cel.addEventListener('input', function () {
    let d = cel.value.replace(/\D/g,'');
    if (d.length > 11 && d.startsWith('55')) d = d.slice(2);
    d = d.slice(0,11);
    const cut = d.length === 11 ? 7 : 6;
    cel.value = d.length > 2 ? '(' + d.slice(0,2) + ') ' + d.slice(2,cut) + (d.length > cut ? '-' + d.slice(cut) : '') : d;
  });
  const person = id('f-nome'), policy = id('f-lgpd');
  const submit = form.querySelector('button[type=submit]'), fallback = id('f-direct');
  const unitSel = id('f-unidade');
  const chosen = () => (cfg.unidades && unitSel && cfg.unidades[unitSel.value]) || {wa:cfg.wa, mensagem:cfg.mensagem, rotulo:''};
  const conversation = ref => 'https://wa.me/' + chosen().wa + '?text=' +
    encodeURIComponent('Olá! ' + chosen().mensagem + (ref ? ' Referência ' + ref + '.' : ''));
  const floating = id('wa-flutuante');
  const syncWa = () => { fallback.href = conversation(''); if (floating) floating.href = conversation(''); };
  syncWa();
  if (unitSel) unitSel.addEventListener('change', () => { syncWa(); confirmedRef=null; confirmedSlug=null; });
  let started = false, complete = false, busy = false, attempt = null;
  let confirmedRef = null, confirmedSlug = null;
  const currentSlug = () => cfg.slug + (unitSel ? '-' + unitSel.value : '');
  function markRedirect(ref, slug) {
    if (!enabled || !ref) return;
    fetch('/api/leads-central', {
      method:'POST', mode:'same-origin', credentials:'omit', referrerPolicy:'no-referrer',
      keepalive:true, headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action:'whatsapp_click',ref,slug})
    }).catch(()=>{});
  }
  fallback.addEventListener('click', () => {
    event('amo_whatsapp_click', confirmedRef ? 'formulario' : 'direto');
    if (confirmedRef) markRedirect(confirmedRef, confirmedSlug);
  });

  const info = () => ({
    name:person.value.trim().replace(/\s+/g,' ').normalize('NFC'),
    phone:cel.value.replace(/\D/g,'')
  });
  const validName = v => /^\p{L}[\p{L}\p{M} .’'\u002d]{1,89}$/u.test(v);
  const validPhone = v => /^[1-9]\d{9,10}$/.test(v);
  function progress() {
    if (!enabled) return;
    const {name,phone} = info();
    if (!started && (name || phone)) {event('amo_form_start','formulario'); started=true;}
    if (!complete && validName(name) && validPhone(phone) && policy.checked) {
      event('amo_form_complete','formulario');
      complete=true;
    }
  }
  [person,cel,policy].forEach(el => el.addEventListener('input',progress));
  policy.addEventListener('change',progress);
  function tracking() {
    if (!enabled) return {};
    const params = new URLSearchParams(location.search);
    const result = {};
    for(const key of ['utm_source','utm_medium','utm_campaign','utm_content']) {
      const value = params.get(key) || '';
      if (/^[\p{L}\p{N}_][\p{L}\p{M}\p{N} _.,:/|()[\]{}-]{0,99}$/u.test(value) && !/\d{10,}/.test(value)) result[key]=value;
    }
    return result;
  }
  function setBusy(value) {
    busy=value;
    submit.disabled=value;
    person.readOnly=cel.readOnly=policy.disabled=value; if (unitSel) unitSel.disabled=value;
    form.setAttribute('aria-busy',String(value));
  }
  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    if (busy || form.elements.site.value) return;
    const {name,phone} = info();
    const fail = (text, field) => {msg.textContent=text; msg.className='msg err'; field.focus();};
    if (!validName(name)) return fail('Informe seu nome usando letras.',person);
    if (!validPhone(phone)) return fail('Confira o número com DDD.',cel);
    if (!policy.checked) return fail('Leia e aceite a política para continuar.',policy);
    fallback.hidden=true;
    progress();
    confirmedRef=null; confirmedSlug=null;
    if (!canMeasure) {
      msg.className='msg';
      msg.textContent='Prévia sem envio. Use o link abaixo para abrir o WhatsApp.';
      fallback.hidden=false;
      return;
    }
    setBusy(true);
    msg.className='msg';
    msg.textContent='Registrando seu contato…';
    let timeout;
    try {
      if (!attempt || attempt.name!==name || attempt.phone!==phone || attempt.slug!==currentSlug()) {
        attempt={id:crypto.randomUUID(),slug:currentSlug(),name,phone};
      }
      const controller=new AbortController();
      timeout=setTimeout(()=>controller.abort(),12000);
      const response=await fetch('/api/leads-central',{
        method:'POST', mode:'same-origin', credentials:'omit', referrerPolicy:'no-referrer',
        cache:'no-store', redirect:'error', signal:controller.signal,
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...attempt,policy:true,site:'',slug:cfg.slug + (unitSel ? '-' + unitSel.value : ''),measure:enabled,utm:tracking()})
      });
      if (!response.ok) throw new Error();
      const answer=await response.json();
      if (answer?.ok!==true || !/^AMO-[0-9A-F]{16}$/.test(answer.ref)) throw new Error();
      if (!attempt.confirmed) event('amo_lead_saved','formulario');
      attempt.confirmed=true;
      msg.textContent='Contato salvo. Envie a mensagem no WhatsApp para concluir.';
      fallback.href=conversation(answer.ref);
      fallback.hidden=false;
      confirmedRef=answer.ref; confirmedSlug=currentSlug();
      event('amo_whatsapp_click','formulario');
      markRedirect(confirmedRef,confirmedSlug);
      location.assign(fallback.href);
    } catch (_) {
      msg.className='msg err';
      msg.textContent='Não conseguimos confirmar o registro. Tente de novo ou abra o WhatsApp abaixo.';
      fallback.href=conversation('');
      fallback.hidden=false;
    } finally {
      clearTimeout(timeout);
      setBusy(false);
    }
  });
  submit.disabled=false;
})();

/* v5.2 · Ampliação das fotos das salas (lightbox acessível) */
(function () {
  var box = document.getElementById('lightbox');
  if (!box) return;
  var img = document.getElementById('lb-img');
  var legenda = document.getElementById('lb-legenda');
  var fechar = document.getElementById('lb-fechar');
  var ultimoFoco = null;
  document.querySelectorAll('.foto-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      ultimoFoco = btn;
      img.src = btn.dataset.foto;
      img.alt = btn.querySelector('img').alt;
      legenda.textContent = btn.dataset.legenda;
      box.hidden = false;
      document.body.style.overflow = 'hidden';
      fechar.focus();
    });
  });
  function fecharBox() {
    box.hidden = true;
    img.removeAttribute('src');
    document.body.style.overflow = '';
    if (ultimoFoco) ultimoFoco.focus();
  }
  fechar.addEventListener('click', fecharBox);
  box.addEventListener('click', function (e) { if (e.target === box) fecharBox(); });
  if (document.addEventListener) document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !box.hidden) fecharBox();
  });
})();


// Teddy da hero: inclinação suave seguindo o mouse
(function () {
  var img = document.querySelector ? document.querySelector('.hero-teddy') : null;
  if (!img || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  img.addEventListener('pointermove', function (e) {
    var r = img.getBoundingClientRect();
    var x = (e.clientX - r.left) / r.width - 0.5;
    var y = (e.clientY - r.top) / r.height - 0.5;
    img.style.transform = 'perspective(800px) translateY(-24px) scale(1.1)' +
      ' rotateY(' + (x * 17).toFixed(2) + 'deg) rotateX(' + (-y * 13).toFixed(2) + 'deg)';
  });
  img.addEventListener('pointerleave', function () { img.style.transform = ''; });
})();


// Vídeo institucional: toca na própria página ao clicar na capa
(function () {
  var play = document.getElementById ? document.getElementById('ytPlay') : null;
  if (!play) return;
  play.addEventListener('click', function () {
    var box = document.getElementById('yt');
    var frame = document.createElement('iframe');
    frame.src = 'https://www.youtube.com/embed/TFzakE-ENZo?autoplay=1&rel=0&playsinline=1&hl=pt-BR';
    frame.title = 'Vídeo institucional da Amo Vacinas';
    frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    box.replaceChildren(frame);
  });
})();

// Mapas: se o Google Maps não carregar, mostra reserva com endereço e recarga
(function () {
  if (!document.querySelectorAll) return;
  document.querySelectorAll('iframe[id^="mapa-"]').forEach(function (frame) {
    var reserva = document.getElementById('mapaReserva-' + frame.id.slice(5));
    if (!reserva) return;
    var carregou = false;
    frame.addEventListener('load', function () { carregou = true; reserva.hidden = true; });
    setTimeout(function () { if (!carregou) reserva.hidden = false; }, 7000);
    var btn = reserva.querySelector('[data-mapa-recarregar]');
    if (btn) btn.addEventListener('click', function () {
      reserva.hidden = true; carregou = false;
      frame.src = frame.src;
      setTimeout(function () { if (!carregou) reserva.hidden = false; }, 7000);
    });
  });
})();
