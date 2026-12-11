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
  // «Лучшие новогодние рецепты»: все карточки уже есть в HTML (для поисковиков и без JS).
  // С JS карточки после 8-й скрыты классом .recipe-deferred (CSS: .js .recipe-deferred)
  // и раскрываются по 8 при прокрутке к концу списка.
  // ---------------------------------------------------------------------------
  function initRecipes() {
    var sentinel = document.getElementById('recipes-sentinel');
    if (!sentinel) return;
    var BATCH = 8;
    var hidden = Array.prototype.slice.call(document.querySelectorAll('#recipes-grid .recipe-deferred'));
    var observer;
    var pending = false;

    function done() {
      if (observer) observer.disconnect();
      window.removeEventListener('scroll', schedule);
      sentinel.hidden = true;
    }
    function revealNext() {
      hidden.splice(0, BATCH).forEach(function (el) { el.classList.remove('recipe-deferred'); });
      if (!hidden.length) done();
    }
    // Пока сентинел в зоне подгрузки, раскрываем пачки. Если сентинел выше экрана
    // (перешли по якорю к «Видео»/«Статьям»), не раскрываем, чтобы контент под ним не уезжал.
    function fill() {
      pending = false;
      if (!hidden.length) return;
      var top = sentinel.getBoundingClientRect().top;
      if (top < window.innerHeight + 600 && top > -600) {
        revealNext();
        schedule();
      }
    }
    function schedule() {
      if (!pending) { pending = true; setTimeout(fill, 50); }
    }

    if (!hidden.length) { done(); return; }
    if (!('IntersectionObserver' in window)) {
      while (hidden.length) revealNext();
      return;
    }
    observer = new IntersectionObserver(schedule, { rootMargin: '600px 0px' });
    observer.observe(sentinel);
    // Запасной триггер: IntersectionObserver может пропускать события в фоновых вкладках.
    window.addEventListener('scroll', schedule, { passive: true });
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
      var img = link.querySelector('img');
      var title = img ? img.alt.replace(/^Видео: /, '') : 'Видео';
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
        var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
        player.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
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
