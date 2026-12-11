(function () {
  'use strict';

  // Мобильное меню (перенесено из inline-скрипта экспорта Stitch без изменений логики)
  var btn = document.getElementById('mobile-menu-toggle');
  var nav = document.getElementById('mobile-nav');
  if (btn && nav) {
    btn.addEventListener('click', function () {
      var open = nav.classList.contains('hidden');
      nav.classList.toggle('hidden', !open);
      nav.classList.toggle('flex', open);
      btn.setAttribute('aria-expanded', String(open));
    });
  }

  initRecipes();
  initCountdown();
  initVideo();

  // ---------------------------------------------------------------------------
  // «Лучшие новогодние рецепты»: данные из /assets/data/recipes.json
  // (собираются scripts/fetch-recipes.py), карточки подгружаются по 8 при скролле.
  // Разметка карточки — из макета Stitch без сложности и количества сохранений.
  // ---------------------------------------------------------------------------
  function initRecipes() {
    var grid = document.getElementById('recipes-grid');
    var sentinel = document.getElementById('recipes-sentinel');
    if (!grid || !sentinel) return;

    var BATCH = 8;
    var recipes = [];
    var shown = 0;
    var observer;
    var onDone;

    function esc(str) {
      return String(str).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    }

    function card(r, index) {
      var media = r.image
        ? '<img src="' + esc(r.image) + '" alt="' + esc(r.name) + '" width="580" height="450" loading="lazy" decoding="async" class="w-full h-full object-cover">'
        : '<div class="w-full h-full flex items-center justify-center text-outline-variant" role="img" aria-label="' + esc(r.name) + ' — фото пока нет">' +
            '<span class="material-symbols-outlined text-headline-lg" aria-hidden="true">restaurant</span></div>';
      var badge = index < 3
        ? '<span class="absolute top-gutter-sm left-gutter-sm w-8 h-8 flex items-center justify-center rounded-sm bg-accent text-on-accent font-mono text-mono-md tabular-nums border border-gold-dark/20">' +
            '<span data-design-text-token="mono-md">' + (index + 1) + '</span></span>'
        : '';
      var time = r.time
        ? '<div class="flex items-center gap-gutter-md text-on-surface-variant">' +
            '<span class="inline-flex items-center gap-gutter-xs font-body text-body-md tabular-nums" data-design-text-token="body-md">' +
              '<span class="material-symbols-outlined text-label-lg" aria-hidden="true">schedule</span>' + esc(r.time) + '</span></div>'
        : '';
      var rating = r.rating
        ? '<div class="flex items-center justify-between pt-gutter-sm border-t border-surface-container">' +
            '<span class="inline-flex items-center gap-gutter-xs font-label text-label-lg text-on-surface tabular-nums" data-design-text-token="label-lg">' +
              '<span class="material-symbols-outlined text-warm-gold text-label-lg" style="font-variation-settings: \'FILL\' 1;" aria-hidden="true">star</span>' +
              '<span class="sr-only">Рейтинг </span>' + esc(r.rating) + '</span></div>'
        : '';

      return '<article data-component-id="card-elevated" data-component-type="card" data-component-variant="elevated" class="h-full bg-surface-container-high border border-outline-variant rounded-md overflow-hidden flex flex-col transition-transform duration-state-change ease-state-change hover:-translate-y-0.5">' +
        '<a href="' + esc(r.url) + '" target="_blank" rel="noopener" class="group flex flex-col flex-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-warm-gold">' +
          '<div class="relative aspect-[4/3] bg-surface-container">' + media + badge + '</div>' +
          '<div class="p-gutter-md flex flex-col gap-gutter-sm flex-1 justify-between">' +
            '<header><h3 class="font-title text-title-lg text-on-surface group-hover:text-secondary transition-colors duration-state-change ease-state-change" data-design-text-token="title-lg">' + esc(r.name) + '</h3></header>' +
            '<div class="flex flex-col gap-gutter-sm">' + time + rating + '</div>' +
          '</div>' +
        '</a>' +
      '</article>';
    }

    function renderNext() {
      var next = recipes.slice(shown, shown + BATCH);
      grid.insertAdjacentHTML('beforeend', next.map(function (r, i) { return card(r, shown + i); }).join(''));
      shown += next.length;
      if (shown >= recipes.length) {
        if (observer) observer.disconnect();
        if (onDone) onDone();
        sentinel.hidden = true;
        sentinel.classList.add('hidden');
      }
    }

    fetch('/assets/data/recipes.json')
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        recipes = data;
        renderNext();
        if (shown >= recipes.length) return;
        if (!('IntersectionObserver' in window)) {
          while (shown < recipes.length) renderNext();
          return;
        }
        // Пока сентинел в зоне подгрузки, догружаем пачки. Observer сообщает только об изменении
        // пересечения, поэтому после каждой пачки проверяем сами. Если сентинел выше экрана
        // (перешли по якорю к «Видео»/«Статьям»), не грузим, чтобы контент под ним не уезжал.
        var pending = false;
        function fill() {
          pending = false;
          if (shown >= recipes.length) return;
          var top = sentinel.getBoundingClientRect().top;
          if (top < window.innerHeight + 600 && top > -600) {
            renderNext();
            if (!pending) { pending = true; setTimeout(fill, 50); }
          }
        }
        function schedule() {
          if (!pending) { pending = true; setTimeout(fill, 50); }
        }
        observer = new IntersectionObserver(schedule, { rootMargin: '600px 0px' });
        observer.observe(sentinel);
        // Запасной триггер: IntersectionObserver может пропускать события в фоновых/неотрисованных вкладках.
        window.addEventListener('scroll', schedule, { passive: true });
        onDone = function () { window.removeEventListener('scroll', schedule); };
      })
      .catch(function () {
        sentinel.textContent = 'Не удалось загрузить рецепты';
      });
  }

  // Таймер до Нового года: 1 января 2027, 00:00 по Москве (UTC+3) = 31.12.2026 21:00 UTC
  function initCountdown() {
    var el = document.getElementById('ny-countdown');
    if (!el) return;

    var TARGET = Date.UTC(2026, 11, 31, 21, 0, 0);
    var MIN = 60 * 1000;
    var HOUR = 60 * MIN;
    var DAY = 24 * HOUR;

    function plural(n, one, few, many) {
      var n10 = n % 10;
      var n100 = n % 100;
      if (n10 === 1 && n100 !== 11) return one;
      if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return few;
      return many;
    }

    function part(n, forms) {
      return n + ' ' + plural(n, forms[0], forms[1], forms[2]);
    }

    var DAYS = ['день', 'дня', 'дней'];
    var HOURS = ['час', 'часа', 'часов'];
    var MINUTES = ['минута', 'минуты', 'минут'];
    var timer;

    function render() {
      var diff = TARGET - Date.now();
      var text;
      if (diff <= 0) {
        text = 'С Новым годом!';
        clearInterval(timer);
      } else {
        var days = Math.floor(diff / DAY);
        var hours = Math.floor((diff % DAY) / HOUR);
        var minutes = Math.floor((diff % HOUR) / MIN);
        // Формат как в макете: «N дней M часов»; в последние сутки — часы и минуты.
        text = days > 0
          ? part(days, DAYS) + ' ' + part(hours, HOURS)
          : part(hours, HOURS) + ' ' + part(minutes, MINUTES);
        text = 'До Нового года: ' + text;
      }
      if (el.textContent !== text) el.textContent = text;
    }

    render();
    timer = setInterval(render, 1000);
  }

  // ---------------------------------------------------------------------------
  // «Новогоднее видео»: ролики VK Видео играют прямо на странице.
  // До клика показываем свою обложку (плеер VK не грузится — страница остаётся лёгкой).
  // Клик по большой карточке или по ролику справа — встроенный плеер VK в большом окне.
  // Без JS / при Ctrl-, Cmd-клике ссылки открывают ролик на vkvideo.ru в новой вкладке.
  // ---------------------------------------------------------------------------
  function initVideo() {
    var player = document.getElementById('video-player');
    if (!player) return;
    var links = Array.prototype.slice.call(document.querySelectorAll('#video a[data-vk-id]'));
    var frame = null;
    var ACTIVE = ['bg-forest-dark', 'border-warm-gold'];

    function src(oid, id) {
      return 'https://vkvideo.ru/video_ext.php?oid=' + encodeURIComponent(oid) +
        '&id=' + encodeURIComponent(id) + '&hd=2&autoplay=1';
    }

    function play(link) {
      var oid = link.getAttribute('data-vk-oid');
      var id = link.getAttribute('data-vk-id');
      var title = link.querySelector('img') ? link.querySelector('img').alt : 'Видео';
      if (!frame) {
        // Заменяем обложку-ссылку на контейнер с плеером тех же размеров (iframe нельзя класть внутрь <a>).
        var box = document.createElement('div');
        box.className = 'relative block flex-1 min-h-[340px] rounded-md overflow-hidden border border-outline-variant bg-burgundy-dark';
        frame = document.createElement('iframe');
        frame.className = 'absolute inset-0 w-full h-full';
        frame.setAttribute('allow', 'autoplay; encrypted-media; fullscreen; picture-in-picture; screen-wake-lock');
        frame.setAttribute('allowfullscreen', '');
        frame.setAttribute('frameborder', '0');
        box.appendChild(frame);
        player.replaceWith(box);
        player = box;
      }
      frame.title = title;
      frame.src = src(oid, id);

      links.forEach(function (l) {
        var on = l.getAttribute('data-vk-id') === id && l.id !== 'video-player';
        ACTIVE.forEach(function (c) { l.classList.toggle(c, on); });
        if (on) l.setAttribute('aria-current', 'true'); else l.removeAttribute('aria-current');
      });

      var r = player.getBoundingClientRect();
      if (r.top < 56 || r.bottom > window.innerHeight) {
        player.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }

    links.forEach(function (link) {
      link.addEventListener('click', function (ev) {
        if (ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
        ev.preventDefault();
        play(link);
      });
    });
  }
})();
