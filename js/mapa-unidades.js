/* =====================================================================
   AMO VACINAS — mapa das unidades (Leaflet + OpenStreetMap)

   Substitui o iframe de BUSCA do Google Maps, que devolvia resultados
   diferentes para cada visitante (alguns viam 1 pino, outros viam todos).
   Aqui os pinos são fixos: vêm de js/unidades-geo.json, então todo mundo
   vê exatamente as mesmas unidades.

   Sem chave de API e sem CDN — a biblioteca é servida pelo próprio site.
   ===================================================================== */
(function () {
  'use strict';

  var alvo = document.getElementById('mapaUnidades');
  if (!alvo || typeof L === 'undefined') return;

  var WHATS = '5508000500090';

  /* Cores da paleta do site (css/styles.css :root). Unidade aberta repete
     o gradiente da marca --grad-primary (#7C3AED -> #4F46E5, os mesmos dois
     stops dos botões); "em breve" usa --violet-400. */
  var VIOLET_600 = '#7C3AED';
  var INDIGO_GRAD = '#4F46E5';
  var VIOLET_400 = '#A78BFA';

  var idGrad = 0;
  // dx/dy: deslocamento em px do desenho, para abrir pinos sobrepostos (ver afasta)
  function pino(corA, corB, tracejado, dx, dy) {
    var gid = 'amopin' + (++idGrad);
    dx = dx || 0; dy = dy || 0;
    return L.divIcon({
      className: 'umark',
      html:
        '<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true">' +
        '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0%" stop-color="' + corA + '"/>' +
        '<stop offset="100%" stop-color="' + corB + '"/>' +
        '</linearGradient></defs>' +
        '<path d="M12 23s9-6 9-13a9 9 0 1 0-18 0c0 7 9 13 9 13z" fill="url(#' + gid + ')"' +
        (tracejado ? ' stroke="#fff" stroke-width="1.6" stroke-dasharray="3 2"' : ' stroke="#fff" stroke-width="1.6"') +
        '/><circle cx="12" cy="10" r="3.4" fill="#fff"/></svg>',
      iconSize: [30, 30],
      iconAnchor: [15 - dx, 28 - dy],
      popupAnchor: [dx, -26 + dy],
    });
  }

  var iconeAberta = pino(VIOLET_600, INDIGO_GRAD, false);
  var iconeBreve = pino(VIOLET_400, VIOLET_400, true);

  function escapa(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function popup(u) {
    var local = u.bairro !== u.cidade
      ? u.bairro + ' - ' + u.cidade + '/' + u.uf
      : u.cidade + '/' + u.uf;

    var destino = encodeURIComponent(('Amo Vacinas ' + u.bairro + ' ' + u.cidade + ' ' + u.uf).replace(/\s+/g, ' '));
    var rota = 'https://www.google.com/maps/dir/?api=1&destination=' + destino;

    var msg = u.breve
      ? 'Olá! Quero ser avisado quando a unidade Amo Vacinas de ' + local + ' for inaugurada.'
      : 'Olá! Tenho interesse na unidade Amo Vacinas ' + local + '. Gostaria de mais informações sobre horários e agendamento.';
    var wa = 'https://wa.me/' + WHATS + '?text=' + encodeURIComponent(msg);

    var html = '<div class="upop">';
    html += '<strong class="upop__nome">' + escapa(u.bairro) + '</strong>';
    if (u.bairro !== u.cidade) {
      html += '<span class="upop__cidade">' + escapa(u.cidade) + '/' + escapa(u.uf) + '</span>';
    } else {
      html += '<span class="upop__cidade">' + escapa(u.uf) + '</span>';
    }
    if (u.breve) html += '<span class="upop__breve">Em breve</span>';
    html += '<div class="upop__acoes">';
    // unidade que ainda não abriu não leva rota: o endereço não existe
    if (!u.breve) {
      html += '<a class="upop__btn upop__btn--rota" href="' + rota + '" target="_blank" rel="noopener">Rota</a>';
    }
    html += '<a class="upop__btn upop__btn--wa" href="' + wa + '" target="_blank" rel="noopener">' +
            (u.breve ? 'Avise-me' : 'WhatsApp') + '</a>';
    html += '</div></div>';
    return html;
  }

  function monta(unidades) {
    var mapa = L.map(alvo, {
      scrollWheelZoom: false,   // não sequestra a rolagem da página
      zoomControl: true,
      attributionControl: true,
    });

    /* Tiles do próprio OpenStreetMap, sem chave. O CARTO passou a exigir API key
       e devolvia o aviso "API KEY REQUIRED" no lugar de cada pedaço do mapa. */
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(mapa);

    var marcadores = [];
    unidades.forEach(function (u) {
      var nome = u.bairro + (u.cidade !== u.bairro ? ' - ' + u.cidade : '') + '/' + u.uf;
      var m = L.marker([u.lat, u.lng], {
        icon: u.breve ? iconeBreve : iconeAberta,
        title: nome,
      }).addTo(mapa);
      m.bindPopup(popup(u));
      m._amo = { breve: u.breve, desloc: '0,0' };
      marcadores.push(m);
    });

    /* Unidades da mesma cidade caem uma em cima da outra no zoom do Brasil, e
       quem olha só enxerga a de cima. Sem juntar em um pino só (cada unidade
       precisa aparecer): pinos a menos de RAIO px se abrem em roda em volta do
       ponto médio, na ordem em que estão no mapa. Refaz a cada zoom; quando já
       estão longe o bastante, cada um volta para o lugar exato. */
    var RAIO = 26, PASSO = 16;  // PASSO < largura do pino (30px): encostam, mas cada ponta aparece
    function afasta() {
      var pts = marcadores.map(function (m) { return mapa.latLngToLayerPoint(m.getLatLng()); });
      var visto = [];
      pts.forEach(function (p0, i) {
        if (visto[i]) return;
        var grupo = [i]; visto[i] = true;
        // vizinho de vizinho também entra, senão duas rodas se sobrepõem
        for (var g = 0; g < grupo.length; g++) {
          for (var j = 0; j < pts.length; j++) {
            if (!visto[j] && pts[grupo[g]].distanceTo(pts[j]) < RAIO) { visto[j] = true; grupo.push(j); }
          }
        }
        var n = grupo.length, cx = 0, cy = 0;
        grupo.forEach(function (k) { cx += pts[k].x / n; cy += pts[k].y / n; });
        var ang = function (k) { return Math.atan2(pts[k].y - cy, pts[k].x - cx); };
        grupo.sort(function (a, b) { return ang(a) - ang(b); });
        var r = n > 1 ? Math.max(13, PASSO * n / (2 * Math.PI)) : 0;
        var a0 = n > 1 ? ang(grupo[0]) : 0;
        grupo.forEach(function (k, q) {
          var a = a0 + 2 * Math.PI * q / n, m = marcadores[k];
          var dx = n > 1 ? Math.round(cx + r * Math.cos(a) - pts[k].x) : 0;
          var dy = n > 1 ? Math.round(cy + r * Math.sin(a) - pts[k].y) : 0;
          if (m._amo.desloc === dx + ',' + dy) return;
          m._amo.desloc = dx + ',' + dy;
          m.setIcon(m._amo.breve
            ? pino(VIOLET_400, VIOLET_400, true, dx, dy)
            : pino(VIOLET_600, INDIGO_GRAD, false, dx, dy));
        });
      });
    }

    if (marcadores.length) {
      mapa.fitBounds(L.featureGroup(marcadores).getBounds(), { padding: [34, 34] });
    } else {
      mapa.setView([-15.78, -47.93], 4);
    }
    mapa.on('zoomend', afasta);
    afasta();

    // o mapa só ganha altura depois do CSS: recalcula para não ficar cinza
    setTimeout(function () { mapa.invalidateSize(); }, 250);
    window.addEventListener('resize', function () { mapa.invalidateSize(); });
  }

  /* O JSON é servido com max-age de 1 dia (regra de /js no vercel.json). Sem
     cache-busting, tirar ou mover uma unidade continuaria aparecendo no mapa
     por até 24h para quem já visitou. Reaproveitamos o ?v= do próprio script,
     que já sobe a cada publicação, em vez de um número solto para esquecer. */
  var versao = '';
  var meuSrc = (document.currentScript && document.currentScript.src) ||
    (function () {
      var s = document.querySelector('script[src*="mapa-unidades.js"]');
      return s ? s.src : '';
    })();
  var casa = /[?&]v=([0-9]+)/.exec(meuSrc);
  if (casa) versao = '?v=' + casa[1];

  fetch('js/unidades-geo.json' + versao)
    .then(function (r) { return r.json(); })
    .then(monta)
    .catch(function () {
      // sem o JSON, some com o mapa em vez de deixar uma caixa cinza vazia
      var bloco = alvo.closest('.units__map') || alvo;
      bloco.style.display = 'none';
    });
})();
