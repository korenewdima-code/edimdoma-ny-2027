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

  // Таймер до Нового года: 1 января 2027, 00:00 по Москве (UTC+3) = 31.12.2026 21:00 UTC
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
})();
