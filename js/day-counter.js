/* ==========================================================================
   DAY-COUNTER.JS
   Single source of truth for the campaign's "LIVE • DAY X" figure.

   Change PROTEST_START_DATE below if the campaign ever needs to reflect a
   new start date — every element on every page that reads the live day
   (the hero badge, the hero's pinned "DAY" tag, and the Facts dashboard's
   DURATION counter) updates from this one constant. Nothing is hardcoded
   elsewhere; day 1 is the start date itself, and the count rolls over
   automatically at local midnight without needing a deploy.
   ========================================================================== */

(function () {
  // Day 1 = June 28, 2026 — the day Sonam Wangchuk began his fast.
  var PROTEST_START_DATE = new Date(2026, 5, 28);

  function getProtestDay() {
    var start = new Date(
      PROTEST_START_DATE.getFullYear(),
      PROTEST_START_DATE.getMonth(),
      PROTEST_START_DATE.getDate()
    );
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var diffDays = Math.round((today - start) / 86400000);
    // Never show less than Day 1, even if a clock is skewed backwards.
    return Math.max(1, diffDays + 1);
  }

  function applyProtestDay() {
    var day = getProtestDay();
    document.querySelectorAll('[data-protest-day]').forEach(function (el) {
      el.textContent = day;
      if (el.hasAttribute('data-target')) {
        el.setAttribute('data-target', String(day));
      }
    });
  }

  document.addEventListener('DOMContentLoaded', applyProtestDay);

  // Exposed in case other scripts (e.g. the news/updates renderer) need the
  // current day number without re-implementing the date math.
  window.SWS_getProtestDay = getProtestDay;
})();
