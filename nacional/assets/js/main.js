/* LP Nacional (franquias/FPP) • Registro do contato no servidor e encaminhamento para o WhatsApp. */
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
  const person = id('f-nome'), policy = id('f-lgpd'), city = id('f-cidade');
  const submit = form.querySelector('button[type=submit]'), fallback = id('f-direct');
  const base = 'https://wa.me/' + cfg.wa + '?text=';
  const conversation = ref => base + encodeURIComponent('Olá! ' + cfg.mensagem + (city && city.value.trim() ? ' Cidade/unidade de interesse: ' + city.value.trim().replace(/\s+/g,' ') + '.' : '') + (ref ? ' Referência ' + ref + '.' : ''));
  fallback.href = conversation('');
  let started = false, complete = false, busy = false, attempt = null;
  let confirmedRef = null, confirmedSlug = null;
  const currentSlug = () => cfg.slug;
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
    phone:cel.value.replace(/\D/g,''),
    city:city ? city.value.trim().replace(/\s+/g,' ').normalize('NFC') : ''
  });
  const validName = v => /^\p{L}[\p{L}\p{M} .’'\u002d]{1,89}$/u.test(v);
  const validPhone = v => /^[1-9]\d{9,10}$/.test(v);
  const validCity = v => /^\p{L}[\p{L}\p{M} .’'\u002d]{1,59}$/u.test(v);
  function progress() {
    if (!enabled) return;
    const {name,phone,city:cidade} = info();
    if (!started && (name || phone)) {event('amo_form_start','formulario'); started=true;}
    if (!complete && validName(name) && validPhone(phone) && validCity(cidade) && policy.checked) {
      event('amo_form_complete','formulario');
      complete=true;
    }
  }
  [person,cel,city,policy].forEach(el => el.addEventListener('input',progress));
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
    person.readOnly=cel.readOnly=city.readOnly=policy.disabled=value;
    form.setAttribute('aria-busy',String(value));
  }
  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    if (busy || form.elements.site.value) return;
    const {name,phone,city:cidade} = info();
    const fail = (text, field) => {msg.textContent=text; msg.className='msg err'; field.focus();};
    if (!validName(name)) return fail('Informe seu nome usando letras.',person);
    if (!validPhone(phone)) return fail('Confira o número com DDD.',cel);
    if (!validCity(cidade)) return fail('Informe sua cidade ou unidade de interesse.',city);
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
      if (!attempt || attempt.name!==name || attempt.phone!==phone || attempt.slug!==currentSlug() || attempt.city!==cidade) {
        attempt={id:crypto.randomUUID(),slug:currentSlug(),name,phone,city:cidade};
      }
      const controller=new AbortController();
      timeout=setTimeout(()=>controller.abort(),12000);
      const response=await fetch('/api/leads-central',{
        method:'POST', mode:'same-origin', credentials:'omit', referrerPolicy:'no-referrer',
        cache:'no-store', redirect:'error', signal:controller.signal,
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...attempt,policy:true,site:'',slug:cfg.slug,measure:enabled,utm:tracking()})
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



// Unidades da rede: prévia de endereço + busca da mais próxima por CEP/endereço
(function () {
  var UNIDADES_AMO = [{"nome": "Barueri — Shopping Tamboré", "endereco": "Av. Piracema, 669, Tamboré, Barueri/SP", "cep": "06460-030", "lat": -23.504341, "lng": -46.834367}, {"nome": "Brasília — Asa Sul", "endereco": "CLS 204, Bloco B, Loja 36, Asa Sul, Brasília/DF", "cep": "70234-520", "lat": -15.810022, "lng": -47.889558}, {"nome": "Campinas — Flamboyant", "endereco": "Av. José Bonifácio, 708, Jardim Flamboyant, Campinas/SP", "cep": "13091-140", "lat": -22.884989, "lng": -47.031873}, {"nome": "Eusébio — Shopping Eusébio", "endereco": "Av. Eusébio de Queiroz, 1890, loja 32, Tamatanduba, Eusébio/CE", "cep": "61760-000", "lat": -3.871801, "lng": -38.466047}, {"nome": "Fortaleza — Meireles", "endereco": "R. Canuto de Aguiar, 1197, Meireles, Fortaleza/CE", "cep": "60160-120", "lat": -3.731673, "lng": -38.491935}, {"nome": "Fortaleza — Shopping Iguatemi", "endereco": "Av. Washington Soares, 85, Piso L1, loja 645, Fortaleza/CE", "cep": "60811-900", "lat": -3.75718, "lng": -38.488702}, {"nome": "Goiânia — Setor Oeste", "endereco": "R. João de Abreu, 19, Setor Oeste, Goiânia/GO", "cep": "74120-110", "lat": -16.6891, "lng": -49.264507}, {"nome": "Governador Valadares — Centro", "endereco": "R. Dom Pedro II, 780, Loja 02, Centro, Governador Valadares/MG", "cep": "35010-090", "lat": -18.85108, "lng": -41.945534}, {"nome": "Guarujá — Pitangueiras", "endereco": "Av. Artur Costa Filho, 184, Pitangueiras, Guarujá/SP", "cep": "11410-080", "lat": -23.991532, "lng": -46.254763}, {"nome": "Porto Velho — Embratel", "endereco": "R. José Camacho, 3216, Embratel, Porto Velho/RO", "cep": "76820-886", "lat": -8.747961, "lng": -63.886453}, {"nome": "Salvador — Salvador Shopping", "endereco": "Av. Tancredo Neves, 3133, Piso G2, Caminho das Árvores, Salvador/BA", "cep": "41820-021", "lat": -12.978532, "lng": -38.455086}, {"nome": "São Luís — Calhau", "endereco": "Av. dos Holandeses, 1, Galeria Dhelim, Loja 4, Calhau, São Luís/MA", "cep": "65071-380", "lat": -2.493605, "lng": -44.268749}, {"nome": "São Paulo — Shopping Eldorado", "endereco": "Av. Rebouças, 3970, Loja 1016, Subsolo 1, Pinheiros, São Paulo/SP", "cep": "05402-999", "lat": -23.571591, "lng": -46.696228}, {"nome": "São Paulo — Tatuapé", "endereco": "R. Itapura, 1095, Vila Gomes Cardim, São Paulo/SP", "cep": "03310-000", "lat": -23.548282, "lng": -46.565581}, {"nome": "São Paulo — Vila Mariana", "endereco": "R. Dr. Amâncio de Carvalho, 182, Loja 6, Vila Mariana, São Paulo/SP", "cep": "04012-080", "lat": -23.583441, "lng": -46.648513}, {"nome": "Teresina — Jóquei (Teresina Shopping)", "endereco": "Av. Raul Lopes, 1000, Loja 453, Teresina Shopping, Noivos, Teresina/PI", "cep": "64046-902", "lat": -5.084735, "lng": -42.789538}, {"nome": "Teresina — Shopping Rio Poty", "endereco": "Av. Marechal Castelo Branco, 911, Piso L3, Porenquanto, Teresina/PI", "cep": "64000-810", "lat": -5.076759, "lng": -42.802213}, {"nome": "Recife — Boa Viagem", "endereco": "Av. Eng. Domingos Ferreira, 2842, Loja 03, Boa Viagem, Recife/PE", "cep": "51020-030", "lat": -8.114359, "lng": -34.894918}, {"nome": "Natal — Lagoa Nova", "endereco": "R. São José, 1734, Loja 2, Lagoa Nova, Natal/RN", "cep": "59063-150", "lat": -5.819341, "lng": -35.214972}, {"nome": "Rio Verde — Centro", "endereco": "Av. Eurico Veloso do Carmo, 941, Setor Central, Rio Verde/GO", "cep": "75901-253", "lat": -17.799461, "lng": -50.927584}, {"nome": "Rondonópolis — Centro", "endereco": "Av. Presidente Kennedy, 2256, Centro, Rondonópolis/MT", "cep": "78700-300", "lat": -16.464496, "lng": -54.634289}, {"nome": "Primavera do Leste", "endereco": "Av. Porto Alegre, 988, Primavera I, Primavera do Leste/MT", "cep": "78850-000", "lat": -15.553766, "lng": -54.297819}, {"nome": "São Paulo — Alto da Mooca", "endereco": "R. da Mooca, 2834, Lojas 6 e 7, Mooca, São Paulo/SP", "cep": "03165-000", "lat": -23.555854, "lng": -46.597506}, {"nome": "São Paulo — Alto de Santana", "endereco": "R. Augusto Tolle, 464, Santana, São Paulo/SP", "cep": "02405-000", "lat": -23.489278, "lng": -46.632237}, {"nome": "São Paulo — Panamby", "endereco": "R. Antônio da Costa Barbosa, 144, Vila Andrade, São Paulo/SP", "cep": "05717-220", "lat": -23.632008, "lng": -46.728534}, {"nome": "São Paulo — Perdizes", "endereco": "Av. Prof. Alfonso Bovero, 1388, Perdizes, São Paulo/SP", "cep": "05019-010", "lat": -23.535381, "lng": -46.68766}, {"nome": "São Paulo — Vila Mascote", "endereco": "Av. Mascote, 839, Vila Mascote, São Paulo/SP", "cep": "04363-001", "lat": -23.647733, "lng": -46.669844}, {"nome": "Campinas — Cambuí", "endereco": "R. Cel. Francisco Andrade Coutinho, 32, Cambuí, Campinas/SP", "cep": "13025-190", "lat": -22.903988, "lng": -47.049519}, {"nome": "Santos — Ponta da Praia", "endereco": "Av. Rei Alberto I, 305, Ponta da Praia, Santos/SP", "cep": "11030-381", "lat": -23.988412, "lng": -46.298989}, {"nome": "Belo Horizonte — Anchieta", "endereco": "Av. dos Bandeirantes, 1678, Loja 01, Anchieta, Belo Horizonte/MG", "cep": "30315-032", "lat": -19.94997, "lng": -43.92156}, {"nome": "Itajaí", "endereco": "R. Brusque, 598, Sala 05, Centro, Itajaí/SC", "cep": "88303-001", "lat": -26.912487, "lng": -48.666798}];
  // Unidades "em breve": coordenadas do centro da cidade só para detectar
  // proximidade na busca (nunca exibidas como endereço da unidade).
  var EMBREVE_AMO = [
    {"nome": "Maceió - AL", "rotulo": "Maceió/AL", "termos": ["maceio"], "lat": -9.6658, "lng": -35.7353},
    {"nome": "Anápolis - GO", "rotulo": "Anápolis/GO", "termos": ["anapolis"], "lat": -16.3281, "lng": -48.9534},
    {"nome": "Rio de Janeiro Barra - RJ", "rotulo": "Rio de Janeiro Barra/RJ", "termos": ["rio de janeiro", "barra da tijuca"], "lat": -23.0004, "lng": -43.3659},
    {"nome": "Macaé - RJ", "rotulo": "Macaé/RJ", "termos": ["macae"], "lat": -22.3708, "lng": -41.7869},
    {"nome": "Campo Grande - MS", "rotulo": "Campo Grande/MS", "termos": ["campo grande"], "lat": -20.4697, "lng": -54.6201},
    {"nome": "Manaus - AM", "rotulo": "Manaus/AM", "termos": ["manaus"], "lat": -3.1190, "lng": -60.0217}
  ];
  function normBusca(s) { return (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  // Detecta se o local pesquisado fica numa cidade com unidade em breve:
  // nome da cidade no resultado da geocodificação OU até 50 km do centro dela.
  function detectarEmBreve(lat, lng, textoLocal) {
    var texto = normBusca(textoLocal);
    var achados = EMBREVE_AMO.map(function (b) {
      var porNome = b.termos.some(function (t) { return texto.indexOf(t) !== -1; });
      return { b: b, porNome: porNome, d: haversine(lat, lng, b.lat, b.lng) };
    }).filter(function (x) { return x.porNome || x.d <= 50; });
    if (!achados.length) return null;
    achados.sort(function (a, b) {
      if (a.porNome !== b.porNome) return a.porNome ? -1 : 1;
      return a.d - b.d;
    });
    return achados[0].b;
  }
  var grade = document.getElementById ? document.getElementById('unidades-grade') : null;
  if (!grade || !grade.querySelectorAll) return;
  var cidade = document.getElementById('f-cidade');
  function rota(u) { return 'https://www.google.com/maps/dir/?api=1&destination=' + u.lat + ',' + u.lng; }
  function selecionar(u, card) {
    grade.querySelectorAll('.unidade-card').forEach(function (c) {
      c.classList.toggle('selecionada', c === card);
      var b = c.querySelector('.unidade-btn');
      if (b) b.setAttribute('aria-pressed', c === card ? 'true' : 'false');
    });
    if (cidade) { cidade.value = (typeof u === 'string' ? u : u.nome); cidade.dispatchEvent(new Event('input', {bubbles:true})); }
  }
  grade.querySelectorAll('.unidade-card').forEach(function (card) {
    card.querySelector('.unidade-btn').addEventListener('click', function () {
      selecionar(card.getAttribute('data-nome'), card);
    });
  });
  function haversine(lat1, lng1, lat2, lng2) {
    var R = 6371, dLat = (lat2-lat1)*Math.PI/180, dLng = (lng2-lng1)*Math.PI/180;
    var a = Math.sin(dLat/2)*Math.sin(dLat/2) + Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLng/2)*Math.sin(dLng/2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  }
  var form = document.getElementById('buscaAmo');
  var input = document.getElementById('busca-endereco');
  var status = document.getElementById('busca-status');
  var resultados = document.getElementById('busca-resultados');
  if (!form) return;
  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var q = (input.value || '').trim();
    if (!q) { status.textContent = 'Digite seu CEP ou endereço para encontrarmos a Amo mais próxima.'; input.focus(); return; }
    status.textContent = 'Procurando a Amo mais perto de você…';
    resultados.innerHTML = '';
    fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&addressdetails=1&q=' + encodeURIComponent(q))
      .then(function (r) { if (!r.ok) throw new Error('rede'); return r.json(); })
      .then(function (dados) {
        if (!dados || !dados.length) {
          status.textContent = 'Não encontramos esse endereço. Confira o CEP ou tente com cidade e estado — ou escolha uma unidade na lista abaixo.';
          return;
        }
        var lat = parseFloat(dados[0].lat), lng = parseFloat(dados[0].lon);
        var proximas = UNIDADES_AMO.map(function (u) {
          return {u:u, d:haversine(lat, lng, u.lat, u.lng)};
        }).sort(function (a,b) { return a.d-b.d; }).slice(0,3);
        var end = dados[0].address || {};
        var textoLocal = [dados[0].display_name, end.city, end.town, end.municipality, end.suburb, end.state].join(' ');
        var breve = detectarEmBreve(lat, lng, textoLocal);
        status.textContent = breve
          ? 'Boa notícia! Em breve a Amo Vacinas será inaugurada em ' + breve.rotulo + '. Enquanto isso, entre as unidades em funcionamento com endereço cadastrado, estas são as mais próximas de você:'
          : 'Pronto! Entre as unidades em funcionamento com endereço cadastrado, estas são as mais próximas de você:';
        var html = '';
        if (breve) {
          html += '<article class="breve-aviso"><span class="unidade-selo">Em breve</span>'
            + '<h3 class="breve-aviso-titulo">Boa notícia! Em breve a Amo Vacinas será inaugurada em ' + breve.rotulo + '.</h3>'
            + '<p class="breve-aviso-texto">Enquanto isso, fale com a gente para mais informações — ou veja abaixo as unidades em funcionamento mais próximas.</p>'
            + '<button type="button" class="breve-aviso-btn" data-breve="' + breve.nome + '">Quero saber mais</button></article>';
        }
        html += '<h3>Unidades mais próximas</h3><div class="resultados-grade">';
        proximas.forEach(function (p) {
          var dist = p.d < 1 ? Math.round(p.d*1000) + ' m' : p.d.toFixed(1).replace('.', ',') + ' km';
          html += '<article class="unidade-card"><div class="unidade-btn" role="presentation">'
            + '<span class="unidade-nome">' + p.u.nome + '</span>'
            + '<span class="unidade-dist">a aproximadamente ' + dist + ' de você</span>'
            + '<span class="unidade-end">' + p.u.endereco + '<br>CEP ' + p.u.cep + '</span></div>'
            + '<a class="unidade-rota" href="' + rota(p.u) + '" target="_blank" rel="noopener noreferrer">Como chegar</a></article>';
        });
        resultados.innerHTML = html + '</div>';
        var idx = UNIDADES_AMO.indexOf(proximas[0].u);
        var cardProxima = grade.querySelector('[data-unidade="' + idx + '"]');
        selecionar(cardProxima ? cardProxima.getAttribute('data-nome') : proximas[0].u.nome, cardProxima);
        var btnBreve = resultados.querySelector('.breve-aviso-btn');
        if (btnBreve) btnBreve.addEventListener('click', function () {
          var nomeBreve = btnBreve.getAttribute('data-breve');
          var cardBreve = grade.querySelector('[data-nome="' + nomeBreve + '"]');
          selecionar(nomeBreve, cardBreve);
          var lead = document.getElementById('lead');
          if (lead && lead.scrollIntoView) lead.scrollIntoView({ behavior: 'smooth', block: 'center' });
          if (cidade) cidade.focus({ preventScroll: true });
        });
      })
      .catch(function () {
        status.textContent = 'Não conseguimos buscar agora. Confira sua conexão e tente de novo — ou escolha uma unidade na lista abaixo.';
      });
  });
})();

// Filtro das unidades em funcionamento: região + busca por nome/cidade (em breve fora do filtro)
(function () {
  var grade = document.getElementById('unidades-grade');
  var chips = document.querySelectorAll('.filtro-chip');
  var texto = document.getElementById('filtro-texto');
  var limpar = document.getElementById('filtro-limpar');
  var status = document.getElementById('filtro-status');
  var vazio = document.getElementById('filtro-vazio');
  if (!grade || !chips.length || !texto) return;
  function norm(s) { return (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  var regioes = [];
  grade.querySelectorAll('.regiao:not(.regiao-breve)').forEach(function (sec) {
    var nome = (sec.getAttribute('aria-label') || '').replace(/^Unidades\s+/, '');
    var estados = [];
    sec.querySelectorAll('.estado').forEach(function (est) {
      var titulo = est.querySelector('.estado-titulo');
      var cards = [];
      est.querySelectorAll('.unidade-card').forEach(function (card) {
        cards.push({ el: card, busca: norm(card.getAttribute('data-nome') + ' ' + (titulo ? titulo.textContent : '') + ' ' + nome) });
      });
      estados.push({ el: est, cards: cards });
    });
    regioes.push({ el: sec, nome: nome, estados: estados });
  });
  var regiaoAtual = 'todas';
  function aplicar(animar) {
    var q = norm(texto.value.trim());
    var total = 0;
    regioes.forEach(function (r) {
      var visRegiao = 0;
      r.estados.forEach(function (e) {
        var visEstado = 0;
        e.cards.forEach(function (c) {
          var mostra = (regiaoAtual === 'todas' || r.nome === regiaoAtual) && (!q || c.busca.indexOf(q) !== -1);
          c.el.hidden = !mostra;
          if (mostra) {
            visEstado++; total++;
            if (animar) { c.el.classList.remove('entrando'); void c.el.offsetWidth; c.el.classList.add('entrando'); }
          }
        });
        e.el.hidden = visEstado === 0;
        visRegiao += visEstado;
      });
      r.el.hidden = visRegiao === 0;
    });
    if (vazio) vazio.hidden = total !== 0;
    if (limpar) limpar.hidden = !(q || regiaoAtual !== 'todas');
    if (status) {
      status.textContent = total === 31
        ? 'Mostrando as 31 unidades em funcionamento.'
        : total === 0
          ? 'Nenhuma unidade em funcionamento encontrada com esse filtro.'
          : 'Mostrando ' + total + (total === 1 ? ' unidade em funcionamento' : ' unidades em funcionamento') + (regiaoAtual !== 'todas' ? ' · ' + regiaoAtual : '') + '.';
    }
  }
  chips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      regiaoAtual = chip.getAttribute('data-regiao');
      chips.forEach(function (c) {
        var ativo = c === chip;
        c.classList.toggle('ativo', ativo);
        c.setAttribute('aria-pressed', ativo ? 'true' : 'false');
      });
      aplicar(true);
    });
  });
  texto.addEventListener('input', function () { aplicar(false); });
  function limparFiltro() {
    texto.value = '';
    regiaoAtual = 'todas';
    chips.forEach(function (c) {
      var ativo = c.getAttribute('data-regiao') === 'todas';
      c.classList.toggle('ativo', ativo);
      c.setAttribute('aria-pressed', ativo ? 'true' : 'false');
    });
    aplicar(true);
  }
  if (limpar) limpar.addEventListener('click', limparFiltro);
  var vazioBtn = document.getElementById('filtro-vazio-limpar');
  if (vazioBtn) vazioBtn.addEventListener('click', limparFiltro);
})();
