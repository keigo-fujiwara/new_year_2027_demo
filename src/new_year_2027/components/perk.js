/**
 * 早期入会特典の表示切り替え
 * 各プランの data-perk-until（期限の日時）を過ぎたら、そのプランを非表示にする
 * 表示するプランがなくなったら、セクションごと非表示にする
 */
export default function initPerk(selector = '#perk') {
    const section = document.querySelector(selector);
    if (!section) return;

    const now = Date.now();
    const plans = section.querySelectorAll('[data-perk-until]');
    let visible = 0;
    plans.forEach((plan) => {
        const until = Date.parse(plan.dataset.perkUntil);
        if (!Number.isNaN(until) && now > until) {
            plan.hidden = true;
        } else {
            visible += 1;
        }
    });
    if (plans.length && !visible) section.hidden = true;
}
