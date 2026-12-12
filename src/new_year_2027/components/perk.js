/**
 * 早期入会特典の表示切り替え
 * - 各プランの data-perk-until（期限の日時）を過ぎたら、そのプランを非表示にする
 * - 表示するプランがなくなったら、セクションごと非表示にする
 * - 締切が近い（COUNTDOWN_DAYS 日以内）プランには「締切まであと◯日」を出す
 */
const DAY = 24 * 60 * 60 * 1000;
const COUNTDOWN_DAYS = 31;

export default function initPerk(selector = '#perk') {
    const section = document.querySelector(selector);
    if (!section) return;

    const now = Date.now();
    const plans = section.querySelectorAll('[data-perk-until]');
    let visible = 0;
    plans.forEach((plan) => {
        const until = Date.parse(plan.dataset.perkUntil);
        if (Number.isNaN(until)) {
            visible += 1;
            return;
        }
        if (now > until) {
            plan.hidden = true;
            return;
        }
        visible += 1;

        const countdown = plan.querySelector('[data-perk-countdown]');
        if (!countdown) return;
        // 締切日の23:59:59 を期限にしているので、切り捨てで「当日 = 0日」になる
        const days = Math.floor((until - now) / DAY);
        if (days > COUNTDOWN_DAYS) return;
        countdown.innerHTML =
            days === 0
                ? '<strong class="perk__countdown-num">本日</strong>締切！'
                : `締切まであと<strong class="perk__countdown-num">${days}</strong>日`;
        countdown.hidden = false;
    });
    if (plans.length && !visible) section.hidden = true;
}
